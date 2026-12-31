/**
 * Looks up on the internet whether there is a newer version (CustosHome does not, its ADR 0004). A registry
 * learns the name of the image and nothing else about the home. Two ways:
 *
 * - A tag that moves (`latest`, `next`, `17`): is there another image behind the tag than the one that runs?
 * - A tag that names one version (`2026.12.2`, at least three numbers): is there a tag of the same shape
 *   with a higher version?
 */
import type { Item, Lookup } from "./home.ts";

/** What was found; which of it is newer depends on what runs. */
export interface Found {
  /** The image behind the tag now. */
  readonly digest?: string | null;
  /** Its version, where the image says so, the highest tag, or the last release. */
  readonly version?: string | null;
}

export type FindNewest = (item: Item) => Promise<Found>;

/** One question per image and tag, however many containers run it. */
export const lookupKey = (l: Lookup) =>
  l.from === "image" ? `${l.image}:${l.tag ?? ""}` : `github:${l.repo}`;

interface Shape {
  readonly before: string;
  readonly numbers: readonly number[];
  readonly after: string;
}
function shapeOf(tag: string): Shape | null {
  const m = /^(\D{0,20}?)(\d+(?:\.\d+)*)(.*)$/u.exec(tag);
  if (!m) return null;
  return { before: m[1] ?? "", numbers: (m[2] ?? "").split(".").map(Number), after: m[3] ?? "" };
}

const compare = (a: readonly number[], b: readonly number[]) => {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
};

/** Names one version: `v4.8.3`, `2026.12.2-alpine`; not `17`, `4.8`, `latest`. */
export const isFixed = (tag: string | null): tag is string =>
  tag !== null && (shapeOf(tag)?.numbers.length ?? 0) >= 3;

/** The highest tag of the same shape, or null when none is higher. */
export function higherTag(running: string, tags: readonly string[]): string | null {
  const now = shapeOf(running);
  if (!now) return null;
  let best: { tag: string; numbers: readonly number[] } | null = null;
  for (const tag of tags) {
    const shape = shapeOf(tag);
    if (!shape || shape.before !== now.before || shape.after !== now.after) continue;
    if (shape.numbers.length !== now.numbers.length) continue;
    if (compare(shape.numbers, best?.numbers ?? now.numbers) > 0)
      best = { tag, numbers: shape.numbers };
  }
  return best?.tag ?? null;
}

/** The newer version of an entry: its number, "" when the number is not known, null when there is none. */
export function newerThan(item: Item, found: Found | undefined): string | null {
  if (item.reported) return item.reported.update ? (item.reported.version ?? "") : null;
  if (!found || !item.lookup) return null;
  if (item.lookup.from === "github") {
    const [now, last] = [shapeOf(item.version ?? ""), shapeOf(found.version ?? "")];
    // A "-rc" behind the number is no release to wait for.
    return now && last && compare(last.numbers, now.numbers) > 0 ? (found.version ?? "") : null;
  }
  if (isFixed(item.lookup.tag)) return found.version ?? null;
  const running = item.image?.digest;
  if (!running || !found.digest || running === found.digest) return null;
  return found.version && found.version !== item.version ? found.version : "";
}

const INDEX = [
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
].join(", ");
const WAIT_MS = 15_000;
const PAGES_MAX = 40;

/** The address of the free token a registry names: `Bearer realm="https://…",service="…",scope="…"`. */
function tokenUrl(challenge: string): string {
  const said = new Map<string, string>();
  for (const [, name, value] of challenge.matchAll(/(\w+)="([^"]*)"/gu))
    if (name && value !== undefined) said.set(name, value);
  const realm = said.get("realm");
  if (!/^Bearer\s/iu.test(challenge) || !realm?.startsWith("https://"))
    throw new Error("The registry wants a sign-in");
  const url = new URL(realm);
  for (const name of ["service", "scope"]) {
    const value = said.get(name);
    if (value) url.searchParams.set(name, value);
  }
  return url.href;
}

