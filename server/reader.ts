/**
 * The reading interface for other programs, such as the package "domusvigil" of CustosHome: four questions, over
 * MCP (`POST /mcp`) and as plain JSON (`GET /rest/v1/…`), with the same answers as over MQTT. Its key belongs to
 * no person, only reads, and opens nothing else. Only its hash is kept.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Logger, Store } from "@basis-app/workbench/server";
import { Server, WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server";
import type { InterfaceKey } from "../shared/mqtt.ts";
import type { Report } from "./watch/report.ts";

const NAME = "watch.interface-key";
const PREFIX = "dvk_";
const REST = "/rest/v1/";
const DAY = 86_400_000;
/** CustosHome passes on no more than 20,000 characters. */
const LENGTH_MAX = 19_500;

interface Kept {
  readonly hash: string;
  readonly at: string;
  /** Of the person who made it: names and reasons are written in it. */
  readonly language: string;
}

const service = {
  type: "string",
  maxLength: 200,
  description: "Only this service: its `kennung` from list_services, or its name.",
} as const;
const TOOLS = [
  {
    name: "list_open_faults",
    path: "faults",
    title: "List open faults",
    description:
      "Lists what is wrong at home and waits for a person, broken things first: `art` is `stoerung` (broken) or `warnung` (noticeable), with `grund` (reason), `seit` (since) and `notiz` (note of a person). `bekannt` and `stumm` count those left out because somebody knows about them or muted them.",
    properties: { service },
  },
  {
    name: "list_services",
    path: "services",
    title: "List services",
    description:
      "Lists every watched service with its `zustand`: ok, warnung (noticeable), stoerung (broken), folgestoerung (something else is to blame), unbekannt (cannot be checked), veraltet (the last check is too old; `davor` is the state before), aus (off on purpose), aktualisierung (an update runs). `auffaelligkeiten` and `updates` are counts.",
    properties: {},
  },
  {
    name: "list_updates",
    path: "updates",
    title: "List updates",
    description:
      "Lists newer versions with the running one (`laeuft`) and the newer one (`neu`, empty when its number is not known). Skipped ones are left out.",
    properties: { service },
  },
  {
    name: "list_history",
    path: "history",
    title: "List faults that are over",
    description:
      "Lists the last faults that ended, newest first (at most 100), with `seit`, `bis` and `ausgang`: behoben, gebessert (only noticeable now), verschwunden, nicht_ueberwacht, darf_aus_sein, bekannt.",
    properties: {
      service,
      days: { type: "integer", minimum: 1, maximum: 3650, description: "Ended in the last days." },
    },
  },
] as const;
type Tool = (typeof TOOLS)[number];

const hash = (text: string) => createHash("sha256").update(text).digest();

/** The list as far as it fits; `weitere` counts the rest. */
function fitted(head: object, lines: readonly object[]) {
  let length = JSON.stringify({ ...head, liste: [], weitere: lines.length }).length;
  const liste: object[] = [];
  for (const line of lines) {
    length += JSON.stringify(line).length + 1;
    if (length > LENGTH_MAX) break;
    liste.push(line);
  }
  return { ...head, liste, weitere: lines.length - liste.length };
}

/** The answer to one question; null when there is no such service. */
export function answerOf(
  report: Report,
  tool: Tool["name"],
  input: { readonly service?: string; readonly days?: number },
  now: number,
): object | null {
  const { pruefung, dienste, auffaelligkeiten, bekannt, stumm, updates, verlauf } = report;
  const head = { pruefung };
  if (tool === "list_services") return fitted(head, dienste);
  const wish = input.service?.trim().toLowerCase();
  const chosen = dienste.filter((d) => [d.kennung, d.name.toLowerCase()].includes(wish ?? ""));
  const ids = new Set(chosen.map((d) => d.kennung));
  // A fault may be all that is left of a service.
  if (wish && !ids.size)
    for (const one of verlauf)
      if ([one.dienst, one.dienst_name.toLowerCase()].includes(wish)) ids.add(one.dienst);
  if (wish && !ids.size) return null;
  const own = <T extends { readonly dienst: string }>(lines: readonly T[]) =>
    wish ? lines.filter((line) => ids.has(line.dienst)) : lines;
  if (tool === "list_open_faults")
    // The two counts are about the whole home.
    return fitted({ ...head, ...(wish ? {} : { bekannt, stumm }) }, own(auffaelligkeiten));
  if (tool === "list_updates") return fitted(head, own(updates));
  const from = input.days ? now - input.days * DAY : -Infinity;
  return fitted(
    head,
    own(verlauf).filter((one) => Date.parse(one.bis) >= from),
  );
}

