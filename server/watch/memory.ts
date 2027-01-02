/**
 * What DomusVigil remembers of every entry between two checks: since when it is as it is, who knows, and
 * what was before. A pure function of the memory and the next answer, so it is easy to test.
 */
import {
  type Answer,
  type Item,
  type Reason,
  type Sensor,
  type Source,
  type Status,
  keyOf,
  sourceKey,
} from "./home.ts";
import { acceptance, stillKnown } from "./accepted.ts";

/** A state counts as real when it was seen this often in a row; the end of it counts at once. */
export const TIMES = 3;
const EARLIER_MAX = 20;

export interface Past {
  readonly status: Status;
  readonly from: string;
  readonly to: string;
}

/** What a person accepted at an entry; it holds until the state changes. */
export interface Accepted {
  readonly by: string;
  readonly at: string;
  /** The fault it is about; missing in what an older version kept. */
  readonly status?: Status;
  readonly reasons?: readonly Reason[];
  /** The values of the entry at that time: what they say is known with it. */
  readonly values?: Readonly<Record<string, number | string | boolean>>;
}

export interface Kept {
  /** As last reported. */
  readonly item: Item;
  /** What counts, with its beginning. */
  readonly status: Status;
  readonly reasons: readonly Reason[];
  readonly since: string;
  /** The last time its system gave an answer about it; missing in what an older version kept. */
  readonly seen?: string;
  /** It was so when first looked at, so it may have begun long before `since`. */
  readonly atFirst?: true;
  /** Another state, not seen often enough yet. */
  readonly pending?: { readonly times: number; readonly since: string };
  readonly earlier: readonly Past[];
  /** CustosHome does not name it any more. */
  readonly gone?: true;
  readonly known?: Accepted;
  readonly quietUntil?: string;
  readonly note?: string;
}

/** What a person said about one value, by the id of the value, so a new name does not lose it. */
export interface Mark {
  readonly known?: {
    readonly by: string;
    readonly at: string;
    readonly value: number | string | boolean;
  };
  readonly quietUntil?: string;
  readonly note?: string;
}

/** A newer version a person does not want; the next one is shown again. */
export interface Skip {
  readonly by: string;
  readonly at: string;
  /** "" when its number is not known. */
  readonly version: string;
  /** The image behind a tag that moves. */
  readonly digest?: string;
}

export interface Memory {
  readonly at: string | null;
  readonly items: Readonly<Record<string, Kept>>;
  readonly sensors: readonly Sensor[];
  readonly marks?: Readonly<Record<string, Mark>>;
  readonly skipped?: Readonly<Record<string, Skip>>;
  /** How the registry writes the name of an image; "" when it does not say. */
  readonly names?: Readonly<Record<string, string>>;
}

export const EMPTY: Memory = { at: null, items: {}, sensors: [] };

/** Reasons of DomusVigil's own, for what CustosHome cannot say. Their help is in `help.ts`. */
export const OWN = {
  /** The source answers, but does not name the entry any more. */
  missing: "domusvigil_missing",
  /** CustosHome got no answer from the source. */
  notAnswered: "domusvigil_not_answered",
  /** The system says itself that it cannot see its parts now. */
  noView: "domusvigil_no_view",
  /** CustosHome does not name the connection any more. */
  noSource: "domusvigil_no_source",
} as const;

/** The system could not be read, so it names none of its parts. */
const BLIND = new Set(["not_reachable", "access_denied", "certificate_changed", "answer_unusable"]);

/** Stands for a source that has never answered. */
const STAND_IN = ":source";

function follow(before: Kept | undefined, item: Item, now: string, gone = false): Kept {
  const { status, reasons } = item;
  if (!before)
    return {
      item,
      status,
      reasons,
      since: now,
      earlier: [],
      ...(status === "ok" ? {} : { atFirst: true }),
      ...(gone ? { gone: true } : {}),
    };
  const { pending, gone: _gone, atFirst, ...rest } = before;
  const kept = { ...rest, item, ...(gone ? { gone: true as const } : {}) };
  const still = atFirst ? { atFirst } : {};
  if (status === before.status) return { ...kept, reasons, ...still };

  const seen = { times: (pending?.times ?? 0) + 1, since: pending?.since ?? now };
  if (status !== "ok" && seen.times < TIMES) return { ...kept, pending: seen, ...still };
  const since = status === "ok" ? now : seen.since;
  const past: Past = { status: before.status, from: before.since, to: since };
  return {
    ...kept,
    status,
    reasons,
    since,
    earlier:
      before.status === "ok" ? before.earlier : [past, ...before.earlier].slice(0, EARLIER_MAX),
  };
}

