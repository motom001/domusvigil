/**
 * Looks up on the internet whether there is a newer version (CustosHome does not, its ADR 0004). A registry
 * learns the name of the image and nothing else about the home. Two ways:
 *
 * - A tag that moves (`latest`, `next`, `17`): is there another image behind the tag than the one that runs?
 * - A tag that names one version (`2026.12.2`, at least three numbers): is there a tag of the same shape
 *   with a higher version?
 *
 * For what is newer it also finds the version behind a digest and the release on GitHub, so a person sees
 * which version it is and reads what changes.
 */
import { LIMIT } from "../../shared/watch.ts";
import type { Item, Lookup } from "./home.ts";
import { spelling } from "./names.ts";

/** What was found; which of it is newer depends on what runs. */
export interface Found {
  /** The image behind the tag now. */
  readonly digest?: string | null;
  /** Its version, where the image says so, the highest tag, or the last release. */
  readonly version?: string | null;
  /** The versions of images that run, by digest, where the image itself does not say it to CustosHome. */
  readonly running?: Readonly<Record<string, string>>;
  /** All tags higher than a fixed one, the highest first. */
  readonly higher?: readonly string[];
  /** What is new in `version`. */
  readonly link?: string;
  /** How the registry writes the name of the image, when that was asked; "" when it does not say. */
  readonly name?: string;
}

/** `digests`: the images that run under this lookup; `named`: is the name of the image wanted too? */
export type FindNewest = (
  item: Item,
  digests?: readonly string[],
  named?: boolean,
) => Promise<Found>;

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

/** All higher tags of the same shape, the highest first. */
export function higherTags(running: string, tags: readonly string[]): readonly string[] {
  const now = shapeOf(running);
  if (!now) return [];
  return tags
    .flatMap((tag) => {
      const shape = shapeOf(tag);
      return shape &&
        shape.before === now.before &&
        shape.after === now.after &&
        shape.numbers.length === now.numbers.length &&
        compare(shape.numbers, now.numbers) > 0
        ? [{ tag, numbers: shape.numbers }]
        : [];
    })
    .sort((a, b) => compare(b.numbers, a.numbers))
    .map(({ tag }) => tag);
}

/** The highest tag of the same shape, or null when none is higher. */
export const higherTag = (running: string, tags: readonly string[]): string | null =>
  higherTags(running, tags)[0] ?? null;

/** What runs: as the system says, otherwise what was found out about its image. */
export const runningVersion = (item: Item, found: Found | undefined): string | null =>
  item.version ?? found?.running?.[item.image?.digest ?? ""] ?? null;