export function createReader(options: {
  readonly store: Store;
  readonly logger: Logger;
  readonly clock: () => number;
  readonly version: string;
  readonly report: (language: string) => Promise<Report>;
}) {
  const { store, logger, clock, version, report } = options;
  const kept = async () => (await store.get<Kept>(NAME)) ?? null;

  /** What is kept of the key of this request; null when it does not fit. */
  async function fits(request: Request): Promise<Kept | null> {
    const [, given] = /^Bearer (\S+)$/iu.exec(request.headers.get("authorization") ?? "") ?? [];
    const key = await kept();
    if (!given || !key) return null;
    return timingSafeEqual(hash(given), Buffer.from(key.hash, "hex")) ? key : null;
  }

  async function answer(tool: Tool, given: Record<string, unknown>, { language }: Kept) {
    const { service: wish, days } = given;
    if (wish !== undefined && (typeof wish !== "string" || wish.length > 200)) return "service";
    if (
      days !== undefined &&
      !(Number.isInteger(days) && Number(days) >= 1 && Number(days) <= 3650)
    )
      return "days";
    logger.debug(`Reading interface: ${tool.name}`);
    const input = { ...(wish ? { service: wish } : {}), ...(days ? { days: Number(days) } : {}) };
    return answerOf(await report(language), tool.name, input, clock());
  }

  async function mcp(request: Request, key: Kept): Promise<Response> {
    const server = new Server({ name: "domusvigil", version }, { capabilities: { tools: {} } });
    server.setRequestHandler("tools/list", async () => ({
      tools: TOOLS.map(({ name, title, description, properties }) => ({
        name,
        title,
        description: `${description} \`pruefung\` says when the home was last checked and whether that is too old (\`veraltet\`); \`weitere\` counts entries that did not fit.`,
        inputSchema: { type: "object" as const, properties, additionalProperties: false },
        annotations: { title, readOnlyHint: true, openWorldHint: false },
      })),
    }));
    server.setRequestHandler("tools/call", async ({ params }) => {
      const say = (text: string, isError = false) => ({
        content: [{ type: "text" as const, text }],
        ...(isError ? { isError } : {}),
      });
      const tool = TOOLS.find(({ name }) => name === params.name);
      if (!tool) return say("There is no such tool.", true);
      const said = await answer(tool, params.arguments ?? {}, key);
      if (said === null) return say("There is no such service. list_services names them.", true);
      if (typeof said === "string") return say(`The input "${said}" does not fit.`, true);
      return say(JSON.stringify(said));
    });
    // Each request stands on its own; nothing is kept between two.
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
    await server.connect(transport);
    return transport.handleRequest(request);
  }

  const json = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { "cache-control": "no-store" } });

  return {
    state: async (): Promise<InterfaceKey> => ({ made: (await kept())?.at ?? null }),
    /** A new key; the one before stops at once. Shown only now. */
    async create(language: string): Promise<InterfaceKey> {
      const key = PREFIX + randomBytes(32).toString("base64url");
      const at = new Date(clock()).toISOString();
      await store.set(NAME, { hash: hash(key).toString("hex"), at, language } satisfies Kept);
      logger.info("Reading interface: a new key was made, the one before no longer works");
      return { made: at, key };
    },
    async remove(): Promise<InterfaceKey> {
      await store.set(NAME, null);
      logger.info("Reading interface: the key was removed");
      return { made: null };
    },
    /** Null for what is not for the interface. */
    async handle(request: Request): Promise<Response | null> {
      const { pathname, searchParams } = new URL(request.url);
      const isMcp = pathname === "/mcp";
      if (!isMcp && !pathname.startsWith(REST)) return null;
      const key = await fits(request);
      if (!key)
        return new Response("The key does not fit.", {
          status: 401,
          headers: { "www-authenticate": "Bearer" },
        });
      if (isMcp) return mcp(request, key);
      const tool = TOOLS.find(({ path }) => path === pathname.slice(REST.length));
      if (!tool) return json({ error: "not-found" }, 404);
      if (request.method !== "GET") return json({ error: "read-only" }, 405);
      const days = searchParams.get("days");
      const said = await answer(
        tool,
        {
          ...(searchParams.has("service") ? { service: searchParams.get("service") } : {}),
          ...(days === null ? {} : { days: /^\d+$/u.test(days) ? Number(days) : NaN }),
        },
        key,
      );
      if (said === null) return json({ error: "no-such-service" }, 404);
      return typeof said === "string" ? json({ error: said }, 422) : json(said);
    },
  };
}
export type Reader = ReturnType<typeof createReader>;
