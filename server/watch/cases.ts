/**
 * Every fault as a case of its own: open while it lasts, settled with its end, so it can still be read when
 * the entry is fine again or not even there any more. Pure, like the memory it follows.
 */
import type { Ending, Light, Settled } from "../../shared/watch.ts";
import { type Survey, survey } from "./assess.ts";
import { type Place, itemName, shownAt } from "./catalogue.ts";
import { isGerman, troubleOf } from "./help.ts";
import {
  type Help,
  type Item,
  type Reason,
  type Sensor,
  keyOf,
  sourceKey,
  toSlug,
} from "./home.ts";
import type { Memory } from "./memory.ts";
import type { Settings } from "./settings.ts";

interface Case {
  readonly light: Extract<Light, "bad" | "warn">;
  readonly since: string;
  /** When it began to count with this light; missing in what an older version kept. */
  readonly noticed?: string;
  readonly atFirst?: true;
  readonly oneOfSeveral?: true;
  readonly place: Place;
  /** The entry it is about, or the one the value belongs to. */
  readonly item: Item;
  readonly reasons: readonly Reason[];
  readonly value?: {
    readonly sensor: Sensor;
    readonly min?: number;
    readonly max?: number;
    readonly is?: boolean;
  };
  readonly note?: string;
}
interface Closed extends Case {
  readonly key: string;
  readonly to: string;
  /** When the end was noticed; `to` may lie before it. */
  readonly ended?: string;
  readonly end: Ending;
}
export interface Cases {
  readonly open: Readonly<Record<string, Case>>;
  /** The last one first. */
  readonly settled: readonly Closed[];
}

export const NO_CASES: Cases = { open: {}, settled: [] };

const SETTLED_MAX = 100;
const HOUR = 3_600_000;
/** A value that goes back and forth around its limit is one case, not twenty. */
const SAME_VALUE = HOUR;

function openNow({
  entries,
  isOff,
  causeOf,
  isKnownFault,
  isOneOfSeveral,
}: Survey): Record<string, Case> {
  const open: Record<string, Case> = {};
  for (const entry of entries) {
    const { key, kept, place } = entry;
    const { status, since, reasons, item, note } = kept;
    if (status !== "down" && status !== "degraded") continue;
    if (isOff(entry) || causeOf(entry) || isKnownFault(entry)) continue;
    open[key] = {
      light: status === "down" ? "bad" : "warn",
      since,
      ...(kept.atFirst ? { atFirst: true } : {}),
      ...(isOneOfSeveral(item) ? { oneOfSeveral: true } : {}),
      place,
      item,
      reasons,
      ...(note ? { note } : {}),
    };
  }
  return open;
}

const goesOn = ({ since, atFirst }: Case, { atFirst: _now, ...current }: Case): Case => ({
  ...current,
  since,
  ...(atFirst ? { atFirst } : {}),
});

/** Why a case that is not seen any more is over; null while nobody can tell. */
function endOf(key: string, one: Case, memory: Memory, seen: Survey): Ending | null {
  const itemKey = one.value ? keyOf(one.item) : key;
  const kept = memory.items[itemKey];
  if (!kept) return "gone";
  const entry = seen.entries.find((e) => e.key === itemKey);
  if (!entry) return kept.gone && kept.status === "unknown" ? "gone" : "unwatched";
  if (one.value) {
    if (kept.gone) return "gone";
    if (kept.status !== "ok" && !seen.isKnownFault(entry)) return null;
    const sensor = memory.sensors.find((s) => keyOf(s) === key);
    if (!sensor) return "gone";
    const value = seen.values.find((v) => v.key === key);
    if (!value) return "unwatched";
    if (value.known) return "known";
    return sensor.value === null || value.said ? null : "good";
  }
  if (seen.isOff(entry)) return "allowed";
  if (kept.status === "ok") return "good";
  if (seen.isKnownFault(entry)) return "known";
  return kept.gone && kept.status === "unknown" ? "gone" : null;
}

