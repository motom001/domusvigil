/**
 * The app's own routes. Everyone who is signed in may see how the home is doing; everything else belongs to
 * an area of the Workbench (`rules`) and is behind its guard.
 */
import { pageRule, rule } from "@basis-app/workbench/server";
import { areas } from "../../shared/areas.ts";
import { type ChosenImage, NOTE_MAX, QUIET_HOURS } from "../../shared/watch.ts";
import type { Reader } from "../reader.ts";
import { type Monitor, readUrl } from "./monitor.ts";
import { readChecks, readChoice, readLookups } from "./settings.ts";

const API = "/api/watch";
const KEY_MAX = 500;
const IMAGES_MAX = 2000;

export const watchRules = [
  rule("*", `${API}/connection`, "connection"),
  rule("*", `${API}/mqtt*`, "mqtt"),
  rule("*", `${API}/interface`, "interface"),
  rule("*", `${API}/check`, "monitoring", "connection"),
  rule("*", `${API}/systems*`, "monitoring"),
  pageRule(areas, "*", `${API}/checks`, "checks"),
  pageRule(areas, "*", `${API}/lookups`, "version-check"),
  rule("*", `${API}/parts/*`, "monitoring"),
  rule("*", `${API}/values/*`, "monitoring"),
  rule("PUT", `${API}/versions/*`, "monitoring"),
  rule("GET", `${API}/update-plans/*`, "monitoring"),
  rule("*", `${API}/updates/*`, "monitoring"),
  rule("GET", `${API}/cleanup-plans/*`, "monitoring"),
  rule("*", `${API}/cleanups/*`, "monitoring"),
];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
const wrong = (error: string) => json({ error }, 422);
const done = (found: boolean) =>
  found ? new Response(null, { status: 204 }) : json({ error: "not-found" }, 404);

/** The images a person chose, each with the tags it had on the page; null for anything else. */
function readChosen(input: unknown): readonly ChosenImage[] | null {
  if (!Array.isArray(input) || !input.length || input.length > IMAGES_MAX) return null;
  const chosen = (input as unknown[]).flatMap((one): ChosenImage[] => {
    const { id, tags } = (one ?? {}) as Record<string, unknown>;
    return typeof id === "string" &&
      /^[0-9a-f]{64}$/u.test(id) &&
      Array.isArray(tags) &&
      tags.every((tag) => typeof tag === "string")
      ? [{ id, tags }]
      : [];
  });
  return chosen.length === input.length ? chosen : null;
}

