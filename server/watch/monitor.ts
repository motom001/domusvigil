/**
 * Looks after the home: asks at regular times, remembers, looks up newer versions by a plan, and answers
 * the page. Without a connection to CustosHome it has a made-up home (demo) or nothing to show.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { type ServerKey, seal, unseal } from "@basis-app/server";
import type { Logger, Store } from "@basis-app/workbench/server";
import {
  type CheckRun,
  type ChosenImage,
  type CleanupPlan,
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
import type { MqttChoice } from "../../shared/mqtt.ts";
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
import { createBridge } from "./bridge.ts";
import { type Cases, NO_CASES, follow, settledOf } from "./cases.ts";
import { HomeError, custosHome } from "./custoshome.ts";
import { DEMO_SETTINGS, demoCases, demoFind, demoMemory, demoWorld } from "./demo.ts";
import { type Hands, custosHands } from "./hands.ts";
import {
  type Answer,
  type Help,
  type Home,
  type Item,
  type Sensor,
  fromSlug,
  keyOf,
  sourceKey,
} from "./home.ts";
import { EMPTY, type Kept, type Mark, type Memory, TIMES, inDoubt, remember } from "./memory.ts";
import { appIdOf, unnamedImage } from "./catalogue.ts";
import type { Idents } from "./idents.ts";
import {
  type Protocol,
  freshnessOf,
  protocolOf,
  questionsOf,
  slotsOf,
  sourcesOf,
} from "./lookups.ts";
import { findOnline, newerThan } from "./newest.ts";
import { type Report, reportOf } from "./report.ts";
import { type Settings, USUAL, choose } from "./settings.ts";
import { type Steps, stepsOf } from "./steps.ts";
import { changedKeys, changedOptions, changesOf, count, nameOf } from "./told.ts";
import { createCleanups, isCleanable } from "./cleanup.ts";
import { type Candidate, createUpdates } from "./updates.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** Lookups of one check: an unusual number of images does not flood the registries. */
const LOOKUPS_MAX = 60;
/** So that a person can follow the lookup of the made-up home. */
const DEMO_PAUSE = 150;
/** What is remembered about one home, and means nothing in another one. */
const OF_ONE_HOME = [
  "memory",
  "cases",
  "looked",
  "updates",
  "cleanups",
  "idents",
  "mqtt-announced",
] as const;
const PURPOSE = "domusvigil:custoshome-key";

/** Why a check runs; what a person asks for always leaves a line in the log. */
type CheckedBy = "plan" | "person" | "update" | "cleanup";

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
  /** Of this build, and where people open the page: both go out with what is sent to MQTT. */
  readonly version?: string;
  readonly address?: string;
  readonly clock?: () => number;
  /** For CustosHome and the registries; tests pass their own. */
  readonly fetch?: typeof fetch;
  /** Waiting between two looks at an update or two tries of a search; tests do not wait. */
  readonly sleep?: (ms: number) => Promise<void>;
}

/**
 * Link-local addresses, where a cloud server hands out its own keys: CustosHome is never there. 127.0.0.1 is fine,
 * because both may run on one machine.
 */
