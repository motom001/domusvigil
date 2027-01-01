/**
 * Removes images no container uses, when a person chose them. CustosHome removes up to 100 with one question
 * and never one that a container uses, running or stopped. Right before the question every image is looked at
 * again, so one that is used by now, or has other tags than the person saw, stays.
 *
 * What is left to do is kept, so a removal goes on where it was after DomusVigil was started again.
 */
import type { Logger, Store } from "@basis-app/workbench/server";
import {
  CLEANUP_MAX,
  type ChosenImage,
  type CleanupPlan,
  type CleanupRun,
  type UnusedImage,
  sizeText,
} from "../../shared/watch.ts";
import { HomeError } from "./custoshome.ts";
import { CLEANUP_NEEDED, type Hands, type Image, type Removal } from "./hands.ts";
import type { Sensor, Source } from "./home.ts";
import { ANSWER_MS, type Language, WORDS, agree, languageOf } from "./plans.ts";
import { count } from "./told.ts";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const SILENT_MS = 10 * MINUTE;
const RUNS_MAX = 10;
/** The Docker package begins no new image after a minute and says so. */
const NOT_REACHED = /^not reached/u;
/** Somebody else was faster, or an answer was lost and it was this removal itself. */
const GONE = /^(?:no image with this id|already gone)/u;

interface Left extends ChosenImage {
  readonly name: string;
  readonly size: number;
  /** CustosHome was asked to remove it, so it may be gone without an answer. */
  readonly sent?: true;
}
interface Run extends CleanupRun {
  readonly docker: Source;
  readonly left: readonly Left[];
  readonly language?: Language;
  /** The plan in CustosHome: it allows these very calls, each with all of its ids. */
  readonly plan?: {
    readonly calls: readonly (readonly string[])[];
    readonly id?: string;
    readonly isOpen?: true;
  } | null;
}
type Runs = readonly Run[];
type Kept = CleanupRun["kept"][number];
type Failed = NonNullable<CleanupRun["failed"]>;

const shown = ({
  docker: _docker,
  left: _left,
  language: _language,
  plan: _plan,
  ...run
}: Run): CleanupRun => run;

/** Is this the number of images no container uses? */
export const isCleanable = ({ id, source, value }: Sensor) =>
  source.package === "docker" && id === "docker:images_unused" && Number(value) > 0;

const nameOf = ({ tags, repository }: Image) => tags.join(", ") || (repository ?? "");
const sameTags = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((tag) => b.includes(tag));
const short = ({ name, id }: Pick<Left, "name" | "id">) => `${name} ${id.slice(0, 12)}`.trim();

