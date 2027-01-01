/**
 * Moves one container to another version when a person asks for it: load the image while the old container
 * runs, move over, look whether it runs, then set the version in the compose file and remove the old
 * container, or bring it back. CustosHome takes the single steps and may ask the person before each one.
 *
 * Every change of a run is kept, so an update goes on where it was after DomusVigil was started again.
 * Before a step is asked for a second time, CustosHome is asked whether it was taken already.
 */
import type { Logger, Store } from "@basis-app/workbench/server";
import type { UpdateBlock, UpdatePlan, UpdateRun, UpdateStep } from "../../shared/watch.ts";
import { itemName } from "./catalogue.ts";
import { versionPlace } from "./compose.ts";
import { HomeError } from "./custoshome.ts";
import { type Hands, type Job, type Progress, type Said, type Step, inputOf } from "./hands.ts";
import { type Home, type Item, type Sensor, type Source, keyOf, toSlug } from "./home.ts";
import { shortImage } from "./names.ts";
import { ANSWER_MS, type Language, WORDS, agree, languageOf } from "./plans.ts";
import { type Found, isFixed, newerThan, runningVersion } from "./newest.ts";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
/** AdGuard Home or the network may be what is being moved, so silence is normal for a while. */
const SILENT_MS = 10 * MINUTE;
/** A big database may take this long to start anew. */
const CHECK_MS = 10 * MINUTE;
/** So often not running while it is looked at: it starts again and again, or not at all. */
const DOWN_TIMES = 10;
const RUNS_MAX = 20;

/** The words of the log. */
const STEP: Readonly<Record<UpdateStep["what"], string>> = {
  plan: "ask for all steps at once",
  pull: "load the image",
  replace: "move over to the new container",
  check: "look whether it runs",
  compose: "set the version in the compose file",
  forget: "remove the old container",
  restore: "go back to the old container",
};
const STATE: Readonly<Record<Exclude<UpdateStep["state"], "failed">, string>> = {
  running: "begun",
  asked: "waits for a yes in CustosHome",
  done: "done",
};
const END: Readonly<Record<NonNullable<UpdateRun["end"]>, string>> = {
  done: "finished",
  back: "ended, the old version runs again",
  open: "waits for a person to decide, the old container is still there",
  unchanged: "ended, nothing was changed",
};

const SELF = /(?:^|\/)domusvigil$/u;
const CUSTOSHOME = /(?:^|\/)custoshome$/u;
/** As in CustosHome, which refuses them in any case: without them nobody reaches it to go back. */
const PROXY =
  /(?:^|\/)(?:nginx-proxy-manager|nginx-proxy|traefik|caddy|swag|haproxy|cloudflared|zoraxy|npmplus)(?:-[\w.-]+)?$/u;
const DNS =
  /(?:^|\/)(?:adguardhome|pihole|unbound|bind9?|technitium|dns-server|dnsmasq|blocky|coredns)(?:-[\w.-]+)?$/u;

interface Run extends UpdateRun {
  readonly key: string;
  readonly container: string;
  readonly source: Source;
  /** The tag to ask for; null keeps the one it has. */
  readonly tag: string | null;
  /** What was in order before and has to be again: the apps that run in the container. */
  readonly apps: readonly string[];
  /** Its own health check failed before already, so it says nothing about the update. */
  readonly ill?: true;
  /** A fixed version: what to change in the compose file, by the name of the service there. */
  readonly compose?: { readonly service: string; readonly name: string; readonly from: string };
  /** The plan in CustosHome; named with every call once the person allowed it. */
  readonly plan?: string | null;
  /** What the person who started it reads; missing in a run from before there were plans. */
  readonly language?: Language;
}
type Runs = readonly Run[];

/** What the page may know of a run. */
const shown = (run: Run): UpdateRun => ({
  id: run.id,
  name: run.name,
  by: run.by,
  from: run.from,
  ...(run.to ? { to: run.to } : {}),
  image: run.image,
  before: run.before,
  after: run.after,
  steps: run.steps,
  ...(run.byHand ? { byHand: run.byHand } : {}),
  ...(run.end ? { end: run.end } : {}),
});

type Outcome = Pick<UpdateStep, "why" | "says" | "tool"> | null;
const forbidden = ({ tool, says }: Extract<Said, { is: "forbidden" }>): Outcome => ({
  why: "forbidden",
  tool,
  ...(says ? { says } : {}),
});