export function findOnline(fetcher?: typeof fetch): FindNewest {
  const get = fetcher ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const wait = () => AbortSignal.timeout(WAIT_MS);

  /** Asks a registry without an account; the token it hands out serves the following questions. */
  function registry(image: string) {
    const [host = "", ...path] = image.split("/");
    const base = `https://${host === "docker.io" ? "registry-1.docker.io" : host}`;
    let token: string | null = null;
    const ask = (url: string, method: string) =>
      get(url, {
        method,
        headers: { accept: INDEX, ...(token ? { authorization: `Bearer ${token}` } : {}) },
        signal: wait(),
      });
    return async (rest: string, method = "GET"): Promise<Response> => {
      // The registry names the next page itself, but only on its own host.
      const url = new URL(rest.startsWith("/") ? rest : `/v2/${path.join("/")}/${rest}`, base).href;
      let response = await ask(url, method);
      if (response.status === 401) {
        const answer = await get(tokenUrl(response.headers.get("www-authenticate") ?? ""), {
          signal: wait(),
        });
        const body = (await answer.json()) as { token?: string; access_token?: string };
        token = body.token ?? body.access_token ?? null;
        response = await ask(url, method);
      }
      if (!response.ok) throw new Error(`${host} answered ${String(response.status)}`);
      return response;
    };
  }

  async function behindTag(image: string, tag: string): Promise<Found> {
    const ask = registry(image);
    // HEAD, because Docker Hub counts every GET of a manifest as a download.
    const digest = (await ask(`manifests/${tag}`, "HEAD")).headers.get("docker-content-digest");
    if (image.startsWith("docker.io/")) return { digest };
    const index = (await (await ask(`manifests/${tag}`)).json()) as {
      annotations?: Record<string, string>;
    };
    return { digest, version: index.annotations?.["org.opencontainers.image.version"] ?? null };
  }

  async function amongTags(image: string, tag: string): Promise<Found> {
    const ask = registry(image);
    const tags: string[] = [];
    let next: string | undefined = "tags/list?n=1000";
    for (let page = 0; next && page < PAGES_MAX; page += 1) {
      const response = await ask(next);
      const body = (await response.json()) as { tags?: string[] | null };
      tags.push(...(body.tags ?? []));
      const link = /<([^>]+)>;\s*rel="?next"?/u.exec(response.headers.get("link") ?? "")?.[1];
      const url = link ? new URL(link, response.url || "https://registry.invalid") : null;
      next = url ? url.pathname + url.search : undefined;
    }
    return { version: higherTag(tag, tags) };
  }

  async function lastRelease(repo: string): Promise<Found> {
    const response = await get(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { accept: "application/vnd.github+json", "user-agent": "DomusVigil" },
      signal: wait(),
    });
    if (response.status === 404) return { version: null };
    if (!response.ok) throw new Error(`GitHub answered ${String(response.status)}`);
    return { version: ((await response.json()) as { tag_name?: string }).tag_name ?? null };
  }

  return async ({ lookup }) => {
    if (!lookup) return {};
    if (lookup.from === "github") return lastRelease(lookup.repo);
    const tag = lookup.tag ?? "latest";
    return isFixed(tag) ? amongTags(lookup.image, tag) : behindTag(lookup.image, tag);
  };
}

/** Where a person reads what is new. */
export function newsLink(item: Item): string | null {
  const { lookup } = item;
  if (!lookup) return null;
  if (lookup.from === "github") return `https://github.com/${lookup.repo}/releases`;
  const { image } = lookup;
  if (image.startsWith("docker.io/library/")) return `https://hub.docker.com/_/${image.slice(18)}`;
  if (image.startsWith("docker.io/")) return `https://hub.docker.com/r/${image.slice(10)}/tags`;
  return image.startsWith("ghcr.io/") ? `https://${image}` : null;
}
