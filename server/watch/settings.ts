/** What a person chose in the Workbench. Only what differs from the usual is kept. */
import {
  type CheckChoice,
  EVERY,
  type LookupChoice,
  MINUTES,
  type SystemChoice,
} from "../../shared/watch.ts";
import { readAddress } from "./links.ts";

export interface Settings extends CheckChoice, LookupChoice {
  /** `address` is where a browser finds the system. */
  readonly sources: Readonly<Record<string, { readonly ignore?: true; readonly address?: string }>>;
  readonly items: Readonly<
    Record<string, { readonly ignore?: true; readonly mayBeOff?: true; readonly service?: string }>
  >;
  readonly sensors: Readonly<
    Record<
      string,
      {
        readonly ignore?: true;
        readonly min?: number;
        readonly max?: number;
        readonly is?: boolean;
      }
    >
  >;
}

export const USUAL: Settings = {
  minutes: MINUTES.usual,
  lookUp: true,
  every: 24,
  at: "04:00",
  weekday: 1,
  zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  sources: {},
  items: {},
  sensors: {},
};

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);

function isZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || !zone) return false;
  try {
    return Boolean(new Intl.DateTimeFormat("en", { timeZone: zone }));
  } catch {
    return false;
  }
}

export function readChecks(input: unknown): CheckChoice | null {
  if (!isObj(input)) return null;
  const { minutes } = input;
  if (typeof minutes !== "number" || !Number.isInteger(minutes)) return null;
  return minutes < MINUTES.min || minutes > MINUTES.max ? null : { minutes };
}

export function readLookups(input: unknown): LookupChoice | null {
  if (!isObj(input)) return null;
  const { lookUp, at, weekday, zone } = input;
  if (typeof lookUp !== "boolean") return null;
  const every = EVERY.find((hours) => hours === input.every);
  if (every === undefined || !isZone(zone)) return null;
  if (typeof at !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(at)) return null;
  if (typeof weekday !== "number" || ![1, 2, 3, 4, 5, 6, 7].includes(weekday)) return null;
  return { lookUp, every, at, weekday, zone };
}

export function readChoice(input: unknown): SystemChoice | null {
  if (!isObj(input) || typeof input.watch !== "boolean") return null;
  if (!Array.isArray(input.items) || !Array.isArray(input.values)) return null;
  // A page from before the update does not send it.
  const given = input.address ?? "";
  const address = given === "" ? "" : readAddress(given);
  if (address === null) return null;
  const limit = (x: unknown): x is number | null =>
    x === null || (typeof x === "number" && Number.isFinite(x));
  const items: SystemChoice["items"][number][] = [];
  for (const x of input.items as unknown[]) {
    if (!isObj(x) || typeof x.key !== "string" || typeof x.service !== "string") return null;
    if (typeof x.watch !== "boolean" || typeof x.mayBeOff !== "boolean") return null;
    items.push({ key: x.key, watch: x.watch, mayBeOff: x.mayBeOff, service: x.service });
  }
  const values: SystemChoice["values"][number][] = [];
  for (const x of input.values as unknown[]) {
    if (!isObj(x) || typeof x.key !== "string" || typeof x.watch !== "boolean") return null;
    if (!limit(x.min) || !limit(x.max)) return null;
    if (x.min !== null && x.max !== null && x.min > x.max) return null;
    // A page from before the update does not send it.
    const is = x.is ?? null;
    if (is !== null && typeof is !== "boolean") return null;
    values.push({ key: x.key, watch: x.watch, min: x.min, max: x.max, is });
  }
  return { watch: input.watch, address, items, values };
}

/** Takes over the choice for one connection; keys of other connections are left alone. */
export function choose(settings: Settings, source: string, choice: SystemChoice): Settings {
  const own = (key: string) => key.startsWith(`${source}|`);
  const sources = { ...settings.sources };
  const items = { ...settings.items };
  const sensors = { ...settings.sensors };
  delete sources[source];
  if (!choice.watch || choice.address)
    sources[source] = {
      ...(choice.watch ? {} : { ignore: true }),
      ...(choice.address ? { address: choice.address } : {}),
    };
  for (const { key, watch, mayBeOff, service } of choice.items) {
    if (!own(key)) continue;
    delete items[key];
    if (!watch || mayBeOff || service)
      items[key] = {
        ...(watch ? {} : { ignore: true }),
        ...(mayBeOff ? { mayBeOff: true } : {}),
        ...(service ? { service } : {}),
      };
  }
  for (const { key, watch, min, max, is } of choice.values) {
    if (!own(key)) continue;
    delete sensors[key];
    if (!watch || min !== null || max !== null || is !== null)
      sensors[key] = {
        ...(watch ? {} : { ignore: true }),
        ...(min === null ? {} : { min }),
        ...(max === null ? {} : { max }),
        ...(is === null ? {} : { is }),
      };
  }
  return { ...settings, sources, items, sensors };
}
