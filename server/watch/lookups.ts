/**
 * When newer versions are looked up, who is asked, and the protocol of it: what a person sees under
 * "Version check". The questions themselves are in `newest.ts`.
 */
import type {
  AskedAddress,
  LookupLine,
  LookupPlan,
  LookupRun,
  LookupSource,
  LookupState,
} from "../../shared/watch.ts";
import { type Looked, foundFor } from "./assess.ts";
import type { Item } from "./home.ts";
import { askedHosts, firstAddress, isFixed, lookupKey, newerThan } from "./newest.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** 5 January 1970 was a Monday; every plan counts from there, so 6, 12 and 24 hours and a week fit. */
const MONDAY = 4 * DAY;

/** How far the clocks of a time zone are ahead of UTC at a moment. */
function aheadOf(zone: string, ms: number): number {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(ms);
  const of = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const wall = Date.UTC(of("year"), of("month") - 1, of("day"), of("hour"), of("minute"));
  return wall - Math.floor(ms / MINUTE) * MINUTE;
}

/** The last time of the plan up to now and the next one after it; null when only a person starts it. */
export function slotsOf(
  { every, at, weekday, zone }: LookupPlan,
  now: number,
): { readonly last: number; readonly next: number } | null {
  if (every === 0) return null;
  const [hours = 0, minutes = 0] = at.split(":").map(Number);
  const step = every * HOUR;
  const start =
    MONDAY + (every === 168 ? (weekday - 1) * DAY : 0) + hours * HOUR + minutes * MINUTE;
  const count = Math.floor((now + aheadOf(zone, now) - start) / step);
  // By the clock on the wall, so 4:00 stays 4:00 in summer and in winter.
  const slots = [-2, -1, 0, 1, 2].map((i) => {
    const wall = start + (count + i) * step;
    return wall - aheadOf(zone, wall - aheadOf(zone, wall));
  });
  const last = slots.filter((slot) => slot <= now).at(-1) ?? now - step;
  const next = slots.find((slot) => slot > now) ?? now + step;
  return { last, next };
}

/**
 * One question for every image and tag, or repository, with everything it is asked for. Releases come
 * first: GitHub answers only so many questions an hour, and for an image it is only asked what is new.
 */
export function questionsOf(items: readonly Item[]): Map<string, Item[]> {
  const questions = new Map<string, Item[]>();
  for (const item of items) {
    // What a system says about its own updates needs no question.
    if (!item.lookup || item.reported) continue;
    const key = lookupKey(item.lookup);
    questions.set(key, [...(questions.get(key) ?? []), item]);
  }
  const isRelease = ([, [first]]: [string, Item[]]) => first?.lookup?.from === "github";
  return new Map([...questions].sort((a, b) => Number(isRelease(b)) - Number(isRelease(a))));
}

/** What is asked about, in the words of the registry. */
const aboutOf = ({ lookup }: Item) =>
  lookup?.from === "image" ? `${lookup.image}:${lookup.tag ?? "latest"}` : (lookup?.repo ?? "");

/** Everything the next lookup asks, and what came out last time. */
export function sourcesOf(
  items: readonly Item[],
  looked: Readonly<Record<string, Looked>>,
): LookupSource[] {
  return [...questionsOf(items)]
    .flatMap(([key, same]): LookupSource[] => {
      const [first] = same;
      if (!first?.lookup) return [];
      const last = looked[key];
      const answers = same.map((item) => foundFor(item, looked));
      const newer = same.map((item, i) => newerThan(item, answers[i])).find((v) => v !== null);
      const entries = new Map(same.map(({ name, kind }) => [`${kind} ${name}`, { name, kind }]));
      return [
        {
          id: key,
          hosts: askedHosts(first),
          about: aboutOf(first),
          question:
            first.lookup.from === "github"
              ? "release"
              : isFixed(first.lookup.tag)
                ? "higher"
                : "behind",
          for: [...entries.values()],
          asked: last?.asked?.length ? last.asked : [{ address: firstAddress(first) }],
          ...(last ? { at: last.at } : {}),
          ...(newer ? { newer } : {}),
          ...(last?.failed === undefined ? {} : { failed: last.failed }),
          result: !last
            ? "never"
            : last.failed !== undefined || !last.found
              ? "failed"
              : answers.includes(undefined)
                ? "never"
                : newer !== undefined
                  ? "newer"
                  : "same",
        },
      ];
    })
    .sort(
      (a, b) =>
        (a.hosts[0] ?? "").localeCompare(b.hosts[0] ?? "") || a.about.localeCompare(b.about),
    );
}

/**
 * How fresh the versions are. The oldest answer counts: a single question that is asked again after a
 * failure does not make the others newer.
 */
export function freshnessOf(
  items: readonly Item[],
  looked: Readonly<Record<string, Looked>>,
): Pick<LookupState, "at" | "failed"> | null {
  const names = [...questionsOf(items).keys()];
  if (!names.length) return null;
  const answers = names.flatMap((name) => looked[name] ?? []);
  return {
    at: answers.map(({ at }) => at).sort()[0] ?? null,
    failed: answers.filter(({ failed, found }) => failed !== undefined || !found).length,
  };
}

/** Writes down a lookup while it runs; the page reads it again and again. */
export function protocolOf(by: LookupRun["by"], total: number, iso: () => string) {
  const lines: LookupLine[] = [];
  let about = "";
  let begun = 0;
  let done = 0;
  const from = iso();
  let to: string | undefined;
  return {
    /** Every question on the internet goes through here, so none is missing from the protocol. */
    watching(get: typeof fetch): typeof fetch {
      return async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input);
        const line = {
          what: "ask" as const,
          at: iso(),
          about,
          // Without what follows the "?": it says nothing to a person.
          address: url.host + url.pathname,
        };
        const place = lines.push({ ...line, answer: "waiting" }) - 1;
        try {
          const response = await get(input, init);
          lines[place] = { ...line, answer: response.status };
          return response;
        } catch (error) {
          lines[place] = { ...line, answer: "none" };
          throw error;
        }
      };
    },
    begin(item: Item) {
      about = aboutOf(item);
      begun = lines.length;
    },
    /** Whom this entry took, each address once: with a token the same one is asked again. */
    asked(): AskedAddress[] {
      const asked = lines.slice(begun).flatMap((l) => (l.what === "ask" ? [l] : []));
      return [...new Map(asked.map((l) => [l.address, l.answer]))].map(([address, answer]) => ({
        address,
        answer,
      }));
    },
    end(result: { readonly newer: string | null } | { readonly failed: string }) {
      done += 1;
      lines.push({ what: "result", at: iso(), about, ...result });
    },
    finish() {
      to = iso();
    },
    read: (): LookupRun => ({ by, from, ...(to ? { to } : {}), total, done, lines: [...lines] }),
  };
}
export type Protocol = ReturnType<typeof protocolOf>;
