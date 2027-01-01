/**
 * Looks after the home: asks at regular times, remembers, looks up newer versions by a plan, and answers
 * the page. Without a connection to CustosHome it has a made-up home (demo) or nothing to show.
 */
import { type ServerKey, seal, unseal } from "@basis-app/server";
import type { Logger, Store } from "@basis-app/workbench/server";
import {
  type CheckRun,
  type Connection,
  type Failure,
  type HomeState,
  type LookupRun,
  type Lookups,
  NOTE_MAX,
  type CheckChoice,
  type LookupChoice,
  type Selection,
  type SystemChoice,
  type UpdatePlan,
} from "../../shared/watch.ts";
import { acceptance } from "./accepted.ts";
import {
  LOOKED_FORM,
  type Looked,
  assess,
  foundFor,
  selectionOf,
  servicesOf,
  survey,
} from "./assess.ts";
import { type Cases, NO_CASES, follow, settledOf } from "./cases.ts";
import { HomeError, custosHome } from "./custoshome.ts";
import { DEMO_SETTINGS, demoCases, demoFind, demoMemory, demoWorld } from "./demo.ts";
import { type Hands, custosHands } from "./hands.ts";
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
import { appOfImage, unnamedImage } from "./catalogue.ts";
import { type Protocol, protocolOf, questionsOf, slotsOf, sourcesOf } from "./lookups.ts";
import { findOnline, newerThan } from "./newest.ts";
import { type Settings, USUAL, choose } from "./settings.ts";
import { type Steps, stepsOf } from "./steps.ts";
import { type Candidate, createUpdates } from "./updates.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** Lookups of one check: an unusual number of images does not flood the registries. */
const LOOKUPS_MAX = 60;
/** So that a person can follow the lookup of the made-up home. */
const DEMO_PAUSE = 150;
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
  /** Waiting between two looks at an update; tests do not wait. */
  readonly sleep?: (ms: number) => Promise<void>;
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
  /** The lookup a person started, while it runs. */
  let looking: Promise<void> | null = null;
  let lastLookup: Protocol | null = null;
  let lastCheck: Steps | null = null;

  const made = demoWorld(clock);
  const updates = createUpdates({
    store,
    logger,
    clock,
    ...(options.sleep ? { sleep: options.sleep } : {}),
    ended: () =>
      void check().catch((error: unknown) =>
        logger.error("A check failed", { error: String(error) }),
      ),
  });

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
    return from === "demo" ? made.home : null;
  }
  /** What may change something; only an update asks for it. */
  function handsOf(where: Place): { readonly hands: Hands; readonly home: Home } | null {
    const home = homeOf(where);
    if (!home) return null;
    if (!where.real) return { hands: made.hands, home };
    const { url, key: sealed } = where.real;
    const hands = custosHands({
      url,
      key: unseal(key, PURPOSE, sealed).toString("utf8"),
      ...(options.fetch ? { fetch: options.fetch } : {}),
    });
    return { hands, home };
  }

  /** What an update of this container has to know; null when nobody watches it or it is gone. */
  async function candidateOf(where: Place, slug: string): Promise<Candidate | null> {
    const [memory, settings, looked] = await Promise.all([
      memoryOf(where),
      settingsOf(where),
      lookedOf(where),
    ]);
    const { entries } = survey(memory, settings);
    const there = entries.filter(({ kept }) => !kept.gone);
    const own = there.find((one) => one.key === fromSlug(slug));
    if (own?.kept.item.kind !== "container") return null;
    const { item } = own.kept;
    const same = there.filter((one) => one.place.id === own.place.id && one !== own);
    const found = settings.lookUp ? foundFor(item, looked) : undefined;
    return {
      key: own.key,
      item,
      found,
      others: there.flatMap((one) => (one === own ? [] : [one.kept.item])),
      apps: same.flatMap(({ kept }) =>
        kept.item.kind === "app" && kept.item.source.package === appOfImage(item)
          ? [kept.item]
          : [],
      ),
      sensors: memory.sensors,
      name: same.some(({ kept }) => kept.item.kind === "container")
        ? `${own.place.name}, ${item.name}`
        : own.place.name,
      ...(found?.link ? { link: found.link } : {}),
    };
  }

  /** The help changes with the packages only: twice a day, and when a reason is new. */
  async function refreshHelp(home: Home, memory: Memory, steps: Steps) {
    const unknown = Object.values(memory.items).some(({ item, reasons }) =>
      reasons.some(
        (r) =>
          !r.id.startsWith("domusvigil_") &&
          !help.some((h) => h.package === item.source.package && h.reason === r.id),
      ),
    );
    const age = clock() - helpAt;
    if (helpAt && age < (unknown ? HOUR : 12 * HOUR)) return;
    steps.tell("help");
    try {
      help = await home.help();
      steps.tell("help", { state: "done", count: help.length });
    } catch (error) {
      steps.tell("help", { state: "none" });
      throw error;
    }
    helpAt = clock();
  }

  /**
   * Once per image at every time of the plan, and again after an update; everything at once when a person
   * asks for it.
   */
  async function lookUp(
    where: Place,
    items: readonly Item[],
    by: LookupRun["by"],
    told: (done: number, total: number) => void = () => {},
  ) {
    const [looked, settings, memory] = await Promise.all([
      lookedOf(where),
      settingsOf(where),
      memoryOf(where),
    ]);
    const names = { ...memory.names };
    const plan = slotsOf(settings, clock());
    const questions = questionsOf(items);
    const isDue = (name: string, same: readonly Item[]) => {
      if (by === "person") return true;
      if (!plan) return false;
      const before = looked[name];
      if (before?.form !== LOOKED_FORM) return true;
      const at = Date.parse(before.at);
      // A registry that did not answer is asked again after an hour, not with every check.
      if (before.failed !== undefined || !before.found) return clock() - at >= HOUR;
      return at < plan.last || same.some((item) => !foundFor(item, looked));
    };
    const due = [...questions]
      .filter(([name, same]) => isDue(name, same))
      .slice(0, by === "person" ? undefined : LOOKUPS_MAX);
    if (!due.length) return;

    const protocol = protocolOf(by, due.length, iso);
    lastLookup = protocol;
    told(0, due.length);
    const find =
      where.from === "demo"
        ? demoFind(protocol.watching, by === "person" ? DEMO_PAUSE : 0)
        : findOnline(protocol.watching(options.fetch ?? ((...a) => fetch(...a))));
    const next = Object.fromEntries(Object.entries(looked).filter(([name]) => questions.has(name)));
    try {
      for (const [name, same] of due) {
        const [first] = same;
        if (!first) continue;
        const digests = same.flatMap((i) => (i.image?.digest ? [i.image.digest] : []));
        protocol.begin(first);
        try {
          // Of several entries, one whose running version is not known yet.
          const image = unnamedImage(first);
          // The name of an image does not change, so it is asked for once.
          const named = image !== null && !(image in names);
          const about = same.find((i) => i.version === null) ?? first;
          const { name: title, ...found } = await find(about, digests, named);
          if (named && title !== undefined) names[image] = title;
          const asked = protocol.asked();
          next[name] = { at: iso(), form: LOOKED_FORM, digests, found, asked };
          const newer = same.map((item) => newerThan(item, found)).find((v) => v !== null);
          protocol.end({ newer: newer ?? null });
        } catch (error) {
          logger.info("Newer versions not looked up", { of: name, error: String(error) });
          const failed = error instanceof Error ? error.message : String(error);
          const before = looked[name];
          // What was found before is still the best there is.
          const kept = before?.form === LOOKED_FORM && before.found ? before : { digests };
          next[name] = { ...kept, at: iso(), form: LOOKED_FORM, failed, asked: protocol.asked() };
          protocol.end({ failed });
        }
        told(protocol.read().done, due.length);
      }
      await inTurn(async () => {
        // The connection may have changed in the meantime.
        if ((await connection())?.key === where.real?.key) {
          await store.set(where.name("looked"), next);
          await store.set(where.name("memory"), { ...(await memoryOf(where)), names });
          await followUp(where);
        }
      });
    } finally {
      protocol.finish();
    }
  }

  const thereOf = (memory: Memory) =>
    Object.values(memory.items).flatMap((kept) => (kept.gone ? [] : [kept.item]));

  /** Looks everything up at once, in the background; false when that is switched off. */
  async function lookUpNow(): Promise<boolean> {
    const where = await place();
    if (!(await settingsOf(where)).lookUp) return false;
    looking ??= (async () => {
      // A check may be looking something up as well; later ones leave it to this.
      await running?.catch(() => undefined);
      await lookUp(where, thereOf(await memoryOf(where)), "person");
    })()
      .catch((error: unknown) => logger.error("A lookup failed", { error: String(error) }))
      .finally(() => {
        looking = null;
      });
    return true;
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
    const steps = stepsOf(iso);
    lastCheck = steps;
    try {
      await checkHome(where, home, steps);
    } finally {
      steps.finish();
    }
  }

  async function checkHome(where: Place, home: Home, steps: Steps) {
    let answer;
    try {
      steps.tell("items");
      steps.tell("values");
      answer = await home.ask((what, count) =>
        steps.tell(what, count === null ? { state: "none" } : { state: "done", count }),
      );
    } catch (error) {
      const why = error instanceof HomeError ? error.why : "unusable";
      steps.fail(why);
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
    for (const { name } of answer.failed) steps.tell("silent", { state: "none", name });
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
      await refreshHelp(home, memory, steps);
    } catch (error) {
      logger.info("No help from CustosHome", { error: String(error) });
    }
    if (!looking && (await settingsOf(where)).lookUp)
      await lookUp(where, answer.items, "plan", (count, total) =>
        steps.tell("versions", { state: count < total ? "waiting" : "done", count, total }),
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
    const [memory, trouble, settings] = await Promise.all([
      memoryOf(where),
      troubleOf(where),
      settingsOf(where),
    ]);
    // Something new is looked at again after a minute, so a real fault shows soon.
    const soon = inDoubt(memory) || (trouble && trouble.times < TIMES);
    const slot = settings.lookUp ? slotsOf(settings, clock()) : null;
    const wait = Math.min(
      (soon ? 1 : settings.minutes) * MINUTE,
      slot ? slot.next - clock() : Infinity,
    );
    timer = setTimeout(() => void round(), wait);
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
    const [memory, cases, settings, looked, trouble, runs] = await Promise.all([
      memoryOf(where),
      casesOf(where),
      settingsOf(where),
      lookedOf(where),
      troubleOf(where),
      updates.runs(where.name("updates")),
    ]);
    const counts = trouble && (trouble.times >= TIMES || !memory.at);
    return {
      from: where.from,
      memory,
      cases,
      settings,
      looked,
      updates: runs,
      help,
      language,
      now: iso(),
      ...(counts ? { failure: { why: trouble.why, since: trouble.since } } : {}),
    };
  }

  /** Changes one entry of the memory; false when there is none. */
  const change = (slug: string, edit: (kept: Kept, memory: Memory) => Kept | null) =>
    inTurn(async () => {
      const where = await place();
      const memory = await memoryOf(where);
      const name = fromSlug(slug);
      const kept = Object.hasOwn(memory.items, name) ? memory.items[name] : undefined;
      if (!kept) return false;
      const next = edit(kept, memory);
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
      void (async () => {
        const where = await place();
        const through = handsOf(where);
        if (through) await updates.resume(where.name("updates"), through);
      })().catch((error: unknown) =>
        logger.error("An update does not go on", { error: String(error) }),
      );
    },
    /** Resolves once the change that is being written is complete; after it, nothing is written any more. */
    stop(): Promise<void> {
      started = false;
      clearTimeout(timer);
      return new Promise((written) => {
        // This turn never ends, so a check that still runs cannot begin another change.
        void inTurn(() => {
          written();
          return new Promise(() => {});
        });
      });
    },

    lastCheck: (): CheckRun | null => lastCheck?.read() ?? null,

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
    /** Puts one entry into a service; "" makes a service of its own of it. False when there is no such one. */
    setService: (slug: string, service: string) =>
      setSettings((settings, memory) => {
        const name = fromSlug(slug);
        const item = Object.hasOwn(memory.items, name) ? memory.items[name]?.item : undefined;
        if (item?.kind !== "container") return null;
        const { usual, choices } = servicesOf(memory, settings);
        const id = service || usual.alone(item).id;
        if (!choices.has(id)) return null;
        const items = { ...settings.items, [name]: { ...settings.items[name], service: id } };
        return { ...settings, items };
      }),
    lookUpNow,
    async lookups(): Promise<Lookups> {
      const where = await place();
      const [memory, settings, looked] = await Promise.all([
        memoryOf(where),
        settingsOf(where),
        lookedOf(where),
      ]);
      const { lookUp, every, at, weekday, zone } = settings;
      const plan = lookUp ? slotsOf(settings, clock()) : null;
      return {
        choice: { lookUp, every, at, weekday, zone },
        demo: where.from === "demo",
        next: plan ? iso(plan.next) : null,
        busy: looking !== null,
        run: lastLookup?.read() ?? null,
        sources: sourcesOf(thereOf(memory), looked),
      };
    },
    async checks(): Promise<CheckChoice> {
      const { minutes } = await settingsOf(await place());
      return { minutes };
    },
    async setOptions(given: CheckChoice | LookupChoice) {
      await setSettings((settings) => ({ ...settings, ...given }));
      await again();
    },

    /** Somebody accepts the fault the entry has now; it counts no more until the state changes. */
    setKnown: (slug: string, by: string | null) =>
      change(slug, (before, { sensors }) => {
        const { known: _old, ...kept } = before;
        if (by === null) return kept;
        if (kept.status === "ok") return before;
        const { quietUntil: _quiet, ...loud } = kept;
        return { ...loud, known: acceptance(kept, sensors, { by, at: iso() }) };
      }),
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
    /** What a person reads before an update; null when there is no such container. */
    async updatePlan(slug: string, language: string): Promise<UpdatePlan | null> {
      const where = await place();
      const [candidate, through] = [await candidateOf(where, slug), handsOf(where)];
      return candidate && through ? updates.plan(through.hands, candidate, language) : null;
    },
    /** False when something speaks against it by now. */
    async update(slug: string, wish: { readonly tag: string; readonly by: string }) {
      const where = await place();
      const [candidate, through] = [await candidateOf(where, slug), handsOf(where)];
      if (!candidate || !through) return false;
      return updates.start(where.name("updates"), through, candidate, wish);
    },
    async decideUpdate(slug: string, what: "check" | "forget" | "restore" | "seen") {
      const where = await place();
      const [name, through] = [where.name("updates"), handsOf(where)];
      if (what === "seen") return updates.seen(name, fromSlug(slug));
      return through !== null && updates.decide(name, through, fromSlug(slug), what);
    },
    /** When no update runs any more. */
    updated: updates.idle,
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
          for (const what of ["memory", "cases", "looked", "updates"])
            await store.set(`watch.${what}`, null);
        return "ok" as const;
      });
      if (done === "ok") {
        helpAt = 0;
        lastLookup = null;
        // A check that runs still asks the old address.
        await running?.catch(() => undefined);
        lastCheck = null;
        await check();
        await again();
      }
      return done;
    },
    async disconnect() {
      await inTurn(async () => {
        for (const what of ["connection", "memory", "cases", "looked", "trouble", "updates"])
          await store.set(`watch.${what}`, null);
      });
      helpAt = 0;
      lastLookup = null;
      await running?.catch(() => undefined);
      lastCheck = null;
      await check();
      await again();
    },
  };
}

export type Monitor = ReturnType<typeof createMonitor>;