/** What is known about the home, for one container. */
export interface Candidate {
  readonly key: string;
  readonly item: Item;
  readonly found: Found | undefined;
  /** Everything else in the home that is still named. */
  readonly others: readonly Item[];
  /** What runs in this container, by its own word. */
  readonly apps: readonly Item[];
  readonly sensors: readonly Sensor[];
  readonly name: string;
  readonly link?: string;
}

/** `docker:garden/db/2` → project, service and number; null without compose. */
function composeOf({ id }: Item) {
  const [, project, service, number] = /^docker:([^/]+)\/([^/]+)(?:\/(\d+))?$/u.exec(id) ?? [];
  return project && service ? { project, service, number } : null;
}

/** The moment of the last backup, as a package names it: `…:last_backup` with a time, null for never. */
function lastBackup({ apps, sensors }: Candidate): string | null | undefined {
  const own = new Set(apps.map(({ source }) => `${source.package}|${source.connection ?? ""}`));
  const said = sensors.find(
    ({ id, source }) =>
      /[:/]last_backup$/u.test(id) && own.has(`${source.package}|${source.connection ?? ""}`),
  );
  if (!said) return undefined;
  return typeof said.value === "string" && !Number.isNaN(Date.parse(said.value))
    ? new Date(said.value).toISOString()
    : null;
}

/** What speaks against it without asking anybody. */
function blockOf(item: Item): UpdateBlock | undefined {
  const image = item.image?.name ?? "";
  if (SELF.test(image)) return "self";
  if (CUSTOSHOME.test(image)) return "custoshome";
  if (PROXY.test(image)) return "proxy";
  if (!image || !item.image?.tag) return "pinned";
  if (item.status === "down") return "stopped";
  // Compose sets one version for all of them.
  if (composeOf(item)?.number) return "several";
  return undefined;
}

/** "Up 12 seconds" may be a container that starts again and again; a minute is not. */
const isYoung = (status: string) => /^Up (?:Less than a second|\d+ seconds?)\b/u.test(status);

