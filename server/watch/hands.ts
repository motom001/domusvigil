/**
 * What DomusVigil may change through CustosHome: move a container to another version of its image, set that
 * version in a compose file, and remove images no container uses. CustosHome decides per API key whether a step is allowed, and asks the
 * person first where it is set so; here that is an answer like any other.
 */
import type { Source } from "./home.ts";
import { HomeError } from "./custoshome.ts";

export type Step = "pull" | "replace" | "restore" | "forget";
const TOOLS: Readonly<Record<Step, string>> = {
  pull: "docker.images.pull",
  replace: "docker.containers.replace",
  restore: "docker.containers.restore",
  forget: "docker.containers.forget",
};
const STATE = "docker.updates.list";
const PROJECTS = "docker.projects.list";
const IMAGES = "docker.images.list";
const REMOVE = "docker.images.remove";
/** What removing unused images needs. */
export const CLEANUP_NEEDED = [IMAGES, REMOVE];
/** What an update needs at all. */
export const NEEDED = [STATE, ...Object.values(TOOLS)];

/** One step CustosHome takes in the background. */
export interface Job {
  readonly id: number;
  readonly step: string;
  readonly container: string;
  readonly state: "running" | "done" | "failed";
  readonly says: string;
  readonly started: string;
}
/** A container whose predecessor is still there, and how it is doing now. */
export interface Pair {
  readonly container: string;
  readonly state: string;
  readonly status: string;
}
export interface Progress {
  readonly jobs: readonly Job[];
  readonly kept: readonly Pair[];
}

export type Said =
  | { readonly is: "done" }
  /** Not done, in the words of CustosHome. */
  | { readonly is: "refused"; readonly says: string }
  /** The person has not answered yet: ask the same again. */
  | { readonly is: "asked"; readonly url?: string }
  | { readonly is: "denied" }
  /**
   * The key may not use this tool. CustosHome lists a tool its package locks for API keys as allowed and turns
   * only the call down, so what it says then is kept.
   */
  | { readonly is: "forbidden"; readonly tool: string; readonly says?: string };

export interface Image {
  readonly id: string;
  readonly tags: readonly string[];
  /** Where an image without a tag came from, as far as CustosHome says. */
  readonly repository: string | null;
  readonly size: number;
  readonly created: string | null;
  /** The containers that use it, also those that do not run. */
  readonly usedBy: readonly string[];
}
/** What became of the images of one call; `kept` says why in the words of CustosHome. */
export type Removal =
  | Exclude<Said, { is: "done" }>
  | {
      readonly is: "done";
      readonly removed: readonly string[];
      readonly kept: readonly { readonly id: string; readonly reason: string }[];
    };

export interface TextFile {
  /** Where the tools of this storage are. */
  readonly storage: string;
  readonly path: string;
  readonly text: string;
  readonly version: string;
}

