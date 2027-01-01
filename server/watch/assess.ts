/**
 * From what is remembered to what a person sees: entries become the parts of services, each with its light,
 * its trouble and the way out. Pure, so a whole home can be tested as data.
 */
import {
  GROUPS,
  type HomeState,
  type Light,
  type Part,
  type Service,
  type System,
  type Selection,
  type ValueRow,
  type VersionRow,
  hasNewer,
} from "../../shared/watch.ts";
import { type Place, placesOf } from "./catalogue.ts";
import { isGerman, troubleOf } from "./help.ts";
import {
  type Help,
  type Item,
  type Sensor,
  type Status,
  keyOf,
  sourceKey,
  toSlug,
} from "./home.ts";
import { type Kept, type Mark, type Memory, OWN, type Skip } from "./memory.ts";
import { type Found, isFixed, lookupKey, newerThan, newsLink, runningVersion } from "./newest.ts";
import type { Settings } from "./settings.ts";

/** The answer to one lookup, and which images ran then: after an update the question is a new one. */
export interface Looked {
  readonly at: string;
  /** What is kept of an answer; one in another form is asked for again at once. */
  readonly form?: number;
  readonly digests: readonly string[];
  readonly found?: Found;
}

export const LOOKED_FORM = 2;

export interface Known {
  readonly memory: Memory;
  readonly settings: Settings;
  readonly help: readonly Help[];
  readonly looked: Readonly<Record<string, Looked>>;
  readonly failure?: HomeState["failure"];
  readonly language: string;
  readonly now: string;
}

const LIGHT: Readonly<Record<Status, Light>> = {
  ok: "good",
  degraded: "warn",
  down: "bad",
  unknown: "muted",
};
const RANK: Readonly<Record<Light, number>> = { bad: 3, warn: 2, muted: 1, good: 0 };
const worst = (lights: readonly Light[]) =>
  lights.reduce<Light>((a, b) => (RANK[b] > RANK[a] ? b : a), "good");

export const foundFor = (item: Item, looked: Known["looked"]): Found | undefined => {
  const last = item.lookup && looked[lookupKey(item.lookup)];
  if (!last) return undefined;
  const running = item.image?.digest;
  return running && !last.digests.includes(running) ? undefined : last.found;
};

/** Is this the version somebody skipped? By its number, or by its image when it has none. */
const isSkipped = (skip: Skip, newer: string, found: Found | undefined) =>
  (newer !== "" && newer === skip.version) ||
  (skip.digest !== undefined && skip.digest === found?.digest);

/** How it is known that there is something newer. */
function saidBy({ reported, lookup }: Item): NonNullable<VersionRow["by"]> {
  if (reported) return "system";
  if (lookup?.from === "github") return "release";
  return isFixed(lookup?.tag ?? null) ? "tag" : "image";
}

/** What counts as normal: a person's own limits before those of the package. */
function limits(sensor: Sensor, settings: Settings) {
  const own = settings.sensors[keyOf(sensor)];
  const min = own?.min ?? sensor.normal?.min;
  const max = own?.max ?? sensor.normal?.max;
  return { ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }) };
}

const isOutside = (sensor: Sensor, { min, max }: { min?: number; max?: number }) => {
  const { value, normal } = sensor;
  if (value === null) return false;
  if (typeof value === "number")
    return (min !== undefined && value < min) || (max !== undefined && value > max);
  return normal?.is !== undefined && value !== normal.is;
};

/** So much further from its limit is still the number a person accepted. */
const SAME_NUMBER = 0.05;

/**
 * Is this the state somebody accepted? "Not connected" is, whenever it comes back. A number is, as long as it
 * does not get clearly worse: who knows about a disk at 91 % still hears about 98 %.
 */
function isKnown(
  known: Mark["known"],
  { value }: Sensor,
  { min, max }: { min?: number; max?: number },
): boolean {
  if (!known) return false;
  if (typeof value !== "number" || typeof known.value !== "number") return value === known.value;
  const room = Math.abs(known.value) * SAME_NUMBER;
  if (max !== undefined && value > max) return known.value > max && value <= known.value + room;
  return min !== undefined && known.value < min && value >= known.value - room;
}

/** Counts of things that are entries themselves: the entry is the message, not its number. */
const COUNTS = new Set(["docker", "omada"]);

interface Entry {
  readonly key: string;
  readonly kept: Kept;
  readonly place: Place;
}

