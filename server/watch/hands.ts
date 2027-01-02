/**
 * What DomusVigil may change through CustosHome: move a container to another version of its image, set that
 * version in a compose file, and remove images no container uses. CustosHome decides per API key whether a
 * step is allowed, and asks the person first where it is set so; here that is an answer like any other. Calls
 * that belong to a plan the person allowed name it, and are not asked again.
 */
import type { Source } from "./home.ts";
import { HomeError } from "./custoshome.ts";
import type { Message } from "./report.ts";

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
/** Of the MQTT package: several messages in one call, with an answer for each. */
const PUBLISH = "mqtt.messages.publish";
/** So many messages CustosHome takes in one call. */
const PUBLISH_MAX = 100;
const PROPOSE = "custoshome.plan.propose";
const PLAN_STATE = "custoshome.plan.status";
const PLAN_DONE = "custoshome.plan.done";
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

/** The plan this call named is not open any more: the same without it is asked by itself. */
export interface Over {
  readonly is: "over";
}

/** One call of a plan. The plan allows it with exactly this input. */
export interface PlanStep {
  readonly step: Step | "remove";
  readonly input: Readonly<Record<string, unknown>>;
  /** Under which condition it is taken, in words for the person. */
  readonly when?: string;
}
export type Planned =
  | { readonly is: "open"; readonly id: string }
  | { readonly is: "asked"; readonly id: string; readonly url?: string }
  | { readonly is: "denied" }
  | Over
  /** CustosHome takes no such plan. */
  | { readonly is: "refused"; readonly says: string };

/** The input of a step; only what goes to another version names the tag. */
export const inputOf = (step: Step, container: string, tag: string | null) => ({
  container,
  ...(tag !== null && (step === "pull" || step === "replace") ? { tag } : {}),
});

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
  | Over
  | {
      readonly is: "done";
      readonly removed: readonly string[];
      readonly kept: readonly { readonly id: string; readonly reason: string }[];
    };

