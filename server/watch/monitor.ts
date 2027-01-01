/**
 * Looks after the home: asks at regular times, remembers, looks up newer versions once a day, and answers
 * the page. Without a connection to CustosHome it has a made-up home (demo) or nothing to show.
 */
import { type ServerKey, seal, unseal } from "@basis-app/server";
import type { Logger, Store } from "@basis-app/workbench/server";
import {
  type Connection,
  type Failure,
  type HomeState,
  NOTE_MAX,
  type Options,
  type Selection,
  type SystemChoice,
} from "../../shared/watch.ts";
import { LOOKED_FORM, type Looked, assess, foundFor, selectionOf } from "./assess.ts";
import { type Cases, NO_CASES, follow, settledOf } from "./cases.ts";
import { HomeError, custosHome } from "./custoshome.ts";
import { DEMO_SETTINGS, demoCases, demoHome, demoMemory, demoNewest } from "./demo.ts";
import {
  type Help,
  type Home,
  type Item,
  type Sensor,
  fromSlug,
  keyOf,
  sourceKey,
} from "./home.ts";
import { EMPTY, type Kept, type Mark, type Memory, TIMES, inDoubt, remember } from "./memory.ts";
import { type FindNewest, findOnline, lookupKey, newerThan } from "./newest.ts";
import { type Settings, USUAL, choose } from "./settings.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const LOOK_AGAIN = 24 * HOUR;
/** Lookups of one check: an unusual number of images does not flood the registries. */
const LOOKUPS_MAX = 60;
const PURPOSE = "domusvigil:custoshome-key";

interface KeptConnection {
  readonly url: string;
  readonly key: string;
}
interface Trouble {
  readonly why: Failure;
  readonly since: string;
  readonly times: number;
}

export interface MonitorOptions {
  readonly store: Store;
  readonly key: ServerKey;
  readonly logger: Logger;
  readonly demo?: boolean;
  readonly clock?: () => number;
  /** For CustosHome and the registries; tests pass their own. */
  readonly fetch?: typeof fetch;
}

/** `https://home.example.org/` → without the slash; null when it is no web address. */
export function readUrl(input: unknown): string | null {
  if (typeof input !== "string" || !URL.canParse(input.trim())) return null;
  const url = new URL(input.trim());
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
  return url.origin + url.pathname.replace(/(?:\/rest\/v1)?\/?$/u, "");
}