/** Which services there are, and which of them a person may choose for an entry. */
export function servicesOf({ items }: Memory, settings: Settings) {
  const everything = Object.entries(items);
  const usual = placesOf(
    everything.map(([key, { item, gone, pending }]) => ({
      item,
      // What is missing for one check is not gone yet.
      counts:
        !(gone && !pending) &&
        !settings.sources[sourceKey(item.source)]?.ignore &&
        !settings.items[key]?.ignore,
    })),
  );
  const services = new Map(everything.map(([, { item }]) => [usual.of(item).id, usual.of(item)]));
  const choices = new Map(services);
  for (const [, { item }] of everything)
    if (item.kind === "container") {
      const alone = usual.alone(item);
      if (!choices.has(alone.id)) choices.set(alone.id, alone);
    }
  const chosen = (key: string) => choices.get(settings.items[key]?.service ?? "");
  return { usual, services, choices, chosen };
}

/** What is watched, and what is wrong with it: the same for the page and for the list of faults. */
export function survey(memory: Memory, settings: Settings) {
  const watchedSource = (key: string) => !settings.sources[key]?.ignore;
  const everything = Object.entries(memory.items);
  const { usual, chosen } = servicesOf(memory, settings);
  const entries: Entry[] = everything
    .filter(
      ([key, { item }]) => watchedSource(sourceKey(item.source)) && !settings.items[key]?.ignore,
    )
    .map(([key, kept]) => ({
      key,
      kept,
      place: chosen(key) ?? usual.of(kept.item),
    }));
  /** The connections a container may belong to, until a person has chosen. */
  const maybe = ({ key, kept }: Entry) => (kept.gone || chosen(key) ? [] : usual.maybe(kept.item));

  const connections = new Map<string, Set<string>>();
  for (const [, { item }] of everything) {
    const same = connections.get(item.source.package) ?? new Set();
    connections.set(item.source.package, same.add(sourceKey(item.source)));
  }
  /** Is its connection one of several of the same kind, such as two Home Assistants? */
  const isOneOfSeveral = ({ source }: Item) => (connections.get(source.package)?.size ?? 0) > 1;

  const isOff = ({ key, kept }: Entry) =>
    settings.items[key]?.mayBeOff === true &&
    kept.status === "down" &&
    kept.reasons.every((r) => r.id === "stopped");
  const has = ({ kept }: Entry, ...ids: string[]) => kept.reasons.some((r) => ids.includes(r.id));
  const isDown = (entry: Entry) => entry.kept.status === "down" && !isOff(entry);

  /** What is to blame for an entry, when that is known: one message instead of ten. */
  const internet = entries.find((e) => e.kept.item.id === "fritzbox:internet" && isDown(e));
  function causeOf(entry: Entry): Entry | undefined {
    const { kept, place } = entry;
    if (kept.status === "ok") return undefined;
    const from = sourceKey(kept.item.source);
    if (has(entry, OWN.noView))
      return entries.find(
        (e) =>
          e !== entry &&
          sourceKey(e.kept.item.source) === from &&
          e.kept.status !== "ok" &&
          !has(e, OWN.noView, OWN.missing),
      );
    if (kept.item.kind !== "container" && has(entry, "not_reachable", OWN.notAnswered)) {
      const container = entries.find(
        (e) => e.place.id === place.id && e.kept.item.kind === "container" && isDown(e),
      );
      if (container) return container;
    }
    if (
      internet &&
      entry !== internet &&
      (has(entry, "internet_down") ||
        (kept.item.source.package === "github" && has(entry, "not_reachable", OWN.notAnswered)))
    )
      return internet;
    return undefined;
  }

  /** The numbers stand where their entry stands. */
  const placeOfItem = new Map(entries.map((e) => [e.key, e.place]));
  const troubled = new Set(
    everything
      .filter(([, { item }]) => item.status !== "ok")
      .map(([, { item }]) => sourceKey(item.source)),
  );
  const values = memory.sensors.flatMap((sensor) => {
    const key = keyOf(sensor);
    const from = sourceKey(sensor.source);
    const place = placeOfItem.get(`${from}|${sensor.item}`);
    if (!place || settings.sensors[key]?.ignore) return [];
    const range = limits(sensor, settings);
    // The state of the entry says it already, a newer version changes no light.
    const said =
      memory.items[`${from}|${sensor.item}`]?.item.status !== "ok" ||
      sensor.id.endsWith(":updates") ||
      (COUNTS.has(sensor.source.package) && troubled.has(from));
    const odd = !said && isOutside(sensor, range);
    const mark = memory.marks?.[key];
    const known = odd && isKnown(mark?.known, sensor, range);
    return [{ key, sensor, place, said, ...range, odd, known, mark }];
  });
  return { entries, values, isOff, causeOf, isOneOfSeveral, maybe };
}
export type Survey = ReturnType<typeof survey>;