export function createUpdates(options: {
  readonly store: Store;
  readonly logger: Logger;
  readonly clock: () => number;
  /** Tests do not wait. */
  readonly sleep?: (ms: number) => Promise<void>;
  /** Something else changes Docker right now, such as the removal of images. */
  readonly others?: () => boolean;
  /** After an update the home is looked at anew. */
  readonly ended: () => void;
}) {
  const { store, logger, clock, ended, others: isOtherBusy = () => false } = options;
  const sleep = options.sleep ?? ((ms) => new Promise<void>((done) => setTimeout(done, ms)));
  const iso = () => new Date(clock()).toISOString();
  /** One update at a time, like the steps in CustosHome. */
  let working: Promise<void> | null = null;

  // One change after the other, so none is lost between reading and writing.
  let last: Promise<unknown> = Promise.resolve();
  const read = async (place: string) => (await store.get<Runs>(place)) ?? [];
  function change(place: string, edit: (runs: Runs) => Runs): Promise<void> {
    const next = last.then(async () => store.set(place, edit(await read(place))));
    last = next.catch(() => undefined);
    return next;
  }

  /** Everything that is done for one run, with what it takes. */
  function worker(place: string, start: Run, hands: Hands, home: Home, again: boolean) {
    let run = start;
    const save = async (news: Partial<Run>) => {
      run = { ...run, ...news };
      await change(place, (runs) =>
        [run, ...runs.filter((one) => one.key !== run.key)].slice(0, RUNS_MAX),
      );
    };
    /** A new step, or news of the one that is there. */
    const tell = async (what: UpdateStep["what"], news: Partial<UpdateStep> = {}) => {
      const step: UpdateStep = { what, state: "running", at: iso(), ...news };
      const before = run.steps.find((one) => one.what === what);
      const { at: _a, ...a } = step;
      const { at: _b, ...b } = before ?? {};
      if (JSON.stringify(a) === JSON.stringify(b)) return;
      await save({
        steps: before
          ? run.steps.map((one) => (one === before ? { ...step, at: before.at } : one))
          : [...run.steps, step],
      });
      // Why a step failed is told where that is known; how many layers are loaded is not worth a line.
      if (step.state !== before?.state && step.state !== "failed")
        logger.info(`Update of ${run.name}: ${STEP[what]}, ${STATE[step.state]}`, { of: run.key });
    };
    const forgetSteps = (...what: UpdateStep["what"][]) =>
      save({ steps: run.steps.filter((one) => !what.includes(one.what)) });

    /** Asks until somebody answers, for as long as silence is normal. */
    async function patient<T>(ask: () => Promise<T>): Promise<T> {
      const from = clock();
      for (;;)
        try {
          return await ask();
        } catch (error) {
          if (!(error instanceof HomeError) || error.why === "refused") throw error;
          if (clock() - from > SILENT_MS) throw error;
          await sleep(5 * SECOND);
        }
    }
    /** The plan the calls belong to, while the person's yes counts. */
    const planned = () => (run.plan && isDone("plan") ? run.plan : undefined);
    const progress = () => patient(() => hands.progress(run.source, planned()));
    /** A plan ends 15 minutes after its last call, and looking or asking may take longer. */
    const keepPlan = async () => {
      if (planned()) await progress();
    };
    /** What the kept containers say about a step nobody saw the end of. */
    const isTaken = (step: Step, { kept }: Progress) => {
      const pair = kept.some((one) => one.container === run.container);
      return step === "replace" ? pair : step !== "pull" && !pair;
    };

    /** Takes one step to its end; null when it is done. */
    async function take(step: Step, resumed: boolean): Promise<Outcome> {
      const isIt = (job: Job) => job.step === step && job.container === run.container;
      const mark = (job: Job) => `${String(job.id)} ${job.started}`;
      const begun = run.steps.find((one) => one.what === step)?.at ?? iso();
      await tell(step);
      let now = await progress();
      // Begun before DomusVigil was started anew: it may be over by now.
      const isOld = (one: Job) =>
        one.state !== "running" && !(resumed && Date.parse(one.started) >= Date.parse(begun));
      const old = new Set(now.jobs.filter(isOld).map(mark));
      let job = now.jobs.find((one) => isIt(one) && !old.has(mark(one)));
      if (!job && (resumed || step === "forget") && isTaken(step, now)) return null;
      const from = clock();
      if (!job && !planned() && (await patient(() => hands.asks(run.source, step))))
        await tell(step, { state: "asked" });
      while (!job) {
        let said;
        try {
          said = await hands.take(run.source, step, run.container, run.tag, planned());
        } catch (error) {
          if (!(error instanceof HomeError) || error.why !== "unreachable") throw error;
          if (clock() - from > SILENT_MS) throw error;
          await sleep(3 * SECOND);
        }
        if (said?.is === "over") {
          // It took longer than the plan lasts: CustosHome asks for this step by itself.
          logger.info(`Update of ${run.name}: the plan in CustosHome is over`, { of: run.key });
          await save({ plan: null });
          if (await patient(() => hands.asks(run.source, step)))
            await tell(step, { state: "asked" });
          continue;
        }
        if (said?.is === "denied") return { why: "denied" };
        if (said?.is === "forbidden") return forbidden(said);
        if (said?.is === "refused") return { why: "said", says: said.says };
        if (said?.is === "asked") {
          await tell(step, { state: "asked", ...(said.url ? { url: said.url } : {}) });
          if (clock() - from > ANSWER_MS) return { why: "unanswered" };
          await sleep(SECOND);
          continue;
        }
        // Begun, or the answer was lost on the way: the list tells.
        now = await progress();
        job = now.jobs.find((one) => isIt(one) && !old.has(mark(one)));
        if (!job && isTaken(step, now)) return null;
        if (!job && said) return { why: "said", says: "" };
      }
      await tell(step);
      for (;;) {
        if (job.state === "done") return null;
        if (job.state === "failed") return { why: "said", says: job.says };
        const [, count, total] = /^(\d+) of (\d+) layers/u.exec(job.says) ?? [];
        if (count && total) await tell(step, { count: Number(count), total: Number(total) });
        await sleep(2 * SECOND);
        now = await progress();
        const same: Job = job;
        const next = now.jobs.find((one) => isIt(one) && mark(one) === mark(same));
        // CustosHome was started anew and puts right by itself what was half done.
        if (!next) return isTaken(step, now) ? null : { why: "said", says: "" };
        job = next;
      }
    }

    /** The same with its place among the steps; true when it is done. */
    async function step(what: UpdateStep["what"], work: () => Promise<Outcome>): Promise<boolean> {
      let out: Outcome;
      try {
        out = await work();
      } catch (error) {
        logger.warn(`Update of ${run.name}: ${STEP[what]}, broke off`, {
          of: run.key,
          step: what,
          error: String(error),
        });
        out = { why: error instanceof HomeError ? "unreachable" : "said" };
      }
      if (out)
        logger.warn(`Update of ${run.name}: ${STEP[what]}, not done`, {
          of: run.key,
          step: what,
          ...out,
        });
      await tell(what, out ? { state: "failed", ...out } : { state: "done" });
      return out === null;
    }

    /** Does it run, and do the apps in it answer as they did before? */
    async function check(): Promise<Outcome> {
      await tell("check");
      const from = clock();
      let down = 0;
      for (let ready = false; !ready; await sleep(5 * SECOND)) {
        const pair = (await progress()).kept.find((one) => one.container === run.container);
        if (!pair) return { why: "unclear" };
        const { state, status } = pair;
        if (state !== "running") down += 1;
        else if (status.includes("(healthy)")) ready = true;
        else if (!/\(health: starting\)/u.test(status) && !isYoung(status))
          ready = !status.includes("(unhealthy)") || run.ill === true;
        if (down >= DOWN_TIMES) return { why: "down" };
        if (ready) break;
        if (clock() - from > CHECK_MS) return { why: "unclear" };
      }
      if (!run.apps.length) return null;
      for (;;) {
        const answer = await patient(() => home.ask());
        const fine = new Set(answer.items.filter((i) => i.status === "ok").map(keyOf));
        if (run.apps.every((key) => fine.has(key))) return null;
        if (clock() - from > CHECK_MS) return { why: "unclear" };
        await keepPlan();
        await sleep(15 * SECOND);
      }
    }

    /** Sets the version in the compose file, or notes the line a person has to change. */
    async function compose({ service, name, from }: NonNullable<Run["compose"]>): Promise<Outcome> {
      await tell("compose");
      const to = run.tag ?? from;
      const files = await hands.composeFiles(run.source, run.container);
      const hand = (file: string | null = files[0] ?? null) =>
        save({ byHand: { file, old: `${name}:${from}`, new: `${name}:${to}` } });
      const asked = clock();
      for (;;) {
        await keepPlan();
        // Read again every time: the file counts only as it is now.
        const there = await placeIn(hands, files, { service, image: name, from, to });
        if (there === "set") return null;
        if (!there) {
          await hand();
          return { why: "unclear" };
        }
        const said = await hands.edit(there.file, there.place.old, there.place.new);
        if (said.is === "done") return null;
        if (said.is === "asked" && clock() - asked <= ANSWER_MS) {
          await tell("compose", { state: "asked", ...(said.url ? { url: said.url } : {}) });
          await sleep(SECOND);
          continue;
        }
        await hand(there.file.path);
        if (said.is === "asked") return { why: "unanswered" };
        if (said.is === "forbidden") return forbidden(said);
        return said.is === "refused" ? { why: "said", says: said.says } : { why: said.is };
      }
    }

    const end = async (how: NonNullable<Run["end"]>) => {
      await save({ to: iso(), end: how });
      logger[how === "done" ? "info" : "warn"](`Update of ${run.name}: ${END[how]}`, {
        of: run.key,
        from: run.before,
        to: run.after,
      });
      // While a person decides, what they decide still belongs to it.
      if (how === "open" || !run.plan) return;
      const { plan: over } = run;
      await save({ plan: null });
      // It ends by itself, too.
      await hands.planDone(over).catch(() => undefined);
    };
    const isDone = (what: UpdateStep["what"]) =>
      run.steps.some((one) => one.what === what && one.state === "done");
    /** A step that was begun before DomusVigil was started anew may have been taken. */
    const begun = (what: UpdateStep["what"]) => again && run.steps.some((one) => one.what === what);

    async function finish() {
      const { compose: todo } = run;
      // Before the old container goes, so that compose does not go back to the old version.
      if (todo && !isDone("compose") && !run.byHand) await step("compose", () => compose(todo));
      const before = begun("forget");
      await end((await step("forget", () => take("forget", before))) ? "done" : "open");
    }
    async function restore() {
      const before = begun("restore");
      await end((await step("restore", () => take("restore", before))) ? "back" : "open");
    }
    async function look() {
      if (await step("check", check)) return finish();
      // Only what surely does not run goes back by itself: a slow start may be changing its data.
      const { why } = run.steps.find((one) => one.what === "check") ?? {};
      return why === "down" ? restore() : end("open");
    }

    /**
     * Hands in every step at once, also the way back, so that it does not wait for another yes. True when it
     * can begin: with the plan, or without one where CustosHome asks for none or takes none.
     */
    async function consent(): Promise<boolean> {
      const STEPS = ["pull", "replace", "restore", "forget"] as const;
      const isWanted = await patient(async () => {
        if (!(await hands.plans())) return false;
        const asks = await Promise.all(STEPS.map((one) => hands.asks(run.source, one)));
        return asks.includes(true);
      }).catch(() => false);
      if (!isWanted) return true;
      const words = WORDS[run.language ?? "en"];
      const when: Partial<Record<Step, string>> = { restore: words.back, forget: words.clean };
      let isNone = false;
      const isAllowed = await step("plan", async () => {
        const said = await agree({
          hands,
          docker: run.source,
          purpose: words.update(run.name, run.after),
          steps: STEPS.map((one) => ({
            step: one,
            input: inputOf(one, run.container, run.tag),
            ...(when[one] ? { when: when[one] } : {}),
          })),
          id: run.plan ?? undefined,
          logger,
          clock,
          sleep,
          asked: async ({ id, url }) => {
            if (id && id !== run.plan) await save({ plan: id });
            await tell("plan", { state: "asked", ...(url ? { url } : {}) });
          },
        });
        if (said.is === "open") await save({ plan: said.id });
        isNone = said.is === "none";
        return said.is === "denied" || said.is === "unanswered" ? { why: said.is } : null;
      });
      if (isNone) await forgetSteps("plan");
      return isAllowed;
    }

    // Kept before anything happens.
    const noted = save({});
    return {
      noted,
      async all() {
        await noted;
        if (isDone("restore")) return end("back");
        if (run.steps.some((one) => one.what === "restore")) return restore();
        if (isDone("check")) return finish();
        if (run.steps.every((one) => one.what === "plan" && one.state !== "done"))
          if (!(await consent())) return end("unchanged");
        for (const what of ["pull", "replace"] as const) {
          if (isDone(what)) continue;
          const before = begun(what);
          if (await step(what, () => take(what, before))) continue;
          // CustosHome goes back by itself when the new container does not start.
          const { kept } = await progress().catch(() => ({ kept: [] }));
          const both = kept.some((one) => one.container === run.container);
          return end(what === "replace" && both ? "open" : "unchanged");
        }
        return look();
      },
      /** What a person decided while both containers are there. */
      async decide(what: "check" | "forget" | "restore") {
        await noted;
        await forgetSteps(what, ...(what === "check" ? (["restore", "forget"] as const) : []));
        if (what === "check") return look();
        return what === "forget" ? finish() : restore();
      },
    };
  }

  /** Lets a run work in the background; the page reads how far it is. */
  function begin(key: string, work: () => Promise<void>) {
    working = work()
      .catch((error: unknown) => logger.error("An update broke off", { key, error: String(error) }))
      .finally(() => {
        working = null;
        ended();
      });
  }

  async function plan(hands: Hands, candidate: Candidate, language: string): Promise<UpdatePlan> {
    const { key, item, found, others, link } = candidate;
    const tag = item.image?.tag ?? "";
    const image = item.image?.name ?? "";
    const newer = newerThan(item, found);
    const fixed = isFixed(tag);
    const own = composeOf(item);
    const backup = lastBackup(candidate);
    const choices = fixed
      ? (found?.higher ?? (newer ? [newer] : [])).map((one) => ({ tag: one, name: one }))
      : newer === null
        ? []
        : [{ tag, name: newer }];
    const siblings = others.filter(
      (one) =>
        own &&
        one.kind === "container" &&
        composeOf(one)?.project === own.project &&
        one.image?.name === image &&
        one.image.tag === tag,
    );

    let block = blockOf(item);
    let missing: readonly string[] = [];
    let compose: UpdatePlan["compose"];
    let isOnce = false;
    if (!block)
      try {
        missing = await hands.missing(item.source);
        if (missing.length) block = "rights";
        else {
          const now = await hands.progress(item.source);
          if (now.kept.some((one) => one.container === item.name)) block = "kept";
          else if (working || isOtherBusy() || now.jobs.some((job) => job.state === "running"))
            block = "busy";
        }
        isOnce = !block && (await hands.plans());
        const [first] = choices;
        if (!block && fixed && own && first) {
          const files = await hands.composeFiles(item.source, item.name);
          const there = await placeIn(hands, files, {
            service: own.service,
            image,
            from: tag,
            to: first.tag,
          });
          compose =
            there && there !== "set"
              ? { how: "edit", file: there.file.path }
              : { how: "hand", file: files[0] ?? null };
        }
      } catch (error) {
        block = error instanceof HomeError && error.why === "unusable" ? "old" : "unreachable";
      }
    return {
      id: toSlug(key),
      name: candidate.name || itemName(item, language),
      image: image + (tag ? `:${tag}` : ""),
      before: runningVersion(item, found) ?? "",
      moving: fixed ? null : tag,
      choices,
      ...(link ? { link } : {}),
      ...(block ? { block } : {}),
      missing,
      ...(isOnce ? { once: true as const } : {}),
      ...(compose ? { compose } : {}),
      ...(DNS.test(shortImage(image)) ? { dns: true } : {}),
      siblings: siblings.map((one) => one.name),
      ...(backup === undefined ? {} : { lastBackup: backup }),
    };
  }

  return {
    plan,
    async runs(place: string): Promise<readonly UpdateRun[]> {
      return (await read(place)).map(shown);
    },
    /** A person has read how it ended. False while it runs or waits for a decision. */
    async seen(place: string, key: string): Promise<boolean> {
      let found = false;
      await change(place, (runs) =>
        runs.filter((one) => {
          const isIt = one.key === key && one.to !== undefined && one.end !== "open";
          found ||= isIt;
          return !isIt;
        }),
      );
      return found;
    },

    /** False when it cannot begin, or not with this version. */
    async start(
      place: string,
      { hands, home }: { readonly hands: Hands; readonly home: Home },
      candidate: Candidate,
      wish: { readonly tag: string; readonly by: string; readonly language?: string },
    ): Promise<boolean> {
      const asked = await plan(hands, candidate, "en");
      const choice = asked.choices.find((one) => one.tag === wish.tag);
      // Nothing may come between the last look and the beginning.
      if (asked.block || !choice || working || isOtherBusy()) return false;
      const { key, item, apps } = candidate;
      const own = composeOf(item);
      const from = item.image?.tag ?? "";
      const run: Run = {
        id: asked.id,
        key,
        name: asked.name,
        by: wish.by,
        from: iso(),
        image: asked.image,
        before: asked.before,
        after: choice.name,
        steps: [],
        language: languageOf(wish.language ?? "en"),
        container: item.name,
        source: item.source,
        tag: asked.moving === null ? choice.tag : null,
        apps: apps.filter((app) => app.status === "ok").map(keyOf),
        ...(item.status === "ok" ? {} : { ill: true as const }),
        ...(asked.moving === null && own
          ? { compose: { service: own.service, name: item.image?.name ?? "", from } }
          : {}),
      };
      logger.info(`Update of ${run.name} started: ${run.before || "?"} → ${run.after || "?"}`, {
        of: key,
        image: run.image,
      });
      const one = worker(place, run, hands, home, false);
      begin(key, one.all);
      // The page finds it as soon as it asks.
      await one.noted;
      return true;
    },

    /** While both containers are there; false when there is nothing to decide. */
    async decide(
      place: string,
      { hands, home }: { readonly hands: Hands; readonly home: Home },
      key: string,
      what: "check" | "forget" | "restore",
    ): Promise<boolean> {
      const run = (await read(place)).find((one) => one.key === key);
      if (run?.end !== "open" || working) return false;
      const { to: _to, end: _end, ...open } = run;
      logger.info(`Update of ${run.name}: a person decided to ${STEP[what]}`, { of: key });
      const one = worker(place, open, hands, home, true);
      begin(key, () => one.decide(what));
      await one.noted;
      return true;
    },

    /** After a start of DomusVigil: goes on with what was not over. */
    async resume(place: string, { hands, home }: { readonly hands: Hands; readonly home: Home }) {
      const run = (await read(place)).find((one) => !one.to);
      if (!run || working) return;
      logger.info(`Update of ${run.name}: goes on after the start of DomusVigil`, { of: run.key });
      begin(run.key, () => worker(place, run, hands, home, true).all());
    },
    idle: async () => {
      await working;
    },
    isBusy: () => working !== null,
  };
}
export type Updates = ReturnType<typeof createUpdates>;

/** The compose file with the version in it; "set" when the new one stands there already. */
async function placeIn(
  hands: Hands,
  files: readonly string[],
  what: Parameters<typeof versionPlace>[1],
) {
  let set = false;
  for (const path of files)
    for await (const file of hands.find(path)) {
      const place = versionPlace(file.text, what);
      // CustosHome hides passwords, so a line with one is not in the file as it stands here.
      if (place && !place.old.includes("(hidden)")) return { file, place };
      set ||= versionPlace(file.text, { ...what, from: what.to, to: what.from }) !== null;
    }
  return set ? ("set" as const) : null;
}