/** The version among the tags of one image: `2.17.1` rather than `2` or `latest`. */
export function versionAmong(tags: readonly string[]): string | null {
  let best: { tag: string; count: number } | null = null;
  for (const tag of tags) {
    const shape = shapeOf(tag);
    if (!shape || shape.after || !["", "v"].includes(shape.before)) continue;
    const count = shape.numbers.length;
    if (count > 1 && count > (best?.count ?? 0)) best = { tag, count };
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
  return found.version && found.version !== runningVersion(item, found) ? found.version : "";
}

const INDEX = [
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
].join(", ");
const WAIT_MS = 15_000;
/** Before the second and the third try. */
const PAUSES_MS = [2_000, 8_000];
/** Bad gateway, service unavailable, gateway timeout. */
const HICCUPS: ReadonlySet<number> = new Set([502, 503, 504]);
const PAGES_MAX = 40;
/** So many versions between the running and the newest one are offered. */
const HIGHER_MAX = 20;
/** Docker Hub lists the latest tags first, 100 a page. */
const HUB_PAGES_MAX = 3;

type Labels = Readonly<Record<string, string | undefined>>;
interface Manifest {
  readonly annotations?: Labels;
  readonly config?: { readonly digest?: string };
  readonly manifests?: readonly {
    readonly digest: string;
    readonly platform?: { readonly os?: string; readonly architecture?: string };
  }[];
}

/** `owner/name` of an address on GitHub; labels are foreign text, so nothing else of it is used. */
export const repoOf = (address: string | undefined): string | null =>
  /^(?:git\+)?https:\/\/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?(?:[/#?].*)?$/u.exec(
    address ?? "",
  )?.[1] ?? null;

/** What an image says about itself. */
function aboutImage(labels: Labels) {
  const own = (name: string) => labels[`org.opencontainers.image.${name}`];
  // Ubuntu's own labels stay in every image built on it that does not set its own.
  const inherited = own("ref.name") === "ubuntu";
  return {
    title: inherited ? undefined : (own("title") ?? labels["org.label-schema.name"]),
    version: (inherited ? null : own("version")) || labels["org.label-schema.version"] || null,
    repo:
      repoOf(own("source")) ??
      repoOf(own("url")) ??
      repoOf(labels["org.label-schema.vcs-url"]) ??
      repoOf(labels["org.label-schema.url"]),
  };
}
type About = ReturnType<typeof aboutImage>;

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

/** lscr.io only forwards to ghcr.io, and a token does not survive that. */
const registryHost = (host: string) =>
  ({ "docker.io": "registry-1.docker.io", "lscr.io": "ghcr.io" })[host] ?? host;

/** Whom DomusVigil asks about an entry; for a container GitHub only when there is something newer. */
export function askedHosts({ lookup, reported }: Item): readonly string[] {
  if (!lookup || reported) return [];
  const github = "api.github.com";
  if (lookup.from === "github") return [github];
  const host = lookup.image.split("/")[0] ?? "";
  return [registryHost(host), ...(host === "docker.io" ? ["hub.docker.com"] : []), github];
}

/** The address every lookup of an entry begins with. */
export function firstAddress({ lookup }: Item): string {
  if (!lookup) return "";
  if (lookup.from === "github") return `api.github.com/repos/${lookup.repo}/releases/latest`;
  const [host = "", ...path] = lookup.image.split("/");
  const tag = lookup.tag ?? "latest";
  const rest = isFixed(tag) ? "tags/list" : `manifests/${tag}`;
  return `${registryHost(host)}/v2/${path.join("/")}/${rest}`;
}

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * Asks again when a server only hiccups: no answer, or a gateway that reached nobody. Never after a limit,
 * where more questions make it worse; a `Retry-After` counts as one. A host that failed every try is asked
 * only once per question for the rest of the search, so an outage costs neither minutes nor many questions.
 */
function patient(get: typeof fetch, sleep: (ms: number) => Promise<void>) {
  const down = new Set<string>();
  return async (url: string, init: RequestInit = {}): Promise<Response> => {
    const { host } = new URL(url);
    const pauses = down.has(host) ? [] : PAUSES_MS;
    for (let tried = 0; ; tried += 1) {
      const ms = pauses[tried];
      try {
        // Every try has its own time limit.
        const response = await get(url, { ...init, signal: AbortSignal.timeout(WAIT_MS) });
        if (!HICCUPS.has(response.status) || response.headers.has("retry-after")) {
          down.delete(host);
          return response;
        }
        if (ms === undefined) {
          down.add(host);
          return response;
        }
        await response.body?.cancel();
      } catch (error) {
        if (ms === undefined) {
          down.add(host);
          throw error;
        }
      }
      await sleep(ms);
    }
  };
}

export function findOnline(fetcher?: typeof fetch, sleep = pause): FindNewest {
  const get = patient(fetcher ?? ((...a) => fetch(...a)), sleep);

  /** Asks a registry without an account; the token it hands out serves the following questions. */
  function registry(image: string) {
    const [host = "", ...path] = image.split("/");
    const base = `https://${registryHost(host)}`;
    let token: string | null = null;
    const ask = (url: string, method: string) =>
      get(url, {
        method,
        headers: { accept: INDEX, ...(token ? { authorization: `Bearer ${token}` } : {}) },
      });
    return async (rest: string, method = "GET"): Promise<Response> => {
      // The registry names the next page itself, but only on its own host.
      const url = new URL(rest.startsWith("/") ? rest : `/v2/${path.join("/")}/${rest}`, base).href;
      let response = await ask(url, method);
      if (response.status === 401) {
        const answer = await get(tokenUrl(response.headers.get("www-authenticate") ?? ""));
        const body = (await answer.json()) as { token?: string; access_token?: string };
        token = body.token ?? body.access_token ?? null;
        response = await ask(url, method);
      }
      if (!response.ok) throw new Error(`${host} answered ${String(response.status)}`);
      return response;
    };
  }

  /** Version and source are an extra: without them it is still known whether there is something newer. */
  const orNull = <T>(work: Promise<T>): Promise<T | null> => work.catch(() => null);

  /** What an image says about itself: in its index, otherwise in its configuration. */
  async function about(
    ask: ReturnType<typeof registry>,
    reference: string,
    named = false,
  ): Promise<About> {
    const read = async (rest: string) => (await ask(rest)).json();
    let manifest = (await read(`manifests/${reference}`)) as Manifest;
    const outside = aboutImage(manifest.annotations ?? {});
    if (named ? outside.title : outside.version && outside.repo) return outside;
    const images = manifest.manifests?.filter((m) => m.platform?.os !== "unknown");
    const first = images?.find((m) => m.platform?.architecture === "amd64") ?? images?.[0];
    if (first) manifest = (await read(`manifests/${first.digest}`)) as Manifest;
    if (!manifest.config?.digest) return outside;
    const config = (await orNull(read(`blobs/${manifest.config.digest}`))) as {
      config?: { Labels?: Labels | null };
    } | null;
    const inside = aboutImage(config?.config?.Labels ?? {});
    return {
      title: outside.title ?? inside.title,
      version: outside.version ?? inside.version,
      repo: outside.repo ?? inside.repo,
    };
  }

  /** The name of an image as its makers write it: from the page on Docker Hub, otherwise from its labels. */
  async function nameOf(image: string, tag: string): Promise<string | null> {
    if (image.startsWith("docker.io/")) {
      const path = image.slice("docker.io/".length);
      const response = await get(`https://hub.docker.com/v2/repositories/${path}/`);
      if (response.ok) {
        const page = (await response.json()) as {
          description?: unknown;
          full_description?: unknown;
        };
        const name = spelling(image, page.description) ?? spelling(image, page.full_description);
        if (name) return name;
      }
    }
    return spelling(image, (await about(registry(image), tag, true)).title);
  }

  /** Docker Hub tells the digest of every tag, which gives `latest` its number. */
  async function hubVersions(image: string, digests: readonly string[]) {
    const tags = new Map<string, string[]>(digests.map((digest) => [digest, []]));
    const path = image.slice("docker.io/".length);
    for (let page = 1; page <= HUB_PAGES_MAX; page += 1) {
      const response = await get(
        `https://hub.docker.com/v2/repositories/${path}/tags?page_size=100&page=${String(page)}`,
      );
      if (!response.ok) break;
      const body = (await response.json()) as {
        next?: string | null;
        results?: { name: string; digest?: string }[];
      };
      for (const { name, digest } of body.results ?? []) tags.get(digest ?? "")?.push(name);
      if (!body.next || [...tags.values()].every((names) => versionAmong(names))) break;
    }
    return new Map([...tags].map(([digest, names]) => [digest, versionAmong(names)]));
  }

  /** Without an account GitHub answers 60 questions an hour; after that it is left alone. */
  let limited = false;
  const github = async (path: string): Promise<Response> => {
    if (limited) throw new Error(LIMIT);
    const response = await get(`https://api.github.com/repos/${path}`, {
      headers: { accept: "application/vnd.github+json", "user-agent": "DomusVigil" },
    });
    limited =
      response.status === 429 ||
      (response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0");
    if (limited) throw new Error(LIMIT);
    return response;
  };

  /** The release of just this version; otherwise all releases, when the repository is surely the right one. */
  async function releaseLink(image: string, version: string | null, repo: string | null) {
    const path = image.split("/").slice(1).join("/");
    const places = [...new Set([repo, /^[\w.-]+\/[\w.-]+$/u.test(path) ? path : null])];
    const bare = version?.replace(/^v(?=\d)/u, "");
    for (const place of places)
      if (place && version && bare)
        for (const tag of new Set([version, bare, `v${bare}`])) {
          const name = encodeURIComponent(tag);
          const response = await orNull(github(`${place}/releases/tags/${name}`));
          if (response?.ok) return `https://github.com/${place}/releases/tag/${name}`;
        }
    const owner = (name: string) => name.split("/")[0]?.toLowerCase();
    return repo && owner(repo) === owner(path) ? `https://github.com/${repo}/releases` : null;
  }

  async function behindTag(
    image: string,
    tag: string,
    item: Item,
    digests: readonly string[],
  ): Promise<Found> {
    const ask = registry(image);
    // HEAD, because Docker Hub counts every GET of a manifest as a download.
    const digest = (await ask(`manifests/${tag}`, "HEAD")).headers.get("docker-content-digest");
    if (!digest) return { digest };
    const isNew = digests.some((one) => one !== digest);
    const unnamed = item.version === null ? digests : [];
    const wanted = [...new Set([...(isNew ? [digest] : []), ...unnamed])];
    if (!wanted.length) return { digest };
    const hub = image.startsWith("docker.io/") ? await orNull(hubVersions(image, wanted)) : null;
    const versions = new Map<string, string>();
    let repo: string | null = null;
    for (const one of wanted) {
      const named = hub?.get(one);
      const said = named && one !== digest ? null : await orNull(about(ask, one));
      const version = named ?? said?.version;
      if (version) versions.set(one, version);
      if (one === digest) repo = said?.repo ?? null;
    }
    const version = versions.get(digest) ?? null;
    const link = isNew ? await releaseLink(image, version, repo) : null;
    return { digest, version, running: Object.fromEntries(versions), ...(link ? { link } : {}) };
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
    const higher = higherTags(tag, tags).slice(0, HIGHER_MAX);
    const [version = null] = higher;
    if (!version) return { version };
    const link = await releaseLink(
      image,
      version,
      (await orNull(about(ask, version)))?.repo ?? null,
    );
    return { version, higher, ...(link ? { link } : {}) };
  }

  async function lastRelease(repo: string): Promise<Found> {
    const response = await github(`${repo}/releases/latest`);
    if (response.status === 404) return { version: null };
    if (!response.ok) throw new Error(`GitHub answered ${String(response.status)}`);
    const version = ((await response.json()) as { tag_name?: string }).tag_name;
    if (!version) return { version: null };
    return {
      version,
      link: `https://github.com/${repo}/releases/tag/${encodeURIComponent(version)}`,
    };
  }

  return async (item, digests = [], named = false) => {
    const { lookup } = item;
    if (!lookup) return {};
    if (lookup.from === "github") return lastRelease(lookup.repo);
    const tag = lookup.tag ?? "latest";
    const found = await (isFixed(tag)
      ? amongTags(lookup.image, tag)
      : behindTag(lookup.image, tag, item, digests));
    if (!named) return found;
    return { ...found, name: (await orNull(nameOf(lookup.image, tag))) ?? "" };
  };
}

/** Where a person reads what is new: the release itself, otherwise the place the image comes from. */
export function newsLink(item: Item, found?: Found): string | null {
  const { lookup, app } = item;
  if (found?.link) return found.link;
  if (app?.repo) return `https://github.com/${app.repo}/releases`;
  if (!lookup) return null;
  if (lookup.from === "github") return `https://github.com/${lookup.repo}/releases`;
  const { image } = lookup;
  if (image.startsWith("docker.io/library/")) return `https://hub.docker.com/_/${image.slice(18)}`;
  if (image.startsWith("docker.io/")) return `https://hub.docker.com/r/${image.slice(10)}/tags`;
  return image.startsWith("ghcr.io/") ? `https://${image}` : null;
}