const LINK_LOCAL = /^(?:169\.254\.|\[fe[89ab][0-9a-f]:|\[::ffff:a9fe:)/u;

/** `https://home.example.org/` → without the slash; null when it is no web address, or one nobody means. */
export function readUrl(input: unknown): string | null {
  if (typeof input !== "string" || !URL.canParse(input.trim())) return null;
  const url = new URL(input.trim());
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
  if (LINK_LOCAL.test(url.hostname)) return null;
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

  // The log names who asked. What runs later by itself belongs to nobody, whoever set the timer.
  const byItself = AsyncLocalStorage.snapshot();
  /** Regular checks without news share one line an hour, so the log shows that they run. */
  let quiet = { checks: 0, toldAt: -Infinity };
  /** The systems that gave CustosHome no answer at the last check, by their key. */
  let silent: ReadonlyMap<string, string> = new Map();

  const made = demoWorld(clock);
  const lookAgain = (by: CheckedBy) => () =>
    void check(by).catch((error: unknown) =>
      logger.error("A check failed", { error: String(error) }),
    );
  const worker = { store, logger, clock, ...(options.sleep ? { sleep: options.sleep } : {}) };
  // One of them at a time: an image an update has just loaded is used by nobody yet.
  const updates = createUpdates({
    ...worker,
    others: () => cleanups.isBusy(),
    ended: lookAgain("update"),
  });
  const cleanups = createCleanups({
    ...worker,
    others: () => updates.isBusy(),
    ended: lookAgain("cleanup"),
  });

  // One change after the other, so none is lost between reading and writing.
  let last: Promise<unknown> = Promise.resolve();
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = last.then(work, work);
    last = next.catch(() => undefined);
    return next;
  }

  const bridge = createBridge({
    store,
    logger,
    clock,
    version: options.version ?? "",
    ...(options.address ? { address: options.address } : {}),
    read: (language) => report(language),
    async through() {
      const where = await place();
      const hands = where.real && handsOf(where)?.hands;
      return where.real && hands ? { hands, id: `${where.real.url} ${where.real.key}` } : null;
    },
    inTurn,
  });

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
  const followUp = async (where: Place) => {
    await store.set(
      where.name("cases"),
      follow(await casesOf(where), await memoryOf(where), await settingsOf(where), iso()),
    );
    bridge.nudge();
  };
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
        kept.item.kind === "app" && kept.item.source.package === appIdOf(item) ? [kept.item] : [],
      ),
      sensors: memory.sensors,
      name: same.some(({ kept }) => kept.item.kind === "container")
        ? `${own.place.name}, ${item.name}`
        : own.place.name,
      ...(found?.link ? { link: found.link } : {}),
    };
  }

  /** The Docker behind a value that counts unused images; null for every other value. */
  async function dockerOf(where: Place, slug: string) {
    const { sensors } = await memoryOf(where);
    const sensor = sensors.find((one) => keyOf(one) === fromSlug(slug));
    const hands = handsOf(where)?.hands;
    return sensor && hands && isCleanable(sensor) ? { hands, docker: sensor.source } : null;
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
    if (!due.length) {
      if (by === "person") logger.info("Version search: there is nothing to ask about");
      return;
    }
    const began = clock();
    const wanted = by === "person" ? "by hand" : "by the plan";
    // Who did not answer is asked again every hour; that alone is no news.
    const failedBefore = (name: string) => {
      const last = looked[name];
      return last !== undefined && (last.failed !== undefined || !last.found);
    };
    const level = by === "plan" && due.every(([name]) => failedBefore(name)) ? "debug" : "info";
    logger[level](`Version search ${wanted} started: ${count(due.length, "question")}`);
    let [newerOnes, failed] = [0, 0];

    const protocol = protocolOf(by, due.length, iso);
    lastLookup = protocol;
    told(0, due.length);
    const find =
      where.from === "demo"
        ? demoFind(protocol.watching, by === "person" ? DEMO_PAUSE : 0)
        : findOnline(protocol.watching(options.fetch ?? ((...a) => fetch(...a))), options.sleep);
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
          const before = same
            .map((item) => newerThan(item, foundFor(item, looked)))
            .find((v) => v !== null);
          if (newer !== undefined) newerOnes += 1;
          const text = `${nameOf(first)}: ${newer === undefined ? "nothing newer" : `newer version ${newer || "without a number"}`}`;
          logger[newer === undefined || newer === before ? "debug" : "info"](text, { of: name });
          protocol.end({ newer: newer ?? null });
        } catch (error) {
          failed += 1;
          const isNews = by === "person" || !failedBefore(name);
          logger[isNews ? "warn" : "debug"](
            `${nameOf(first)}: newer versions could not be looked up`,
            {
              of: name,
              error: String(error),
            },
          );
          const why = error instanceof Error ? error.message : String(error);
          const before = looked[name];
          // What was found before is still the best there is.
          const kept = before?.form === LOOKED_FORM && before.found ? before : { digests };
          next[name] = {
            ...kept,
            at: iso(),
            form: LOOKED_FORM,
            failed: why,
            asked: protocol.asked(),
          };
          protocol.end({ failed: why });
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
      logger[level](
        `Version search ${wanted} done: ${count(due.length, "question")}, ${String(newerOnes)} with a newer version, ${String(failed)} without an answer`,
        { ms: clock() - began },
      );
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
    if (looking) logger.info("Version search by hand: one is running already");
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

  async function checkNow(by: CheckedBy) {
    const where = await place();
    const home = homeOf(where);
    if (!home) {
      if (by === "person") logger.info("Status check by hand: CustosHome is not connected");
      return;
    }
    const steps = stepsOf(iso);
    lastCheck = steps;
    try {
      await checkHome(where, home, steps, by);
    } finally {
      steps.finish();
    }
  }

  async function checkHome(where: Place, home: Home, steps: Steps, by: CheckedBy) {
    const began = clock();
    const wanted = {
      plan: "by the plan",
      person: "by hand",
      update: "after an update",
      cleanup: "after removing images",
    }[by];
    logger[by === "plan" ? "debug" : "info"](`Status check ${wanted} started`);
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
        const isNew = before?.why !== why;
        const isTime = clock() - quiet.toldAt >= HOUR;
        if (isNew || isTime || by !== "plan") {
          logger.warn(
            `Status check ${wanted} failed: CustosHome ${isNew ? "gives" : "still gives"} no usable answer (${why})`,
            { why, since: before?.since ?? iso(), error: String(error) },
          );
          quiet = { checks: 0, toldAt: clock() };
        }
        await store.set(where.name("trouble"), {
          why,
          since: before?.since ?? iso(),
          times: (before?.times ?? 0) + 1,
        } satisfies Trouble);
      });
      bridge.nudge();
      return;
    }
    for (const { name } of answer.failed) steps.tell("silent", { state: "none", name });
    const memory = await inTurn(async () => {
      // The connection may have changed while CustosHome was thinking.
      if ((await connection())?.key !== where.real?.key) return null;
      const before = await memoryOf(where);
      const after = remember(before, answer, iso());
      let changes = (await troubleOf(where)) ? 1 : 0;
      if (changes) logger.info("CustosHome answers again");
      for (const { level, text, details } of changesOf(before, after)) {
        logger[level](text, details);
        changes += 1;
      }
      const silentNow = new Map(answer.failed.map((one) => [sourceKey(one), one.name]));
      for (const one of answer.failed)
        if (!silent.has(sourceKey(one))) {
          logger.warn(`${one.name}: gives CustosHome no answer`, { reason: one.reason });
          changes += 1;
        }
      for (const [source, name] of silent)
        if (!silentNow.has(source)) {
          logger.info(`${name}: no longer without an answer`);
          changes += 1;
        }
      silent = silentNow;
      tellCheck(by, wanted, changes, answer, clock() - began);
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

  /** One line for a check; regular ones without news are counted and told once an hour. */
  function tellCheck(
    by: CheckedBy,
    wanted: string,
    changes: number,
    { items, sensors, failed }: Answer,
    ms: number,
  ) {
    const all = `${count(items.length, "entry", "entries")} and ${count(sensors.length, "value")} read`;
    const silentOnes = failed.length ? `, ${count(failed.length, "system")} without an answer` : "";
    const news = changes ? count(changes, "change") : "no change";
    const details = { notInOrder: items.filter((i) => i.status !== "ok").length, ms };
    quiet = { ...quiet, checks: quiet.checks + 1 };
    if (by === "plan" && !changes && clock() - quiet.toldAt < HOUR) {
      logger.debug(`Status check ${wanted} done: ${all}${silentOnes}, ${news}`, details);
      return;
    }
    const before = quiet.checks - 1;
    logger.info(
      `Status check ${wanted} done: ${all}${silentOnes}, ${news}`,
      before ? { ...details, checksWithoutNewsBefore: before } : details,
    );
    quiet = { checks: 0, toldAt: clock() };
  }

  /** One check at a time; who asks while one runs waits for it. */
  const check = (by: CheckedBy = "plan") => {
    if (running && by === "person")
      logger.info("Status check by hand: one is running already, its result counts");
    running ??= checkNow(by).finally(() => {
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
    timer = setTimeout(() => void byItself(round), wait);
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
    const [memory, cases, settings, looked, trouble, runs, removals] = await Promise.all([
      memoryOf(where),
      casesOf(where),
      settingsOf(where),
      lookedOf(where),
      troubleOf(where),
      updates.runs(where.name("updates")),
      cleanups.runs(where.name("cleanups")),
    ]);
    const counts = trouble && (trouble.times >= TIMES || !memory.at);
    return {
      from: where.from,
      memory,
      cases,
      settings,
      looked,
      updates: runs,
      cleanups: removals,
      help,
      language,
      now: iso(),
      ...(counts ? { failure: { why: trouble.why, since: trouble.since } } : {}),
    };
  }

  /** What other systems get to know. */
  async function report(language: string): Promise<Report> {
    const where = await place();
    const { address } = options;
    const idents = (await store.get<Idents>(where.name("idents"))) ?? {};
    const { cases, ...all } = await known(language);
    const made = reportOf({ known: all, cases, idents, ...(address ? { address } : {}) });
    if (JSON.stringify(made.idents) !== JSON.stringify(idents))
      await inTurn(() => store.set(where.name("idents"), made.idents));
    return made.report;
  }

  /** Changes one entry of the memory; false when there is none. */
  const change = (slug: string, said: string, edit: (kept: Kept, memory: Memory) => Kept | null) =>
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
      logger.info(`${nameOf(kept.item)}: ${said}`, { entry: name });
      return true;
    });

  /** Changes what a person said about one value; false when CustosHome does not name it. */
  const mark = (slug: string, said: string, edit: (mark: Mark, sensor: Sensor) => Mark) =>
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
      if (JSON.stringify(next) !== JSON.stringify(before))
        logger.info(`Value ${sensor.name} (${sensor.source.name}): ${said}`, { value: name });
      return true;
    });

  const setSettings = (
    edit: (settings: Settings, memory: Memory) => Settings | null,
    tell: (before: Settings, next: Settings, memory: Memory) => void,
  ) =>
    inTurn(async () => {
      const where = await place();
      const [before, memory] = [await settingsOf(where), await memoryOf(where)];
      const next = edit(before, memory);
      if (!next) return false;
      await store.set(where.name("settings"), next);
      await followUp(where);
      tell(before, next, memory);
      return true;
    });

  const knownText = (by: string | null) =>
    by === null ? "no longer marked as known" : "marked as known";
  const quietText = (hours: number) =>
    hours > 0 ? `muted for ${count(hours, "hour")}` : "no longer muted";
  // What the note says is for the people of the home, not for a log that may be passed on.
  const noteText = (note: string) => (note.trim() ? "note saved" : "note removed");

  return {
    check,
    start() {
      started = true;
      bridge.start();
      void round();
      void (async () => {
        const where = await place();
        const { minutes, lookUp } = await settingsOf(where);
        logger.info(
          {
            custoshome: `Watching the home through CustosHome, every ${count(minutes, "minute")}`,
            demo: `Watching a made-up home, every ${count(minutes, "minute")}`,
            nowhere: "Nothing to watch yet: CustosHome is not connected",
          }[where.from],
          { lookUp },
        );
        const through = handsOf(where);
        if (!through) return;
        await updates.resume(where.name("updates"), through);
        await cleanups.resume(where.name("cleanups"), through.hands);
      })().catch((error: unknown) =>
        logger.error("What was begun does not go on", { error: String(error) }),
      );
    },
    /** Resolves once the change that is being written is complete; after it, nothing is written any more. */
    stop(): Promise<void> {
      started = false;
      clearTimeout(timer);
      bridge.stop();
      return new Promise((written) => {
        // This turn never ends, so a check that still runs cannot begin another change.
        void inTurn(() => {
          written();
          return new Promise(() => {});
        });
      });
    },

    report,
    mqtt: bridge.state,
    setMqtt: (choice: MqttChoice, language: string) => bridge.choose(choice, language),
    sendMqtt: bridge.send,

    lastCheck: (): CheckRun | null => lastCheck?.read() ?? null,

    async state(language: string): Promise<HomeState> {
      const all = await known(language);
      const fresh = freshnessOf(thereOf(all.memory), all.looked);
      return {
        from: all.from,
        ...assess(all),
        ...(fresh && {
          lookup: {
            ...fresh,
            ...(all.settings.lookUp ? {} : { off: true }),
            ...(looking ? { busy: true } : {}),
          },
        }),
        settled: settledOf(all.cases, all),
      };
    },
    async selection(language: string): Promise<Selection> {
      return selectionOf(await known(language));
    },
    choose: (slug: string, choice: SystemChoice) =>
      setSettings(
        (settings, memory) => {
          const source = fromSlug(slug);
          const there = Object.values(memory.items).some(
            (k) => sourceKey(k.item.source) === source,
          );
          return there ? choose(settings, source, choice) : null;
        },
        (before, next, memory) => {
          const source = fromSlug(slug);
          const one = Object.values(memory.items).find((k) => sourceKey(k.item.source) === source);
          const changed = [
            ...changedKeys(before.sources, next.sources),
            ...changedKeys(before.items, next.items),
            ...changedKeys(before.sensors, next.sensors),
          ];
          if (changed.length)
            logger.info(`Monitoring of ${one?.item.source.name ?? source} changed`, {
              watched: choice.watch,
              changed,
            });
        },
      ),
    /** Puts one entry into a service; "" makes a service of its own of it. False when there is no such one. */
    setService: (slug: string, service: string) =>
      setSettings(
        (settings, memory) => {
          const name = fromSlug(slug);
          const item = Object.hasOwn(memory.items, name) ? memory.items[name]?.item : undefined;
          if (item?.kind !== "container") return null;
          const { usual, choices } = servicesOf(memory, settings);
          const id = service || usual.alone(item).id;
          if (!choices.has(id)) return null;
          const items = { ...settings.items, [name]: { ...settings.items[name], service: id } };
          return { ...settings, items };
        },
        (_before, next, memory) => {
          const entry = fromSlug(slug);
          const item = memory.items[entry]?.item;
          if (item)
            logger.info(`${nameOf(item)}: put into another service`, {
              entry,
              service: next.items[entry]?.service,
            });
        },
      ),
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
      await setSettings(
        (settings) => ({ ...settings, ...given }),
        (before) => {
          const changed = changedOptions(before, given);
          if (changed) logger.info(`Settings changed: ${changed}`);
        },
      );
      await again();
    },

    /** Somebody accepts the fault the entry has now; it counts no more until the state changes. */
    setKnown: (slug: string, by: string | null) =>
      change(slug, knownText(by), (before, { sensors }) => {
        const { known: _old, ...kept } = before;
        if (by === null) return kept;
        if (kept.status === "ok") return before;
        const { quietUntil: _quiet, ...loud } = kept;
        return { ...loud, known: acceptance(kept, sensors, { by, at: iso() }) };
      }),
    setQuiet: (slug: string, hours: number) =>
      change(slug, quietText(hours), ({ quietUntil: _old, ...kept }) => ({
        ...kept,
        ...(hours > 0 ? { quietUntil: iso(clock() + hours * HOUR) } : {}),
      })),
    setNote: (slug: string, note: string) =>
      change(slug, noteText(note), ({ note: _old, ...kept }) => ({
        ...kept,
        ...(note.trim() ? { note: note.trim().slice(0, NOTE_MAX) } : {}),
      })),
    /** The same for one value. "Known" is about the value it has now. */
    setValueKnown: (slug: string, by: string | null) =>
      mark(slug, knownText(by), ({ known: _old, ...kept }, { value }) => ({
        ...kept,
        ...(by === null || value === null ? {} : { known: { by, at: iso(), value } }),
      })),
    setValueQuiet: (slug: string, hours: number) =>
      mark(slug, quietText(hours), ({ quietUntil: _old, ...kept }) => ({
        ...kept,
        ...(hours > 0 ? { quietUntil: iso(clock() + hours * HOUR) } : {}),
      })),
    setValueNote: (slug: string, note: string) =>
      mark(slug, noteText(note), ({ note: _old, ...kept }) => ({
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
        bridge.nudge();
        const version = newer ? `version ${newer}` : "the newer version";
        logger.info(`${nameOf(kept.item)}: ${version} ${by === null ? "no longer " : ""}skipped`, {
          entry: name,
        });
        return true;
      }),
    /** What a person reads before an update; null when there is no such container. */
    async updatePlan(slug: string, language: string): Promise<UpdatePlan | null> {
      const where = await place();
      const [candidate, through] = [await candidateOf(where, slug), handsOf(where)];
      return candidate && through ? updates.plan(through.hands, candidate, language) : null;
    },
    /** False when something speaks against it by now. */
    async update(
      slug: string,
      wish: { readonly tag: string; readonly by: string; readonly language?: string },
    ) {
      const where = await place();
      const [candidate, through] = [await candidateOf(where, slug), handsOf(where)];
      if (!candidate || !through) return false;
      const begun = await updates.start(where.name("updates"), through, candidate, wish);
      bridge.nudge();
      return begun;
    },
    async decideUpdate(slug: string, what: "check" | "forget" | "restore" | "seen") {
      const where = await place();
      const [name, through] = [where.name("updates"), handsOf(where)];
      if (what === "seen") return updates.seen(name, fromSlug(slug));
      return through !== null && updates.decide(name, through, fromSlug(slug), what);
    },
    /** When no update runs any more. */
    updated: updates.idle,
    /** The unused images to choose from; null when the value is not about them. */
    async cleanupPlan(slug: string): Promise<CleanupPlan | null> {
      const at = await dockerOf(await place(), slug);
      return at && cleanups.plan(at.hands, at.docker);
    },
    /** False when something speaks against it by now. */
    async cleanUp(
      slug: string,
      wish: {
        readonly chosen: readonly ChosenImage[];
        readonly by: string;
        readonly language?: string;
      },
    ) {
      const where = await place();
      const at = await dockerOf(where, slug);
      return at !== null && cleanups.start(where.name("cleanups"), slug, at, wish);
    },
    cleanupSeen: async (slug: string) => cleanups.seen((await place()).name("cleanups"), slug),
    cleanedUp: cleanups.idle,
    /** Only what is not reported any more can be forgotten. */
    forget: (slug: string) => change(slug, "forgotten", (kept) => (kept.gone ? null : kept)),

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
          for (const what of OF_ONE_HOME) await store.set(`watch.${what}`, null);
        logger.info("Connection to CustosHome saved", {
          url,
          newAccess: apiKey !== "",
          anotherHome: before !== null && before.url !== url,
        });
        return "ok" as const;
      });
      if (done === "ok") {
        helpAt = 0;
        lastLookup = null;
        // A check that runs still asks the old address.
        await running?.catch(() => undefined);
        lastCheck = null;
        silent = new Map();
        await check("person");
        await again();
      }
      return done;
    },
    async disconnect() {
      await inTurn(async () => {
        for (const what of ["connection", "trouble", ...OF_ONE_HOME])
          await store.set(`watch.${what}`, null);
        logger.info("Connection to CustosHome removed, with everything remembered about it");
      });
      helpAt = 0;
      lastLookup = null;
      await running?.catch(() => undefined);
      lastCheck = null;
      silent = new Map();
      await check("person");
      await again();
    },
  };
}

export type Monitor = ReturnType<typeof createMonitor>;
