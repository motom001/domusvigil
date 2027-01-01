/**
 * What a person accepted: one fault of an entry, or the state of one value. That of an entry holds until its
 * state changes, that of a value also when all was well in between. Both are only about just that: anything
 * else, or clearly more of it, is reported as always. Pure.
 */
import { type Reason, type Sensor, type Status, keyOf, sourceKey } from "./home.ts";
import type { Accepted, Kept, Mark } from "./memory.ts";

export interface Normal {
  readonly min?: number;
  readonly max?: number;
  readonly is?: number | string | boolean;
}

/** So much further from its limit is still the number a person accepted. */
const SAME_NUMBER = 0.05;

/**
 * Is this the state somebody accepted? "Not connected" is, whenever it comes back. A number is, as long as it
 * does not get clearly worse: who knows about a disk at 91 % still hears about 98 %.
 */
export function isKnown(
  known: Pick<NonNullable<Mark["known"]>, "value"> | undefined,
  { value }: Sensor,
  { min, max }: Normal,
): boolean {
  if (!known) return false;
  if (typeof value !== "number" || typeof known.value !== "number") return value === known.value;
  const room = Math.abs(known.value) * SAME_NUMBER;
  if (max !== undefined && value > max) return known.value > max && value <= known.value + room;
  return min !== undefined && known.value < min && value >= known.value - room;
}

/** Reasons whose detail names what is concerned, one after the other: another name is another fault. */
const NAMES = new Set(["integration_failed"]);
const namesIn = (detail = "") => detail.split(",").map((name) => name.trim());
/** "1 of 10" or "3 open, 1 critical": how many are concerned. Packages count what is wrong. */
const countsIn = (detail = "") =>
  /^\d/u.test(detail) ? [...detail.replace(/ of \d+/gu, "").matchAll(/\d+/gu)].map(Number) : [];

function covers(known: Reason, now: Reason): boolean {
  if (known.id !== now.id) return false;
  if (NAMES.has(now.id)) {
    const names = namesIn(known.detail);
    return namesIn(now.detail).every((name) => names.includes(name));
  }
  const counts = countsIn(known.detail);
  // Any other detail is only for people, such as "Exited (1) 2 hours ago".
  return !counts.length || countsIn(now.detail).every((count, i) => count <= (counts[i] ?? 0));
}

const notWorse = (known: Status, now: Status) =>
  now === known || (known === "down" && now === "degraded");

/** Is the entry in the state somebody accepted? */
export function isAccepted({ known, status, reasons }: Kept): boolean {
  if (!known || status === "ok") return false;
  // Kept by an older version, which forgot the mark with every change: it is about what is now.
  if (!known.status || !known.reasons) return true;
  const { reasons: accepted } = known;
  return (
    notWorse(known.status, status) && reasons.every((now) => accepted.some((r) => covers(r, now)))
  );
}

/** The mark goes as soon as the state is another one; while nobody can look, it waits. */
export function stillKnown(kept: Kept): Kept {
  if (!kept.known || kept.status === "unknown" || isAccepted(kept)) return kept;
  const { known: _over, ...rest } = kept;
  return rest;
}

/**
 * What somebody accepts at this entry: its fault, and the values that say the same. Without these the value
 * would be reported right after the fault.
 */
export const acceptance = (
  { item, status, reasons }: Kept,
  sensors: readonly Sensor[],
  { by, at }: Pick<Accepted, "by" | "at">,
): Accepted => ({
  by,
  at,
  status,
  reasons,
  values: Object.fromEntries(
    sensors.flatMap((s) =>
      s.value !== null && s.item === item.id && sourceKey(s.source) === sourceKey(item.source)
        ? [[keyOf(s), s.value]]
        : [],
    ),
  ),
});