export function createMonitor(options: MonitorOptions) {
  const { store, key, logger, demo = false, clock = Date.now } = options;
  const iso = (ms = clock()) => new Date(ms).toISOString();
  let help: readonly Help[] = [];
  let helpAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | null = null;
  let started = false;

  // One change after the other, so none is lost between reading and writing.
  let last: Promise<unknown> = Promise.resolve();
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = last.then(work, work);
    last = next.catch(() => undefined);
    return next;
  }

  const connection = () => store.get<KeptConnection>("watch.connection");
  /** The made-up home keeps its own things, so none of them ends up beside the real ones. */
  async function place() {
    const real = await connection();
    const from: HomeState["from"] = real ? "custoshome" : demo ? "demo" : "nowhere";
    const name = (what: string) => (from === "demo" ? `watch.demo.${what}` : `watch.${what}`);
    return { real, from, name };
  }
  type Place = Awaited<ReturnType<typeof place>>;
  const memoryOf = async ({ from, name }: Place) =>
    (await store.get<Memory>(name("memory"))) ?? (from === "demo" ? demoMemory(clock()) : EMPTY);
  const settingsOf = async ({ from, name }: Place): Promise<Settings> => ({
    ...(from === "demo" ? DEMO_SETTINGS : USUAL),
    ...(await store.get<Settings>(name("settings"))),
  });
  const lookedOf = async ({ name }: Place) =>
    (await store.get<Record<string, Looked>>(name("looked"))) ?? {};
  const casesOf = async ({ from, name }: Place) =>
    (await store.get<Cases>(name("cases"))) ?? (from === "demo" ? demoCases(clock()) : NO_CASES);
  /** Keeps the list of faults in step, after every change of the memory or the settings; only in turn. */
  const followUp = async (where: Place) =>
    store.set(
      where.name("cases"),
      follow(await casesOf(where), await memoryOf(where), await settingsOf(where), iso()),
    );
  const troubleOf = ({ name }: Place) => store.get<Trouble>(name("trouble"));

  function homeOf({ real, from }: Place): Home | null {
    if (real)
      return custosHome({
        url: real.url,
        key: unseal(key, PURPOSE, real.key).toString("utf8"),
        ...(options.fetch ? { fetch: options.fetch } : {}),
      });
    return from === "demo" ? demoHome : null;
  }

  /** The help changes with the packages only: twice a day, and when a reason is new. */
  async function refreshHelp(home: Home, memory: Memory) {
    const unknown = Object.values(memory.items).some(({ item, reasons }) =>
      reasons.some(
        (r) =>
          !r.id.startsWith("domusvigil_") &&
          !help.some((h) => h.package === item.source.package && h.reason === r.id),
      ),
    );
    const age = clock() - helpAt;
    if (helpAt && age < (unknown ? HOUR : 12 * HOUR)) return;
    help = await home.help();
    helpAt = clock();
  }

  /** At most once a day per image, and again after an update. */
  async function lookUp(where: Place, items: readonly Item[], find: FindNewest) {
    const looked = await lookedOf(where);
    const next: Record<string, Looked> = {};
    const due = new Map<string, Item[]>();
    for (const item of items) {
      if (!item.lookup || item.reported) continue;
      const name = lookupKey(item.lookup);
      const before = looked[name];
      if (before) next[name] = before;
      const fresh = before?.form === LOOKED_FORM && clock() - Date.parse(before.at) < LOOK_AGAIN;
      if (!fresh || !foundFor(item, looked)) due.set(name, [...(due.get(name) ?? []), item]);
    }
    for (const [name, same] of [...due].slice(0, LOOKUPS_MAX)) {
      const [first] = same;
      if (!first) continue;
      const before = looked[name];
      // A registry that did not answer is asked again after an hour, not with every check.
      const failed = before?.form === LOOKED_FORM && !before.found;
      if (failed && clock() - Date.parse(before.at) < HOUR) continue;
      const digests = items.flatMap((i) =>
        i.lookup && lookupKey(i.lookup) === name && i.image?.digest ? [i.image.digest] : [],
      );
      try {
        next[name] = {
          at: iso(),
          form: LOOKED_FORM,
          digests,
          found: await find(same.find((i) => i.version === null) ?? first, digests),
        };
      } catch (error) {
        logger.info("Newer versions not looked up", { of: name, error: String(error) });
        next[name] = { at: iso(), form: LOOKED_FORM, digests };
      }
    }
    await inTurn(() => store.set(where.name("looked"), next));
  }

  function tell(before: Memory, after: Memory) {
    for (const [name, now] of Object.entries(after.items)) {
      const was = before.items[name];
      if (was?.status === now.status || (!was && now.status === "ok")) continue;
      const about = { entry: name, reasons: now.reasons.map((r) => r.id).join(", ") };
      if (now.status === "ok") logger.info("In order again", { entry: name });
      else logger.warn(`Now ${now.status}`, about);
    }
  }

  async function checkNow() {
    const where = await place();
    const home = homeOf(where);
    if (!home) return;
    let answer;
    try {
      answer = await home.ask();
    } catch (error) {
      const why = error instanceof HomeError ? error.why : "unusable";
      await inTurn(async () => {
        const before = await troubleOf(where);
        if (before?.why !== why)
          logger.warn("CustosHome gives no answer", { why, error: String(error) });
        await store.set(where.name("trouble"), {
          why,
          since: before?.since ?? iso(),
          times: (before?.times ?? 0) + 1,
        } satisfies Trouble);
      });
      return;
    }
    const memory = await inTurn(async () => {
      // The connection may have changed while CustosHome was thinking.
      if ((await connection())?.key !== where.real?.key) return null;
      const before = await memoryOf(where);
      const after = remember(before, answer, iso());
      tell(before, after);
      await store.set(where.name("memory"), after);
      await followUp(where);
      await store.set(where.name("trouble"), null);
      return after;
    });
    if (!memory) return;
    try {
      await refreshHelp(home, memory);
    } catch (error) {
      logger.info("No help from CustosHome", { error: String(error) });
    }
    if ((await settingsOf(where)).lookUp)
      await lookUp(
        where,
        answer.items,
        where.from === "demo" ? demoNewest : findOnline(options.fetch),
      );
  }

  /** One check at a time; who asks while one runs waits for it. */
  const check = () => {
    running ??= checkNow().finally(() => {
      running = null;
    });
    return running;
  };

  async function again() {
    clearTimeout(timer);
    if (!started) return;
    const where = await place();
    const [memory, trouble, { minutes }] = await Promise.all([
      memoryOf(where),
      troubleOf(where),
      settingsOf(where),
    ]);
    // Something new is looked at again after a minute, so a real fault shows soon.
    const soon = inDoubt(memory) || (trouble && trouble.times < TIMES);
    timer = setTimeout(() => void round(), soon ? MINUTE : minutes * MINUTE);
    timer.unref();
  }
  async function round() {
    try {
      await check();
    } catch (error) {
      logger.error("A check failed", { error: String(error) });
    }
    await again();
  }

  async function known(language: string) {
    const where = await place();
    const [memory, cases, settings, looked, trouble] = await Promise.all([
      memoryOf(where),
      casesOf(where),
      settingsOf(where),
      lookedOf(where),
      troubleOf(where),
    ]);
    const counts = trouble && (trouble.times >= TIMES || !memory.at);
    return {
      from: where.from,
      memory,
      cases,
      settings,
      looked,
      help,
      language,
      now: iso(),
      ...(counts ? { failure: { why: trouble.why, since: trouble.since } } : {}),
    };
  }

  /** Changes one entry of the memory; false when there is none. */
  const change = (slug: string, edit: (kept: Kept) => Kept | null) =>
    inTurn(async () => {
      const where = await place();
      const memory = await memoryOf(where);
      const name = fromSlug(slug);
      const kept = Object.hasOwn(memory.items, name) ? memory.items[name] : undefined;
      if (!kept) return false;
      const next = edit(kept);
      if (next === kept) return false;
      const { [name]: _old, ...others } = memory.items;
      await store.set(where.name("memory"), {
        ...memory,
        items: next ? { ...memory.items, [name]: next } : others,
      });
      await followUp(where);
      return true;
    });

  /** Changes what a person said about one value; false when CustosHome does not name it. */
  const mark = (slug: string, edit: (mark: Mark, sensor: Sensor) => Mark) =>
    inTurn(async () => {
      const where = await place();
      const memory = await memoryOf(where);
      const name = fromSlug(slug);
      const sensor = memory.sensors.find((s) => keyOf(s) === name);
      if (!sensor) return false;
      const { [name]: before = {}, ...others } = memory.marks ?? {};
      const next = edit(before, sensor);
      const marks = Object.keys(next).length ? { ...others, [name]: next } : others;
      await store.set(where.name("memory"), { ...memory, marks });
      await followUp(where);
      return true;
    });

  const setSettings = (edit: (settings: Settings, memory: Memory) => Settings | null) =>
    inTurn(async () => {
      const where = await place();
      const next = edit(await settingsOf(where), await memoryOf(where));
      if (!next) return false;
      await store.set(where.name("settings"), next);
      await followUp(where);
      return true;
    });

  return {
    check,
    start() {
      started = true;
      void round();
    },
    stop() {
      started = false;
      clearTimeout(timer);
    },

    async state(language: string): Promise<HomeState> {
      const all = await known(language);
      return { from: all.from, ...assess(all), settled: settledOf(all.cases, all) };
    },
    async selection(language: string): Promise<Selection> {
      return selectionOf(await known(language));
    },
    choose: (slug: string, choice: SystemChoice) =>
      setSettings((settings, memory) => {
        const source = fromSlug(slug);
        const there = Object.values(memory.items).some((k) => sourceKey(k.item.source) === source);
        return there ? choose(settings, source, choice) : null;
      }),
    async setOptions(given: Options) {
      await setSettings((settings) => ({ ...settings, ...given }));
      await again();
    },

    /** Somebody knows; it stays in sight, but asks for nothing more. */
    setKnown: (slug: string, by: string | null) =>
      change(slug, ({ known: _old, ...kept }) => ({
        ...kept,
        ...(by === null ? {} : { known: { by, at: iso() } }),
      })),
    setQuiet: (slug: string, hours: number) =>
      change(slug, ({ quietUntil: _old, ...kept }) => ({
        ...kept,
        ...(hours > 0 ? { quietUntil: iso(clock() + hours * HOUR) } : {}),
      })),
    setNote: (slug: string, note: string) =>
      change(slug, ({ note: _old, ...kept }) => ({
        ...kept,
        ...(note.trim() ? { note: note.trim().slice(0, NOTE_MAX) } : {}),
      })),
    /** The same for one value. "Known" is about the value it has now. */
    setValueKnown: (slug: string, by: string | null) =>
      mark(slug, ({ known: _old, ...kept }, { value }) => ({
        ...kept,
        ...(by === null || value === null ? {} : { known: { by, at: iso(), value } }),
      })),
    setValueQuiet: (slug: string, hours: number) =>
      mark(slug, ({ quietUntil: _old, ...kept }) => ({
        ...kept,
        ...(hours > 0 ? { quietUntil: iso(clock() + hours * HOUR) } : {}),
      })),
    setValueNote: (slug: string, note: string) =>
      mark(slug, ({ note: _old, ...kept }) => ({
        ...kept,
        ...(note.trim() ? { note: note.trim().slice(0, NOTE_MAX) } : {}),
      })),
    /**
     * Skips just the newer version a person saw, until the one after it. Without a number it is the image
     * that is skipped. False when there is another one by now.
     */
    setSkipped: (slug: string, by: string | null, newer: string) =>
      inTurn(async () => {
        const where = await place();
        const [memory, settings, looked] = await Promise.all([
          memoryOf(where),
          settingsOf(where),
          lookedOf(where),
        ]);
        const name = fromSlug(slug);
        const kept = Object.hasOwn(memory.items, name) ? memory.items[name] : undefined;
        if (!kept) return false;
        const { [name]: _old, ...others } = memory.skipped ?? {};
        let skipped: Memory["skipped"] = others;
        if (by !== null) {
          const found = settings.lookUp ? foundFor(kept.item, looked) : undefined;
          const digest = kept.item.reported ? undefined : found?.digest;
          if (newerThan(kept.item, found) !== newer || !(newer || digest)) return false;
          const skip = { by, at: iso(), version: newer, ...(digest ? { digest } : {}) };
          skipped = { ...others, [name]: skip };
        }
        await store.set(where.name("memory"), { ...memory, skipped });
        return true;
      }),
    /** Only what is not reported any more can be forgotten. */
    forget: (slug: string) => change(slug, (kept) => (kept.gone ? null : kept)),

    async connection(): Promise<Connection> {
      const real = await connection();
      return { url: real?.url ?? "", hasKey: real !== null };
    },
    /** Without a new key the old one stays, but only for the same address. */
    async connect(url: string, apiKey: string): Promise<"ok" | "key"> {
      const done = await inTurn(async () => {
        const before = await connection();
        if (!apiKey && (!before || new URL(before.url).origin !== new URL(url).origin))
          return "key" as const;
        const sealed = apiKey ? seal(key, PURPOSE, Buffer.from(apiKey, "utf8")) : before?.key;
        await store.set("watch.connection", { url, key: sealed });
        await store.set("watch.trouble", null);
        // Another CustosHome is another home; without this everything of the old one would be missing.
        if (before?.url !== url)
          for (const what of ["memory", "cases", "looked"]) await store.set(`watch.${what}`, null);
        return "ok" as const;
      });
      if (done === "ok") {
        helpAt = 0;
        // A check that runs still asks the old address.
        await running?.catch(() => undefined);
        await check();
        await again();
      }
      return done;
    },
    async disconnect() {
      await inTurn(async () => {
        for (const what of ["connection", "memory", "cases", "looked", "trouble"])
          await store.set(`watch.${what}`, null);
      });
      helpAt = 0;
      await running?.catch(() => undefined);
      await check();
      await again();
    },
  };
}

export type Monitor = ReturnType<typeof createMonitor>;