export interface Hands {
  /** Which of these tools the key may not use for this connection of Docker. */
  missing(docker: Source, needed?: readonly string[]): Promise<readonly string[]>;
  progress(docker: Source): Promise<Progress>;
  /** Is the person asked before this step? CustosHome holds the call meanwhile, so it is known before. */
  asks(docker: Source, step: Step | "remove"): Promise<boolean>;
  /** Begins a step; `progress` tells how it goes on. */
  take(docker: Source, step: Step, container: string, tag: string | null): Promise<Said>;
  images(docker: Source): Promise<readonly Image[]>;
  /** At most 100 in one call. Asked again with the same ids, CustosHome goes on with the same question. */
  removeImages(docker: Source, ids: readonly string[]): Promise<Removal>;
  /** The compose files a container was made from, as the host of Docker names them. */
  composeFiles(docker: Source, container: string): Promise<readonly string[]>;
  /** The file in every storage the key may change, by every end of its path: the start folder is unknown. */
  find(path: string): AsyncIterable<TextFile>;
  edit(file: TextFile, old: string, now: string): Promise<Said>;
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const list = (x: unknown): Obj[] => (Array.isArray(x) ? x.filter(isObj) : []);
const text = (x: unknown) => (typeof x === "string" ? x : "");

/** CustosHome holds a call for 40 seconds while it asks the person. */
const WAIT_MS = 60_000;
/** Once the person agreed, the same call goes on and removes one image after the other for up to 120 seconds. */
const REMOVE_MS = 180_000;
/** No compose file is nested deeper below a start folder. */
const DEPTH_MAX = 8;

interface Operation {
  readonly path: string;
  readonly tool: string;
  readonly connection: string | null;
  readonly asks: boolean;
}

export function custosHands(options: {
  readonly url: string;
  readonly key: string;
  readonly fetch?: typeof fetch;
}): Hands {
  const get = options.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  let known: Promise<readonly Operation[]> | undefined;

  async function call(
    path: string,
    body?: Obj,
    wait = WAIT_MS,
  ): Promise<{ status: number; body: Obj }> {
    let response: Response;
    let said: unknown;
    try {
      response = await get(`${options.url}/rest/v1${path}`, {
        method: body ? "POST" : "GET",
        headers: {
          authorization: `Bearer ${options.key}`,
          accept: "application/json",
          ...(body ? { "content-type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        // The key goes to this address only.
        redirect: "error",
        signal: AbortSignal.timeout(wait),
      });
      said = await response.json();
    } catch (error) {
      throw new HomeError("unreachable", String(error));
    }
    // A proxy answers in place of CustosHome.
    if ([502, 503, 504].includes(response.status) || !isObj(said))
      throw new HomeError("unreachable", `status ${String(response.status)}`);
    if (response.status === 401) throw new HomeError("refused", "status 401");
    return { status: response.status, body: said };
  }

  /** What this key may use: its description names nothing else. */
  function operations(): Promise<readonly Operation[]> {
    known ??= call("/openapi.json").then(({ body }) =>
      Object.entries(isObj(body.paths) ? body.paths : {}).flatMap(([path, methods]) =>
        Object.values(isObj(methods) ? methods : {}).flatMap((op) => {
          if (!isObj(op) || !/^(?:\/@?[\w-]+)+$/u.test(path)) return [];
          const at = op["x-instance"];
          return [
            {
              path,
              tool: text(op["x-tool"]),
              connection: isObj(at) ? text(at.id) : null,
              asks: op["x-decision"] === "confirm",
            },
          ];
        }),
      ),
    );
    known.catch(() => {
      known = undefined;
    });
    return known;
  }

  async function operationOf(tool: string, { connection }: Source) {
    const all = (await operations()).filter((op) => op.tool === tool);
    const own = all.find((op) => op.connection === connection);
    // A connection that is the only one may go without a name, on either side.
    const [only, second] = all;
    return own ?? (!second && (connection === null || !only?.connection) ? only : undefined);
  }
  const pathOf = async (tool: string, docker: Source) =>
    (await operationOf(tool, docker))?.path ?? null;

  async function read(path: string | null, query = ""): Promise<Obj | null> {
    if (!path) return null;
    const { status, body } = await call(path + query);
    return status === 200 && body.failed !== true && isObj(body.data) ? body : null;
  }

  async function change(tool: string, path: string, input: Obj): Promise<Said> {
    const { status, body } = await call(path, input);
    return saidOf(tool, status, body);
  }
  function saidOf(tool: string, status: number, body: Obj): Said {
    if (status === 200)
      return body.failed === true ? { is: "refused", says: text(body.text) } : { is: "done" };
    if (status === 202 && body.status === "waiting") {
      const url = text(body.url);
      return { is: "asked", ...(/^https?:\/\//u.test(url) ? { url } : {}) };
    }
    if (status === 403 && body.code === "person") return { is: "denied" };
    const code = text(body.code);
    const answer = `${text(body.error)} (${String(status)}${code ? `, ${code}` : ""})`.trim();
    if (status === 403 || status === 404) return { is: "forbidden", tool, says: answer };
    // A CustosHome that does not ask the person by itself answers 202 with a preview; nothing has happened.
    return { is: "refused", says: status === 202 ? text(body.preview) || answer : answer };
  }

  return {
    async missing(docker, needed = NEEDED) {
      // Asked before every update, so a right given in the meantime counts.
      known = undefined;
      const paths = await Promise.all(needed.map((tool) => pathOf(tool, docker)));
      return needed.filter((_, i) => !paths[i]);
    },
    async progress(docker) {
      const said = await read(await pathOf(STATE, docker));
      if (!said) throw new HomeError("unusable", `answer of ${STATE}`);
      const data = said.data as Obj;
      return {
        jobs: list(data.jobs).map((job) => ({
          id: Number(job.id),
          step: text(job.step),
          container: text(job.container),
          state: job.state === "done" || job.state === "failed" ? job.state : "running",
          says: text(job.says),
          started: text(job.started),
        })),
        kept: list(data.kept).map((pair) => ({
          container: text(pair.container),
          state: text(pair.state),
          status: text(pair.status),
        })),
      };
    },
    asks: async (docker, step) =>
      (await operationOf(step === "remove" ? REMOVE : TOOLS[step], docker))?.asks === true,
    async take(docker, step, container, tag) {
      const path = await pathOf(TOOLS[step], docker);
      if (!path) return { is: "forbidden", tool: TOOLS[step] };
      return change(TOOLS[step], path, { container, ...(tag === null ? {} : { tag }) });
    },
    async images(docker) {
      const said = await read(await pathOf(IMAGES, docker));
      const images = (said?.data as Obj | undefined)?.images;
      if (!said || !Array.isArray(images)) throw new HomeError("unusable", `answer of ${IMAGES}`);
      // The data of the Docker package up to 0.13 leave the repository out, its text names it.
      const from = new Map(
        [...text(said.text).matchAll(/^- <none> from (\S+), id ([0-9a-f]{12}),/gmu)].map(
          ([, repository = "", id = ""]) => [id, repository],
        ),
      );
      const words = (x: unknown) =>
        Array.isArray(x) ? x.filter((one): one is string => typeof one === "string") : null;
      return list(images).flatMap((one): Image[] => {
        const [id, tags, usedBy] = [text(one.id), words(one.tags), words(one.used_by)];
        // Without all three nobody can say that it is not needed.
        if (!/^[0-9a-f]{64}$/u.test(id) || !tags || !usedBy) return [];
        const size = typeof one.size_bytes === "number" ? one.size_bytes : 0;
        const repository = text(one.repository) || from.get(id.slice(0, 12)) || null;
        return [{ id, tags, usedBy, size, repository, created: text(one.created) || null }];
      });
    },
    async removeImages(docker, ids) {
      const path = await pathOf(REMOVE, docker);
      if (!path) return { is: "forbidden", tool: REMOVE };
      const { status, body } = await call(path, { images: ids }, REMOVE_MS);
      const data = isObj(body.data) ? body.data : {};
      // Also when none was removed: then the reasons count.
      if (status === 200 && Array.isArray(data.removed))
        return {
          is: "done",
          removed: list(data.removed).map((one) => text(one.id)),
          kept: list(data.kept).map((one) => ({ id: text(one.id), reason: text(one.reason) })),
        };
      const said = saidOf(REMOVE, status, body);
      return said.is === "done" ? { is: "refused", says: "" } : said;
    },
    async composeFiles(docker, container) {
      const said = await read(await pathOf(PROJECTS, docker));
      const project = list((said?.data as Obj | undefined)?.projects).find((p) =>
        list(p.containers).some((c) => c.name === container),
      );
      return Array.isArray(project?.compose_files)
        ? project.compose_files.filter((file) => typeof file === "string")
        : [];
    },
    async *find(path) {
      const all = await operations();
      const steps = path.split(/[/\\]/u).filter(Boolean);
      for (const { path: edit, tool } of all) {
        if (!tool.endsWith(".files.edit")) continue;
        const storage = edit.slice(0, -"/edit".length);
        if (!all.some((op) => op.path === `${storage}/read`)) continue;
        for (let from = Math.max(0, steps.length - DEPTH_MAX); from < steps.length; from += 1) {
          const below = steps.slice(from).join("/");
          const said = await read(`${storage}/read`, `?path=${encodeURIComponent(below)}`);
          const data = said?.data as Obj | undefined;
          // What is cut or not UTF-8 cannot be changed.
          if (said && data && data.cut !== true && text(data.version))
            yield { storage, path: below, text: text(said.text), version: text(data.version) };
        }
      }
    },
    edit: ({ storage, path, version }, old, now) =>
      change("files.edit", `${storage}/edit`, { path, version, edits: [{ old, new: now }] }),
  };
}
