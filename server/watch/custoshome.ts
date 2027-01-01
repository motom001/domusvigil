/**
 * Asks CustosHome over its REST API with an API key. What is here only reads, and only the three tools of
 * `service`; the steps of an update are in `hands.ts`.
 * What does not fit the shared language is left out rather than guessed.
 */
import type { Failure } from "../../shared/watch.ts";
import type {
  Affected,
  Help,
  Home,
  Item,
  Kind,
  Lookup,
  OwnApp,
  Reason,
  Sensor,
  Source,
  Status,
} from "./home.ts";
import { repoOf } from "./newest.ts";
import { readAddress } from "./links.ts";

export class HomeError extends Error {
  readonly why: Failure;
  constructor(why: Failure, detail: string) {
    super(detail);
    this.name = "HomeError";
    this.why = why;
  }
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const list = (x: unknown): Obj[] => (Array.isArray(x) ? x.filter(isObj) : []);
const text = (x: unknown): string | null => (typeof x === "string" && x.trim() ? x.trim() : null);
const oneOf = <T extends string>(all: readonly T[], x: unknown): T | null =>
  all.find((one) => one === x) ?? null;
const isValue = (x: unknown): x is number | string | boolean =>
  ["number", "string", "boolean"].includes(typeof x);

const STATUS: readonly Status[] = ["ok", "degraded", "down", "unknown"];
const KINDS: readonly Kind[] = ["container", "device", "app", "repository", "other"];

function readSource(x: unknown): Source | null {
  if (!isObj(x)) return null;
  const id = text(x.package);
  if (!id) return null;
  const address = readAddress(x.address);
  return {
    package: id,
    connection: text(x.connection),
    name: text(x.name) ?? id,
    ...(address ? { address } : {}),
  };
}

/**
 * Before its version 0.9.0 the package of Home Assistant calls these two devices, but counts single entities:
 * a vacuum cleaner alone is dozens of them. Real devices come under ids of their own.
 */
const ENTITIES: Readonly<Record<string, Pick<Sensor, "name" | "name_de">>> = {
  "home_assistant:devices": { name: "Counted entities", name_de: "Gezählte Entitäten" },
  "home_assistant:unreachable": {
    name: "Entities not reachable",
    name_de: "Nicht erreichbare Entitäten",
  },
};

function readLookup(x: unknown): Lookup | null {
  if (!isObj(x)) return null;
  const image = text(x.image);
  if (x.from === "image" && image && /^[^/]+\.[^/]+\/.+$/u.test(image))
    return { from: "image", image, tag: text(x.tag) };
  const repo = text(x.repo);
  if (x.from === "github" && repo && /^[\w.-]+\/[\w.-]+$/u.test(repo))
    return { from: "github", repo };
  return null;
}

const readReasons = (x: unknown): Reason[] =>
  list(x).flatMap((r) => {
    const id = text(r.id);
    const detail = text(r.detail);
    return id ? [{ id, ...(detail ? { detail } : {}) }] : [];
  });

const APP_NAME_MAX = 60;

/** Title and source count only together with the schema: an image inherits those of the one it is built on. */
function readApp(x: unknown): OwnApp | null {
  if (!isObj(x) || x["de.basis-app.schema"] !== "1") return null;
  const id = x["de.basis-app.id"];
  if (typeof id !== "string" || !/^[a-z][a-z0-9_]{1,39}$/u.test(id)) return null;
  const title = text(x["org.opencontainers.image.title"])?.replace(/[\p{C}\s]+/gu, " ");
  const name = title && text([...title].slice(0, APP_NAME_MAX).join(""));
  const repo = repoOf(text(x["org.opencontainers.image.source"]) ?? undefined);
  return { id, ...(name ? { name } : {}), ...(repo ? { repo } : {}) };
}

function readItem(x: Obj): Item | null {
  const [id, name, source] = [text(x.id), text(x.name), readSource(x.source)];
  if (!id || !name || !source) return null;
  const lookup = readLookup(x.lookup);
  const app = readApp(x.labels);
  return {
    id,
    name,
    source,
    kind: oneOf(KINDS, x.kind) ?? "other",
    status: oneOf(STATUS, x.status) ?? "unknown",
    reasons: readReasons(x.reasons),
    version: text(x.version),
    ...(isObj(x.reported)
      ? { reported: { update: x.reported.update === true, version: text(x.reported.version) } }
      : {}),
    ...(lookup ? { lookup } : {}),
    ...(app && x.kind === "container" ? { app } : {}),
    ...(isObj(x.image)
      ? {
          image: {
            name: text(x.image.name),
            tag: text(x.image.tag),
            digest: text(x.image.digest),
          },
        }
      : {}),
  };
}

function readAffected(x: Obj): Affected | null {
  const [id, name, detail, path, link] = [x.id, x.name, x.detail, x.path, x.link].map(text);
  if (!id || !name) return null;
  return {
    id,
    name,
    ...(detail ? { detail } : {}),
    ...(path && /^\/(?!\/)[^\s\\]*$/u.test(path) ? { path } : {}),
    ...(link && /^https:\/\/[^\s/@\\]+(?:\/[^\s\\]*)?$/u.test(link) ? { link } : {}),
  };
}

function readSensor(x: Obj): Sensor | null {
  const [id, item, name, source] = [text(x.id), text(x.item), text(x.name), readSource(x.source)];
  if (!id || !item || !name || !source) return null;
  const n = isObj(x.normal) ? x.normal : null;
  return {
    id,
    item,
    name,
    name_de: text(x.name_de) ?? name,
    ...(name.startsWith("Devices") ? ENTITIES[id] : {}),
    source,
    value: isValue(x.value) ? x.value : null,
    unit: text(x.unit),
    ...(Array.isArray(x.affected) ? { affected: all(x.affected, readAffected) } : {}),
    ...(n
      ? {
          normal: {
            ...(typeof n.min === "number" ? { min: n.min } : {}),
            ...(typeof n.max === "number" ? { max: n.max } : {}),
            ...(isValue(n.is) ? { is: n.is } : {}),
          },
        }
      : {}),
  };
}

function readHelp(x: Obj): Help | null {
  const words = (y: Obj) => {
    const [name, means] = [text(y.name), text(y.means)];
    const steps = Array.isArray(y.steps) ? y.steps.flatMap((s) => text(s) ?? []) : [];
    return name && means && steps.length ? { name, means, steps } : null;
  };
  const [id, reason, en] = [text(x.package), text(x.reason), words(x)];
  if (!id || !reason || !en) return null;
  const link = text(x.link);
  return {
    package: id,
    reason,
    ...en,
    link: link?.startsWith("https://") ? link : null,
    de: (isObj(x.de) ? words(x.de) : null) ?? en,
  };
}

const all = <T>(x: unknown, read: (y: Obj) => T | null): T[] =>
  list(x).flatMap((y) => read(y) ?? []);

/** CustosHome gives each of its sources 20 seconds and asks them at once. */
const WAIT_MS = 45_000;

export function custosHome(options: {
  /** The public address of CustosHome, without `/rest/v1`. */
  readonly url: string;
  readonly key: string;
  readonly fetch?: typeof fetch;
}): Home {
  const get = options.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));

  async function call(tool: string): Promise<Obj | null> {
    let response: Response;
    try {
      response = await get(`${options.url}/rest/v1/${tool}`, {
        headers: { authorization: `Bearer ${options.key}`, accept: "application/json" },
        // The key goes to this address only.
        redirect: "error",
        signal: AbortSignal.timeout(WAIT_MS),
      });
    } catch (error) {
      throw new HomeError("unreachable", String(error));
    }
    if (response.status === 401 || response.status === 403)
      throw new HomeError("refused", `status ${String(response.status)}`);
    // Not there, or the person is asked first (202): this key gets no answer.
    if (response.status === 404 || response.status === 202) return null;
    if (!response.ok) throw new HomeError("unreachable", `status ${String(response.status)}`);
    const body: unknown = await response.json().catch(() => null);
    if (!isObj(body) || !isObj(body.data)) throw new HomeError("unusable", `answer of ${tool}`);
    return body.data;
  }

  return {
    async ask(tell = () => {}) {
      const [said, values] = await Promise.all([
        call("service/items/list").then((body) => {
          tell("items", Array.isArray(body?.items) ? all(body.items, readItem).length : null);
          return body;
        }),
        // Without the numbers there is still the state.
        call("service/sensors/list")
          .catch(() => null)
          .then((body) => {
            tell("values", body && all(body.sensors, readSensor).length);
            return body;
          }),
      ]);
      if (!said) throw new HomeError("no-service", "service.items.list is not offered");
      if (!Array.isArray(said.items)) throw new HomeError("unusable", "no list of items");
      return {
        items: all(said.items, readItem),
        sensors: all(values?.sensors, readSensor),
        sources: all(said.sources, readSource),
        failed: all(said.failed, (x) => {
          const source = readSource(x);
          return source && { ...source, reason: text(x.reason) ?? "" };
        }),
      };
    },
    help: async () => all((await call("service/help/list"))?.help, readHelp),
  };
}