/** The cases after the memory or the choice in the Workbench has changed. */
export function follow(before: Cases, memory: Memory, settings: Settings, now: string): Cases {
  const seen = survey(memory, settings);
  const open = openNow(seen);
  let settled = before.settled;
  for (const { key, sensor, min, max, is, odd, entry, known } of seen.values) {
    const item = memory.items[`${sourceKey(sensor.source)}|${sensor.item}`]?.item;
    if (!odd || known || !item) continue;
    const again = settled.find(
      (c) => c.key === key && Date.parse(now) - Date.parse(c.to) < SAME_VALUE,
    );
    if (again) settled = settled.filter((c) => c !== again);
    open[key] = {
      light: "warn",
      since: before.open[key]?.since ?? again?.since ?? now,
      ...(seen.isOneOfSeveral(item) ? { oneOfSeveral: true } : {}),
      place: entry.place,
      item,
      reasons: [],
      value: {
        sensor,
        ...(min === undefined ? {} : { min }),
        ...(max === undefined ? {} : { max }),
        ...(typeof is === "boolean" ? { is } : {}),
      },
    };
  }

  // Taken back, a fault is open again, not a second one.
  settled = settled.filter(({ key, end, to }) => {
    const again = open[key];
    return end !== "known" || !again || to < again.since;
  });

  const closed: Closed[] = [];
  for (const [key, one] of Object.entries(before.open)) {
    const current = open[key];
    if (current) {
      // Worse is still the same case; from broken to noticeable the fault itself is over.
      if (one.light === "bad" && current.light === "warn")
        closed.push({ ...one, key, to: current.since, end: "eased" });
      else if (one.light === "warn" && current.light === "bad") open[key] = goesOn(one, current);
      // In between nobody could look: the fault goes on.
      else if (one.since < current.since) open[key] = goesOn(one, current);
      continue;
    }
    const end = endOf(key, one, memory, seen);
    if (!end) {
      open[key] = one;
      continue;
    }
    const kept = memory.items[key];
    const to = end === "good" && !one.value && kept ? kept.since : now;
    const note = kept?.note ?? one.note;
    closed.push({ ...one, key, to, end, ...(note ? { note } : {}) });
  }
  const noticed = Object.entries(open).map(([key, one]): [string, Case] => {
    const was = before.open[key];
    const same = was?.light === one.light ? (was.noticed ?? was.since) : now;
    return [key, { ...one, noticed: same }];
  });
  return {
    open: Object.fromEntries(noticed),
    settled: [...closed.map((one) => ({ ...one, ended: now })), ...settled].slice(0, SETTLED_MAX),
  };
}

/** For the page. */
export function settledOf(
  { settled }: Cases,
  known: {
    readonly memory: Memory;
    readonly help: readonly Help[];
    readonly language: string;
  },
): Settled[] {
  const { memory, help, language } = known;
  return settled.map(
    ({ key, to, end, since, light, place, item: owner, reasons, value, ...one }) => {
      // A value is found again with the entry it stands at.
      const at = value && `${sourceKey(owner.source)}|${shownAt(value.sensor)}`;
      const item = (at ? memory.items[at]?.item : undefined) ?? owner;
      const said = memory.marks?.[key]?.note;
      const note = value ? undefined : (memory.items[key]?.note ?? one.note);
      return {
        id: toSlug(`${key}|${since}`),
        service: { id: place.id, name: place.name },
        to,
        end,
        part: {
          id: toSlug(value ? keyOf(item) : key),
          name: itemName(item, language) || place.name,
          what: "item",
          kind: item.kind,
          light,
          since,
          troubles: reasons.map((r) => troubleOf(r, item.source.package, help, language)),
          source: item.source.name,
          ...(one.atFirst ? { atFirst: true } : {}),
          ...(one.oneOfSeveral ? { oneOfSeveral: true } : {}),
          ...(note ? { note } : {}),
          ...(!value && item.image?.name
            ? { image: item.image.name + (item.image.tag ? `:${item.image.tag}` : "") }
            : {}),
          ...(value
            ? {
                byValue: true,
                values: [
                  {
                    id: toSlug(key),
                    name: isGerman(language) ? value.sensor.name_de : value.sensor.name,
                    value: value.sensor.value,
                    unit: value.sensor.unit,
                    ...(value.min === undefined ? {} : { min: value.min }),
                    ...(value.max === undefined ? {} : { max: value.max }),
                    ...(value.is === undefined ? {} : { is: value.is }),
                    odd: true,
                    ...(said ? { note: said } : {}),
                  },
                ],
              }
            : {}),
        },
      };
    },
  );
}