/** What became of messages for MQTT. */
export type Published =
  /** Handed to the broker, but for those named. */
  | {
      readonly is: "sent";
      readonly refused: readonly { readonly topic: string; readonly says: string }[];
    }
  /** The key may not use it or it is not there; a person would be asked; there is more than one connection. */
  | { readonly is: "missing" | "asks" | "several" | "unusable" }
  | { readonly is: "refused"; readonly says: string };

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
  /** With a plan it also keeps the plan open. */
  progress(docker: Source, plan?: string): Promise<Progress>;
  /** Is the person asked before this step? CustosHome holds the call meanwhile, so it is known before. */
  asks(docker: Source, step: Step | "remove"): Promise<boolean>;
  /** Begins a step; `progress` tells how it goes on. */
  take(
    docker: Source,
    step: Step,
    container: string,
    tag: string | null,
    plan?: string,
  ): Promise<Said | Over>;
  /** Does CustosHome take plans from this key? */
  plans(): Promise<boolean>;
  /** Asks the person for all steps at once. The same again goes on with the same question. */
  propose(docker: Source, purpose: string, steps: readonly PlanStep[]): Promise<Planned>;
  /** Goes on waiting for the answer. */
  planState(id: string): Promise<Planned>;
  planDone(id: string): Promise<void>;
  images(docker: Source): Promise<readonly Image[]>;
  /** At most 100 in one call. Asked again with the same ids, CustosHome goes on with the same question. */
  removeImages(docker: Source, ids: readonly string[], plan?: string): Promise<Removal>;
  /** Sends to MQTT; nothing that would ask a person, for this happens every few minutes. */
  publish(messages: readonly Message[]): Promise<Published>;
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
  /** The tool with its connection, as a plan names it. */
  readonly rights: string;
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
    { wait = WAIT_MS, plan }: { readonly wait?: number; readonly plan?: string | undefined } = {},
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
          ...(plan ? { plan } : {}),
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
              rights: text(op["x-rights"]) || text(op["x-tool"]),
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

  async function read(path: string | null, query = "", plan?: string): Promise<Obj | null> {
    if (!path) return null;
    let { status, body } = await call(path + query, undefined, { plan });
    // Reading goes on without the plan; the next step finds out that it is over.
    if (plan && status === 409) ({ status, body } = await call(path + query));
    return status === 200 && body.failed !== true && isObj(body.data) ? body : null;
  }

  async function change(tool: string, path: string, input: Obj): Promise<Said> {
    const { status, body } = await call(path, input);
    return saidOf(tool, status, body);
  }
  const isOver = (status: number, { code }: Obj) => status === 409 && code === "plan-over";
  function plannedOf(status: number, body: Obj): Planned {
    const data = isObj(body.data) ? body.data : {};
    const id = text(data.plan);
    if (status === 200 && id && data.state === "open") return { is: "open", id };
    if (isOver(status, body)) return { is: "over" };
    const said = saidOf(PROPOSE, status, body);
    if (said.is === "asked" && id) return { ...said, id };
    if (said.is === "denied") return said;
    return { is: "refused", says: "says" in said ? (said.says ?? "") : "" };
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
    async progress(docker, plan) {
      const said = await read(await pathOf(STATE, docker), "", plan);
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
    async take(docker, step, container, tag, plan) {
      const path = await pathOf(TOOLS[step], docker);
      if (!path) return { is: "forbidden", tool: TOOLS[step] };
      const { status, body } = await call(path, inputOf(step, container, tag), { plan });
      return plan && isOver(status, body) ? { is: "over" } : saidOf(TOOLS[step], status, body);
    },
    plans: async () => {
      const all = new Set((await operations()).map(({ tool }) => tool));
      return [PROPOSE, PLAN_STATE, PLAN_DONE].every((tool) => all.has(tool));
    },
    async propose(docker, purpose, steps) {
      const path = (await operations()).find(({ tool }) => tool === PROPOSE)?.path;
      if (!path) return { is: "refused", says: "" };
      const named = await Promise.all(
        steps.map(async ({ step, ...one }) => {
          const tool = step === "remove" ? REMOVE : TOOLS[step];
          return { tool: (await operationOf(tool, docker))?.rights ?? tool, ...one };
        }),
      );
      const { status, body } = await call(path, { purpose, steps: named });
      return plannedOf(status, body);
    },
    async planState(id) {
      const path = (await operations()).find(({ tool }) => tool === PLAN_STATE)?.path;
      if (!path) return { is: "over" };
      const { status, body } = await call(`${path}?plan=${encodeURIComponent(id)}`);
      return plannedOf(status, body);
    },
    async planDone(id) {
      const path = (await operations()).find(({ tool }) => tool === PLAN_DONE)?.path;
      if (path) await call(path, { plan: id });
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
    async removeImages(docker, ids, plan) {
      const path = await pathOf(REMOVE, docker);
      if (!path) return { is: "forbidden", tool: REMOVE };
      const { status, body } = await call(path, { images: ids }, { wait: REMOVE_MS, plan });
      if (plan && isOver(status, body)) return { is: "over" };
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
    async publish(messages) {
      const all = (await operations()).filter(({ tool }) => tool === PUBLISH);
      if (!all.length) return { is: "missing" };
      const [only, second] = all.filter(({ asks }) => !asks);
      if (!only) return { is: "asks" };
      if (second) return { is: "several" };
      const refused: { topic: string; says: string }[] = [];
      for (let from = 0; from < messages.length; from += PUBLISH_MAX) {
        const some = messages.slice(from, from + PUBLISH_MAX);
        const { status, body } = await call(only.path, { messages: some });
        if (status === 202) return { is: "asks" };
        const results = isObj(body.data) ? body.data.results : undefined;
        if (status !== 200 || !Array.isArray(results)) {
          const said = saidOf(PUBLISH, status, body);
          if (said.is === "forbidden") return { is: "missing" };
          return said.is === "refused" ? said : { is: "unusable" };
        }
        // One after the other as they were sent: a long topic is not named in the answer.
        const answers = list(results);
        some.forEach(({ topic }, i) => {
          const one = answers[i];
          if (one?.ok === true) return;
          const entry = { topic, says: text(one?.error) };
          // One that may not be sent holds up the others with it, and tells why.
          if (one?.status === "not_sent") refused.push(entry);
          else refused.unshift(entry);
        });
      }
      return { is: "sent", refused };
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