export function watchRoutes(options: {
  readonly monitor: Monitor;
  readonly reader: Reader;
  readonly language: (request: Request) => Promise<string>;
  /** The name of the signed-in person. */
  readonly actor: (request: Request) => Promise<string>;
}) {
  const { monitor, reader, language, actor } = options;
  const bodyOf = async (request: Request) =>
    ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;

  /** What a person says about an entry or about one value of it. */
  async function part(request: Request, slug: string, value: boolean): Promise<Response> {
    if (request.method === "DELETE" && !value) return done(await monitor.forget(slug));
    if (request.method !== "PUT") return new Response(null, { status: 405 });
    const [setKnown, setQuiet, setNote] = value
      ? [monitor.setValueKnown, monitor.setValueQuiet, monitor.setValueNote]
      : [monitor.setKnown, monitor.setQuiet, monitor.setNote];
    const { known, quietHours, note, service } = await bodyOf(request);
    if (typeof service === "string" && !value) return done(await monitor.setService(slug, service));
    if (typeof known === "boolean")
      return done(await setKnown(slug, known ? await actor(request) : null));
    if (typeof quietHours === "number") {
      if (quietHours !== 0 && !QUIET_HOURS.some((hours) => hours === quietHours))
        return wrong("quietHours");
      return done(await setQuiet(slug, quietHours));
    }
    if (typeof note === "string" && note.length <= NOTE_MAX) return done(await setNote(slug, note));
    return wrong("part");
  }

  async function connection(request: Request): Promise<Response> {
    if (request.method === "PUT") {
      const { url, key } = await bodyOf(request);
      const address = readUrl(url);
      if (!address) return wrong("url");
      const secret = typeof key === "string" ? key.trim() : "";
      if (secret.length > KEY_MAX || /[^\x21-\x7e]/u.test(secret)) return wrong("key");
      if ((await monitor.connect(address, secret)) === "key") return wrong("key");
    } else if (request.method === "DELETE") await monitor.disconnect();
    else if (request.method !== "GET") return new Response(null, { status: 405 });
    return json(await monitor.connection());
  }

  /** POST begins an update, PUT says how it goes on. */
  async function update(request: Request, slug: string): Promise<Response> {
    const { tag, next } = await bodyOf(request);
    if (request.method === "POST") {
      if (typeof tag !== "string") return wrong("tag");
      const begun = await monitor.update(slug, {
        tag,
        by: await actor(request),
        language: await language(request),
      });
      return begun ? done(true) : json({ error: "not-now" }, 409);
    }
    if (request.method !== "PUT") return new Response(null, { status: 405 });
    if (next !== "check" && next !== "forget" && next !== "restore" && next !== "seen")
      return wrong("next");
    return done(await monitor.decideUpdate(slug, next));
  }

  /** POST removes the chosen images, PUT puts the result away. */
  async function cleanup(request: Request, slug: string): Promise<Response> {
    const { images, next } = await bodyOf(request);
    if (request.method === "POST") {
      const chosen = readChosen(images);
      if (!chosen) return wrong("images");
      const begun = await monitor.cleanUp(slug, {
        chosen,
        by: await actor(request),
        language: await language(request),
      });
      return begun ? done(true) : json({ error: "not-now" }, 409);
    }
    if (request.method !== "PUT") return new Response(null, { status: 405 });
    return next === "seen" ? done(await monitor.cleanupSeen(slug)) : wrong("next");
  }

  /** PUT sets the switches, POST sends now. */
  async function mqtt(request: Request): Promise<Response> {
    if (request.method === "PUT") {
      const { on, homeAssistant } = await bodyOf(request);
      if (typeof on !== "boolean" || typeof homeAssistant !== "boolean") return wrong("mqtt");
      await monitor.setMqtt({ on, homeAssistant }, await language(request));
    } else if (request.method === "POST") await monitor.sendMqtt();
    else if (request.method !== "GET") return new Response(null, { status: 405 });
    return json(await monitor.mqtt());
  }

  /** POST makes a new key and shows it this once. */
  async function access(request: Request): Promise<Response> {
    if (request.method === "POST") return json(await reader.create(await language(request)));
    if (request.method === "DELETE") return json(await reader.remove());
    if (request.method !== "GET") return new Response(null, { status: 405 });
    return json(await reader.state());
  }

  return {
    /** Before the guard of the Workbench: for everyone who is signed in. */
    async open(request: Request): Promise<Response | null> {
      const { pathname } = new URL(request.url);
      if (pathname !== `${API}/state` || request.method !== "GET") return null;
      return json(await monitor.state(await language(request)));
    },

    /** Behind the guard. */
    async managed(request: Request): Promise<Response | null> {
      const { pathname } = new URL(request.url);
      const [area, slug] = pathname.startsWith(`${API}/`)
        ? pathname.slice(API.length + 1).split("/")
        : [];
      const { method } = request;
      if (area === "connection" && !slug) return connection(request);
      if (area === "mqtt" && !slug) return mqtt(request);
      if (area === "interface" && !slug) return access(request);
      if ((area === "parts" || area === "values") && slug)
        return part(request, slug, area === "values");
      if (area === "versions" && slug && method === "PUT") {
        const { skip, newer } = await bodyOf(request);
        if (typeof skip !== "boolean" || typeof newer !== "string") return wrong("version");
        return done(await monitor.setSkipped(slug, skip ? await actor(request) : null, newer));
      }
      if (area === "update-plans" && slug && method === "GET") {
        const plan = await monitor.updatePlan(slug, await language(request));
        return plan ? json(plan) : done(false);
      }
      if (area === "updates" && slug) return update(request, slug);
      if (area === "cleanup-plans" && slug && method === "GET") {
        const plan = await monitor.cleanupPlan(slug);
        return plan ? json(plan) : done(false);
      }
      if (area === "cleanups" && slug) return cleanup(request, slug);
      if (area === "check" && !slug) {
        if (method === "POST") await monitor.check("person");
        else if (method !== "GET") return new Response(null, { status: 405 });
        return json(monitor.lastCheck());
      }
      if (area === "checks" && !slug) {
        if (method === "PUT") {
          const given = readChecks(await bodyOf(request));
          if (!given) return wrong("checks");
          await monitor.setOptions(given);
        } else if (method !== "GET") return new Response(null, { status: 405 });
        return json(await monitor.checks());
      }
      if (area === "lookups" && !slug) {
        if (method === "PUT") {
          const given = readLookups(await bodyOf(request));
          if (!given) return wrong("lookups");
          await monitor.setOptions(given);
        } else if (method === "POST") {
          if (!(await monitor.lookUpNow())) return wrong("lookups");
        } else if (method !== "GET") return new Response(null, { status: 405 });
        return json(await monitor.lookups());
      }
      if (area === "systems" && !slug && method === "GET")
        return json(await monitor.selection(await language(request)));
      if (area === "systems" && slug && method === "PUT") {
        const choice = readChoice(await bodyOf(request));
        return choice ? done(await monitor.choose(slug, choice)) : wrong("choice");
      }
      return null;
    },
  };
}