export function assess(known: Known): Pick<HomeState, "at" | "services" | "failure"> {
  const { memory, settings, help, looked, failure, language, now } = known;
  const { entries, values, isOff, causeOf, isOneOfSeveral, maybe } = survey(memory, settings);
  const isQuiet = ({ kept }: Entry) => kept.quietUntil !== undefined && kept.quietUntil > now;

  function partOf(entry: Entry): Part {
    const { key, kept, place } = entry;
    const { item } = kept;
    const off = isOff(entry);
    const cause = causeOf(entry);
    const light: Light =
      failure || cause ? "muted" : off ? "good" : isQuiet(entry) ? "muted" : LIGHT[kept.status];
    return {
      id: toSlug(key),
      what: "item",
      kind: item.kind,
      name: item.name || place.name,
      light,
      troubles: kept.reasons.map((r) => troubleOf(r, item.source.package, help, language)),
      since: kept.since,
      ...(kept.atFirst ? { atFirst: true } : {}),
      ...(off ? { off } : {}),
      ...(kept.pending ? { checking: true } : {}),
      ...(cause
        ? {
            cause: { service: cause.place.id, part: toSlug(cause.key), name: cause.kept.item.name },
          }
        : {}),
      ...(kept.known ? { known: kept.known } : {}),
      ...(isQuiet(entry) && kept.quietUntil ? { quietUntil: kept.quietUntil } : {}),
      ...(kept.gone ? { gone: true } : {}),
      source: item.source.name,
      ...(isOneOfSeveral(item) ? { oneOfSeveral: true } : {}),
      ...(item.image?.name
        ? { image: item.image.name + (item.image.tag ? `:${item.image.tag}` : "") }
        : {}),
      ...(kept.note ? { note: kept.note } : {}),
      ...(kept.earlier.length
        ? {
            earlier: kept.earlier.map((p) => ({ light: LIGHT[p.status], from: p.from, to: p.to })),
          }
        : {}),
    };
  }

  function versionsOf(id: string, own: readonly Entry[]): Part[] {
    const rows = own
      .filter(
        ({ kept }) => !kept.gone && (kept.item.version ?? kept.item.lookup ?? kept.item.reported),
      )
      .map(({ key, kept: { item } }): VersionRow => {
        const found = settings.lookUp ? foundFor(item, looked) : undefined;
        const link = newsLink(item, found);
        const newer = newerThan(item, found);
        const skip = memory.skipped?.[key];
        return {
          id: toSlug(key),
          name: item.name,
          running: runningVersion(item, found),
          newer,
          from: item.reported ? "system" : found ? "internet" : "nobody",
          ...(newer === null ? {} : { by: saidBy(item) }),
          ...(item.lookup?.from === "image" ? { tag: item.lookup.tag ?? "latest" } : {}),
          ...(link ? { link } : {}),
          ...(newer !== null && skip && isSkipped(skip, newer, item.reported ? undefined : found)
            ? { skipped: { by: skip.by, at: skip.at } }
            : {}),
        };
      })
      // The app itself knows no link, but its container with the same new version does.
      .map((row, _, all): VersionRow => {
        const same = row.newer && !row.link && all.find((x) => x.newer === row.newer && x.link);
        return same && same.link ? { ...row, link: same.link } : row;
      });
    if (!rows.length) return [];
    const sources = [...new Set(own.map(({ kept }) => kept.item.source.name))];
    return [
      {
        id: `v.${id}`,
        what: "versions",
        name: "",
        light: "good",
        troubles: [],
        source: sources.join(", "),
        versions: rows,
      },
    ];
  }

  function valuesOf(id: string): Part[] {
    const own = values.filter((v) => v.place.id === id);
    if (!own.length) return [];
    const rows = own.map(({ key, sensor, min, max, odd, known, mark }): ValueRow => {
      const quiet = mark?.quietUntil !== undefined && mark.quietUntil > now;
      return {
        id: toSlug(key),
        name: isGerman(language) ? sensor.name_de : sensor.name,
        value: sensor.value,
        unit: sensor.unit,
        ...(min === undefined ? {} : { min }),
        ...(max === undefined ? {} : { max }),
        odd,
        ...(odd && (known || quiet) ? { accepted: true as const } : {}),
        ...(mark?.known ? { known: mark.known } : {}),
        ...(quiet && mark?.quietUntil ? { quietUntil: mark.quietUntil } : {}),
        ...(mark?.note ? { note: mark.note } : {}),
      };
    });
    return [
      {
        id: `n.${id}`,
        what: "values",
        name: "",
        light: failure ? "muted" : rows.some((r) => r.odd && !r.accepted) ? "warn" : "good",
        troubles: [],
        source: [...new Set(own.map((v) => v.sensor.source.name))].join(", "),
        values: rows,
      },
    ];
  }

  const byName = new Intl.Collator(language, { numeric: true, sensitivity: "base" }).compare;
  const services = [...new Map(entries.map((e) => [e.place.id, e.place])).values()].map(
    (place): Service => {
      const own = entries
        .filter((e) => e.place.id === place.id)
        // The service itself first, then what it runs in.
        .sort(
          (a, b) =>
            Number(a.kept.item.kind === "container") - Number(b.kept.item.kind === "container") ||
            byName(a.kept.item.name, b.kept.item.name),
        );
      const parts = [...own.map(partOf), ...versionsOf(place.id, own), ...valuesOf(place.id)];
      const unclear = own.find((e) => maybe(e).length > 0);
      return {
        ...place,
        ...(unclear
          ? {
              maybe: {
                part: toSlug(unclear.key),
                services: maybe(unclear).map(({ id, name }) => ({ id, name })),
              },
            }
          : {}),
        parts,
        light: worst(parts.map((p) => p.light)),
        newer: parts.some(hasNewer),
      };
    },
  );
  return {
    at: memory.at,
    ...(failure ? { failure } : {}),
    services: services.sort(
      (a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || byName(a.name, b.name),
    ),
  };
}

/** For the Workbench: everything CustosHome names, watched or not, by connection. */
export function selectionOf(known: Pick<Known, "memory" | "settings" | "language">): Selection {
  const { memory, settings, language } = known;
  const entries = Object.entries(memory.items);
  const { usual, services } = servicesOf(memory, settings);
  const byName = new Intl.Collator(language, { numeric: true, sensitivity: "base" }).compare;
  const systems = new Map<string, System>();
  const add = (source: Item["source"], more: Pick<System, "items"> | Pick<System, "values">) => {
    const key = sourceKey(source);
    const system = systems.get(key) ?? {
      id: toSlug(key),
      name: source.name,
      watch: !settings.sources[key]?.ignore,
      items: [],
      values: [],
    };
    systems.set(key, {
      ...system,
      items: "items" in more ? [...system.items, ...more.items] : system.items,
      values: "values" in more ? [...system.values, ...more.values] : system.values,
    });
  };
  for (const [key, { item }] of entries) {
    const own = settings.items[key];
    add(item.source, {
      items: [
        {
          key,
          name: item.name,
          kind: item.kind,
          watch: !own?.ignore,
          mayBeOff: own?.mayBeOff === true,
          service: own?.service ?? "",
          usual: usual.of(item).name,
          ...(item.kind === "container" && usual.alone(item).id !== usual.of(item).id
            ? { alone: usual.alone(item).id }
            : {}),
        },
      ],
    });
  }
  for (const sensor of memory.sensors) {
    const own = settings.sensors[keyOf(sensor)];
    add(sensor.source, {
      values: [
        {
          key: keyOf(sensor),
          name: isGerman(language) ? sensor.name_de : sensor.name,
          value: sensor.value,
          unit: sensor.unit,
          watch: !own?.ignore,
          min: own?.min ?? null,
          max: own?.max ?? null,
          usualMin: sensor.normal?.min ?? null,
          usualMax: sensor.normal?.max ?? null,
        },
      ],
    });
  }
  return {
    systems: [...systems.values()]
      .map((s) => ({ ...s, items: [...s.items].sort((a, b) => byName(a.name, b.name)) }))
      .sort((a, b) => byName(a.name, b.name)),
    options: {
      minutes: settings.minutes,
      lookUp: settings.lookUp,
      every: settings.every,
      at: settings.at,
      weekday: settings.weekday,
      zone: settings.zone,
    },
    services: [...services.values()]
      .map(({ id, name }) => ({ id, name }))
      .sort((a, b) => byName(a.name, b.name)),
  };
}
