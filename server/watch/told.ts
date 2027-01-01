/**
 * What a check or a search leaves in the log: one line for each thing that is different now, written so that
 * it can be understood without opening the entry. Pure.
 */
import type { Item } from "./home.ts";
import { type Memory, TIMES } from "./memory.ts";

export interface Line {
  readonly level: "info" | "warn";
  readonly text: string;
  readonly details: Readonly<Record<string, unknown>>;
}

export const count = (n: number, one: string, more = `${one}s`) =>
  `${String(n)} ${n === 1 ? one : more}`;

const STATUS = {
  ok: "in order",
  degraded: "degraded",
  down: "down",
  unknown: "not to be checked",
} as const;

export const nameOf = ({ name, source }: Item) =>
  name === source.name ? name : `${name} (${source.name})`;

/** What is different at the entries of the home after an answer of CustosHome. */
export function changesOf(before: Memory, after: Memory): Line[] {
  const lines: Line[] = [];
  for (const [entry, now] of Object.entries(after.items)) {
    const was = before.items[entry];
    const name = nameOf(now.item);
    const reasons = now.reasons.map((r) => (r.detail ? `${r.id}: ${r.detail}` : r.id));
    const add = (level: Line["level"], text: string, details: Line["details"] = {}) =>
      lines.push({ level, text: `${name}: ${text}`, details: { entry, ...details } });

    if (!was) {
      // The first look at a home finds everything; only what is not in order is worth a line then.
      if (now.status !== "ok") add("warn", `now ${STATUS[now.status]}`, { reasons });
      else if (before.at) add("info", "new, in order");
      continue;
    }
    if (was.status !== now.status) {
      if (now.status === "ok") add("info", "in order again", { was: was.status });
      else add("warn", `now ${STATUS[now.status]}`, { reasons, was: was.status });
    } else if (now.pending && !was.pending) {
      const { status } = now.item;
      const seen = now.item.reasons.map((r) => (r.detail ? `${r.id}: ${r.detail}` : r.id));
      add("info", `seems ${STATUS[status]}, counts when seen ${String(TIMES)} times in a row`, {
        reasons: seen,
      });
    } else if (was.pending && !now.pending) add("info", `still ${STATUS[now.status]} after all`);
    else if (was.reasons.map((r) => r.id).join() !== now.reasons.map((r) => r.id).join())
      add("info", `still ${STATUS[now.status]}, for another reason`, { reasons });

    if (now.gone && !was.gone) add("info", "CustosHome does not name it any more");
    if (was.known && !now.known) add("info", "its state changed, so it no longer counts as known");
    const [old, version] = [was.item.version, now.item.version];
    if (old && version && old !== version)
      add("info", `runs version ${version} now, before ${old}`, { from: old, to: version });
  }
  return lines;
}

/** `minutes 5 → 10, lookUp true → false`; "" when nothing is different. */
export const changedOptions = (before: object, given: object): string => {
  const old = before as Readonly<Record<string, unknown>>;
  return Object.entries(given)
    .filter(([name, value]) => old[name] !== value)
    .map(([name, value]) => `${name} ${String(old[name])} → ${String(value)}`)
    .join(", ");
};

/** The names of the entries in which two lists of choices differ. */
export function changedKeys(
  before: Readonly<Record<string, unknown>>,
  after: Readonly<Record<string, unknown>>,
): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );
}