/** A mark of an older version is about the fault of that time, so it has to be noted before the next one. */
const completed = ({ items, sensors }: Memory): Memory["items"] =>
  Object.fromEntries(
    Object.entries(items).map(([key, kept]) => [
      key,
      kept.known && !kept.known.reasons
        ? { ...kept, known: acceptance(kept, sensors, kept.known) }
        : kept,
    ]),
  );

/** The memory after an answer of CustosHome. */
export function remember(given: Memory, answer: Answer, now: string): Memory {
  const memory = { ...given, items: completed(given) };
  const items: Record<string, Kept> = {};
  const blind = new Set<string>();
  for (const item of answer.items) {
    const key = keyOf(item);
    items[key] = follow(memory.items[key], item, now);
    if (item.reasons.some((r) => BLIND.has(r.id))) blind.add(sourceKey(item.source));
  }

  const answered = new Set(answer.sources.map(sourceKey));
  const failed = new Map(answer.failed.map((f) => [sourceKey(f), f.reason]));
  const seen = new Set(Object.values(items).map((k) => sourceKey(k.item.source)));
  for (const [key, before] of Object.entries(memory.items)) {
    if (items[key]) continue;
    const from = sourceKey(before.item.source);
    const standIn = before.item.id.endsWith(STAND_IN);
    // The stand-in goes as soon as the source speaks for itself.
    if (standIn && !failed.has(from)) continue;
    const because = (status: Status, id: string, detail?: string): Item => ({
      ...before.item,
      status,
      reasons: [{ id, ...(detail ? { detail } : {}) }],
    });
    seen.add(from);
    if (failed.has(from))
      items[key] = follow(before, because("unknown", OWN.notAnswered, failed.get(from)), now);
    else if (blind.has(from)) items[key] = follow(before, because("unknown", OWN.noView), now);
    else if (answered.has(from))
      items[key] = follow(before, because("down", OWN.missing), now, true);
    else items[key] = follow(before, because("unknown", OWN.noSource), now, true);
  }
  for (const { reason, ...source } of answer.failed)
    if (!seen.has(sourceKey(source))) {
      const item = standIn(source, reason);
      items[keyOf(item)] = follow(undefined, item, now);
    }
  for (const [key, kept] of Object.entries(items))
    items[key] = stillKnown(kept.item.status === "unknown" ? kept : { ...kept, seen: now });
  const { marks, skipped, names } = memory;
  return {
    at: now,
    items,
    sensors: answer.sensors,
    ...(marks ? { marks } : {}),
    ...(skipped ? { skipped } : {}),
    ...(names ? { names } : {}),
  };
}

const standIn = (source: Source, detail: string): Item => ({
  id: `${source.package}${STAND_IN}`,
  name: source.name,
  kind: "other",
  status: "unknown",
  reasons: [{ id: OWN.notAnswered, ...(detail ? { detail } : {}) }],
  version: null,
  source,
});

/**
 * Entries of connections that CustosHome no longer names, because they were removed or may not be read any
 * more. They are kept with their notes in case the connection comes back, but not shown. When nothing else is
 * left they do show: an empty page would look as if all was well.
 */
export function withoutLost({ items }: Memory): [string, Kept][] {
  const all = Object.entries(items);
  const there = all.filter(
    ([, { gone, pending, reasons }]) =>
      !(gone && !pending && reasons.some((r) => r.id === OWN.noSource)),
  );
  return there.length ? there : all;
}

/** Something was seen that does not count yet: look again soon. */
export const inDoubt = (memory: Memory) => Object.values(memory.items).some((k) => k.pending);