export function createCleanups(options: {
  readonly store: Store;
  readonly logger: Logger;
  readonly clock: () => number;
  /** Tests do not wait. */
  readonly sleep?: (ms: number) => Promise<void>;
  /** An update runs: the image it has loaded is used by nobody yet. */
  readonly others: () => boolean;
  /** Afterwards the home is looked at anew. */
  readonly ended: () => void;
}) {
  const { store, logger, clock, others, ended } = options;
  const sleep = options.sleep ?? ((ms) => new Promise<void>((done) => setTimeout(done, ms)));
  const iso = () => new Date(clock()).toISOString();
  let working: Promise<void> | null = null;

  // One change after the other, so none is lost between reading and writing.
  let last: Promise<unknown> = Promise.resolve();
  const read = async (place: string) => (await store.get<Runs>(place)) ?? [];
  function change(place: string, edit: (runs: Runs) => Runs): Promise<void> {
    const next = last.then(async () => store.set(place, edit(await read(place))));
    last = next.catch(() => undefined);
    return next;
  }

  /** Is a step of an update running in CustosHome, whoever began it? */
  async function isMoving(hands: Hands, docker: Source): Promise<boolean> {
    try {
      return (await hands.progress(docker)).jobs.some((job) => job.state === "running");
    } catch (error) {
      // A key that may not update may not read this either.
      if (error instanceof HomeError && error.why === "unusable") return false;
      throw error;
    }
  }

  async function plan(hands: Hands, docker: Source): Promise<CleanupPlan> {
    const nothing = { missing: [], images: [] };
    try {
      const missing = await hands.missing(docker, CLEANUP_NEEDED);
      if (missing.length) return { block: "rights", missing, images: [] };
      if (working || others() || (await isMoving(hands, docker)))
        return { ...nothing, block: "busy" };
      const images = (await hands.images(docker))
        .filter((image) => !image.usedBy.length)
        .map((image): UnusedImage => {
          const { id, tags, size, created } = image;
          const stays = tags.length > 1 ? { stays: true as const } : {};
          return { id, tags, name: nameOf(image), size, created, ...stays };
        });
      return { ...nothing, images, ...((await hands.plans()) ? { once: true as const } : {}) };
    } catch (error) {
      if (!(error instanceof HomeError)) throw error;
      return { ...nothing, block: "unreachable" };
    }
  }

  async function work(place: string, start: Run, hands: Hands) {
    let run = start;
    const save = async (edit: (run: Run) => Run) => {
      run = edit(run);
      await change(place, (runs) =>
        [run, ...runs.filter((one) => one.id !== run.id)].slice(0, RUNS_MAX),
      );
    };
    const images = async () => {
      const from = clock();
      for (;;)
        try {
          return new Map((await hands.images(run.docker)).map((one) => [one.id, one]));
        } catch (error) {
          if (!(error instanceof HomeError) || error.why === "refused") throw error;
          if (clock() - from > SILENT_MS) throw error;
          await sleep(5 * SECOND);
        }
    };
    /** Takes images off the list: removed, or kept with a reason. */
    const settle = (
      removed: readonly Left[],
      kept: readonly { readonly one: Left; readonly why: Kept["why"]; readonly says?: string }[],
    ) => {
      const over = new Set([...removed, ...kept.map(({ one }) => one)].map(({ id }) => id));
      if (!over.size) return Promise.resolve();
      return save((now) => ({
        ...now,
        removed: now.removed + removed.length,
        size: now.size + removed.reduce((sum, { size }) => sum + size, 0),
        kept: [
          ...now.kept,
          ...kept.map(({ one, why, says }) => ({
            name: short(one),
            why,
            ...(says ? { says } : {}),
          })),
        ],
        left: now.left.filter(({ id }) => !over.has(id)),
      }));
    };

    /** Compares what is left with what Docker has now. */
    async function look() {
      const there = await images();
      const removed: Left[] = [];
      const kept: Parameters<typeof settle>[1][number][] = [];
      for (const one of run.left) {
        const now = there.get(one.id);
        if (!now && one.sent) removed.push(one);
        else if (!now) kept.push({ one, why: "gone" });
        else if (now.usedBy.length) kept.push({ one, why: "used", says: now.usedBy.join(", ") });
        else if (!sameTags(now.tags, one.tags)) kept.push({ one, why: "changed" });
      }
      await settle(removed, kept);
      return { removed: removed.length, there };
    }

    const tellAsked = async (url?: string) => {
      if (run.asked && run.url === url) return;
      if (!run.asked) logger.info("Removal of unused images: waits for a yes in CustosHome");
      await save((now) => ({ ...now, asked: true, ...(url ? { url } : {}) }));
    };
    const tellAnswered = () => save(({ asked: _asked, url: _url, ...now }) => now);

    /** Hands in all calls at once; null when it can begin, with the plan or without one. */
    async function consent(): Promise<Failed | null> {
      if (run.plan?.isOpen) return null;
      const isWanted = async () =>
        (await hands.plans()) && (await hands.asks(run.docker, "remove"));
      if (!(await isWanted().catch(() => false))) return null;
      const ids = run.left.map(({ id }) => id);
      const calls =
        run.plan?.calls ??
        Array.from({ length: Math.ceil(ids.length / CLEANUP_MAX) }, (_, i) =>
          ids.slice(i * CLEANUP_MAX, (i + 1) * CLEANUP_MAX),
        );
      const inPlan = (id?: string) =>
        save((now) => ({ ...now, plan: { calls, ...(id ? { id } : {}) } }));
      const language = run.language ?? "en";
      // Kept as it was handed in, so that it is the same question after a start of DomusVigil.
      const planned = run.left.filter(({ id }) => calls.some((call) => call.includes(id)));
      await inPlan(run.plan?.id);
      const said = await agree({
        hands,
        docker: run.docker,
        purpose: WORDS[language].remove(
          planned.length,
          sizeText(
            planned.reduce((sum, { size }) => sum + size, 0),
            language,
          ),
          [...new Set(planned.map(({ name, id }) => name || id.slice(0, 12)))].join(", "),
        ),
        steps: calls.map((images) => ({ step: "remove", input: { images } })),
        id: run.plan?.id,
        logger,
        clock,
        sleep,
        asked: async ({ id, url }) => {
          if (id && id !== run.plan?.id) await inPlan(id);
          await tellAsked(url);
        },
      });
      await tellAnswered();
      if (said.is === "denied" || said.is === "unanswered") return { why: said.is };
      await save((now) => ({
        ...now,
        plan: said.is === "open" ? { calls, id: said.id, isOpen: true } : null,
      }));
      return null;
    }

    /** The next call: as the plan has it, or what is left of it where not everything may go any more. */
    function nextCall(there: ReadonlyMap<string, Image>) {
      const left = new Map(run.left.map((one) => [one.id, one]));
      const { calls = [], id, isOpen } = run.plan ?? {};
      const call = calls.find((ids) => ids.some((one) => left.has(one)));
      if (!isOpen || !id || !call) {
        const batch = run.left.slice(0, CLEANUP_MAX);
        return { batch, ids: batch.map((one) => one.id) };
      }
      const batch = call.flatMap((one) => left.get(one) ?? []);
      // An image that stays must not be named, and another list is not what the person allowed.
      return call.every((one) => left.has(one) || !there.has(one))
        ? { batch, ids: call, plan: id }
        : { batch, ids: batch.map((one) => one.id) };
    }

    /** Asks until there is an answer; "lost" when none came but images are gone. */
    async function remove({
      batch,
      ids,
      plan: id,
    }: ReturnType<typeof nextCall>): Promise<Removal | "lost" | "unanswered"> {
      let from = clock();
      let silentSince: number | null = null;
      // CustosHome holds the call while it asks, so the page says so before the answer.
      if (!id && (await hands.asks(run.docker, "remove").catch(() => false))) await tellAsked();
      for (;;) {
        let said: Removal;
        try {
          said = await hands.removeImages(run.docker, ids, id);
        } catch (error) {
          if (!(error instanceof HomeError) || error.why !== "unreachable") throw error;
          silentSince ??= clock();
          if (clock() - silentSince > SILENT_MS) throw error;
          await sleep(5 * SECOND);
          const there = await images();
          if (batch.every((one) => there.has(one.id))) continue;
          // It works on without us: wait until nothing goes any more.
          for (let before = there.size, now = -1; now !== before;) {
            if (now >= 0) before = now;
            await sleep(10 * SECOND);
            now = (await images()).size;
          }
          return "lost";
        }
        if (said.is !== "asked") return said;
        if (silentSince !== null) [silentSince, from] = [null, clock()];
        await tellAsked(said.url);
        if (clock() - from > ANSWER_MS) return "unanswered";
        await sleep(SECOND);
      }
    }

    async function all(): Promise<Failed | null> {
      let { there } = await look();
      if (run.left.length) {
        const no = await consent();
        if (no) return no;
        // The answer may have taken minutes.
        ({ there } = await look());
      }
      while (run.left.length) {
        const call = nextCall(there);
        const { batch } = call;
        const sent = new Set(batch.map(({ id }) => id));
        await save((now) => ({
          ...now,
          left: now.left.map((one) => (sent.has(one.id) ? { ...one, sent: true as const } : one)),
        }));
        const said = await remove(call);
        await tellAnswered();
        if (said === "unanswered") return { why: "unanswered" };
        if (said === "lost") {
          const now = await look();
          if (!now.removed) return { why: "unreachable" };
          ({ there } = now);
          continue;
        }
        if (said.is === "over") {
          // It took longer than the plan lasts: CustosHome asks for the rest by itself.
          logger.info("Removal of unused images: the plan in CustosHome is over");
          await save((now) => ({ ...now, plan: null }));
          continue;
        }
        if (said.is === "denied") return { why: "denied" };
        if (said.is === "forbidden")
          return { why: "forbidden", tool: said.tool, ...(said.says ? { says: said.says } : {}) };
        if (said.is === "refused") return { why: "said", says: said.says };
        if (said.is !== "done") return { why: "unclear" };
        const reasons = new Map(said.kept.map(({ id, reason }) => [id, reason]));
        const gone = new Set(said.removed);
        const isGone = ({ id }: Left) => gone.has(id) || GONE.test(reasons.get(id) ?? "");
        const before = run.left.length;
        await settle(
          batch.filter(isGone),
          batch.flatMap((one) => {
            const says = reasons.get(one.id);
            return isGone(one) || says === undefined || NOT_REACHED.test(says)
              ? []
              : [{ one, why: "said" as const, says }];
          }),
        );
        if (run.left.length === before) return { why: "unclear" };
        ({ there } = await look());
      }
      return null;
    }

    let failed: Failed | null;
    try {
      failed = await all();
    } catch (error) {
      logger.warn("Removal of unused images broke off", { error: String(error) });
      failed = { why: error instanceof HomeError ? "unreachable" : "unclear" };
    }
    const over = run.plan?.id;
    await save(({ asked: _asked, url: _url, ...now }) => ({
      ...now,
      plan: null,
      to: iso(),
      ...(failed ? { failed } : {}),
    }));
    // It ends by itself, too.
    if (over) await hands.planDone(over).catch(() => undefined);
    logger[failed ? "warn" : "info"](
      `Removal of unused images ${failed ? "ended early" : "done"}: ${count(run.removed, "image")} removed, ${String(run.chosen - run.removed)} still there or gone before`,
      {
        sizeGb: Math.round(run.size / 1e7) / 100,
        ...(run.kept.length ? { kept: run.kept } : {}),
        ...failed,
      },
    );
  }

  function begin(run: () => Promise<void>) {
    working = run()
      .catch((error: unknown) =>
        logger.error("Removal of unused images broke off", { error: String(error) }),
      )
      .finally(() => {
        working = null;
        ended();
      });
  }

  return {
    plan,
    runs: async (place: string): Promise<readonly CleanupRun[]> => (await read(place)).map(shown),
    /** A person has read how it ended; false while it runs. */
    async seen(place: string, id: string): Promise<boolean> {
      let found = false;
      await change(place, (runs) =>
        runs.filter((run) => {
          const isIt = run.id === id && run.to !== undefined;
          found ||= isIt;
          return !isIt;
        }),
      );
      return found;
    },
    /** False when it cannot begin, or nothing of what was chosen is there as it was. */
    async start(
      place: string,
      id: string,
      { hands, docker }: { readonly hands: Hands; readonly docker: Source },
      {
        chosen,
        by,
        language = "en",
      }: {
        readonly chosen: readonly ChosenImage[];
        readonly by: string;
        readonly language?: string;
      },
    ): Promise<boolean> {
      const { block, images } = await plan(hands, docker);
      const wanted = new Map(chosen.map((one) => [one.id, one.tags]));
      const left = images.flatMap(({ id: image, tags, name, size, stays }): Left[] => {
        const then = wanted.get(image);
        return then && !stays && sameTags(then, tags) ? [{ id: image, tags, name, size }] : [];
      });
      // Nothing may come between the last look and the beginning.
      if (block || !left.length || working || others()) return false;
      const run: Run = {
        id,
        by,
        from: iso(),
        chosen: left.length,
        removed: 0,
        size: 0,
        kept: [],
        language: languageOf(language),
        docker,
        left,
      };
      logger.info(`Removal of ${count(left.length, "unused image")} started`, {
        images: left.map(short),
      });
      // The page finds it as soon as it asks.
      const noted = change(place, (runs) => [run, ...runs.filter((one) => one.id !== id)]);
      begin(async () => {
        await noted;
        await work(place, run, hands);
      });
      await noted;
      return true;
    },
    /** After a start of DomusVigil: goes on with what was not over. */
    async resume(place: string, hands: Hands) {
      const run = (await read(place)).find((one) => !one.to);
      if (!run || working) return;
      logger.info("Removal of unused images: goes on after the start of DomusVigil");
      begin(() => work(place, run, hands));
    },
    idle: async () => {
      await working;
    },
    isBusy: () => working !== null,
  };
}
