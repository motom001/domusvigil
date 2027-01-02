/**
 * From what is remembered to what a person sees: entries become the parts of services, each with its light,
 * its trouble and the way out. Pure, so a whole home can be tested as data.
 */
import {
  type AskedAddress,
  type CleanupRun,
  GROUPS,
  type HomeState,
  type Light,
  type Part,
  type Service,
  type System,
  type Selection,
  UPDATE_SHOWN,
  type UpdateRun,
  type ValueRow,
  type VersionRow,
  asksPerson,
  hasNewer,
} from "../../shared/watch.ts";
import { type Normal, isAccepted, isKnown } from "./accepted.ts";
import { type Place, itemName, placesOf, shownAt, appIdOf, differ } from "./catalogue.ts";
import { isCleanable } from "./cleanup.ts";
import { fineOf, isGerman, troubleOf } from "./help.ts";
import {
  type Help,
  type Item,
  type Sensor,
  type Status,
  keyOf,
  sourceKey,
  toSlug,
} from "./home.ts";
import { affectedDetail, affectedLink, itemLink, usualAddress, valueLink } from "./links.ts";
import { type Kept, type Memory, OWN, type Skip, withoutLost } from "./memory.ts";
import { type Found, isFixed, lookupKey, newerThan, newsLink, runningVersion } from "./newest.ts";
import type { Settings } from "./settings.ts";

/** The answer to one lookup, and which images ran then: after an update the question is a new one. */
export interface Looked {
  readonly at: string;
  /** What is kept of an answer; one in another form is asked for again at once. */
  readonly form?: number;
  readonly digests: readonly string[];
  /** Stays when a later lookup fails. */
  readonly found?: Found;
  /** Why the last lookup failed. */
  readonly failed?: string;
  readonly asked?: readonly AskedAddress[];
}

export const LOOKED_FORM = 4;

export interface Known {
  readonly memory: Memory;
  readonly settings: Settings;
  readonly help: readonly Help[];
  readonly looked: Readonly<Record<string, Looked>>;
  readonly updates?: readonly UpdateRun[];
  readonly cleanups?: readonly CleanupRun[];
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

const plain = (version: string | null) => version?.replace(/^v(?=\d)/u, "");

/** How it is known that there is something newer. */
function saidBy({ reported, lookup }: Item): NonNullable<VersionRow["by"]> {
  if (reported) return "system";
  if (lookup?.from === "github") return "release";
  return isFixed(lookup?.tag ?? null) ? "tag" : "image";
}

/** What counts as normal: what a person chose before what the package says. */
function limits(sensor: Sensor, settings: Settings): Normal {
  const own = settings.sensors[keyOf(sensor)];
  const min = own?.min ?? sensor.normal?.min;
  const max = own?.max ?? sensor.normal?.max;
  const is = own?.is ?? sensor.normal?.is;
  return {
    ...(min === undefined ? {} : { min }),
    ...(max === undefined ? {} : { max }),
    ...(is === undefined ? {} : { is }),
  };
}

const isOutside = ({ value }: Sensor, { min, max, is }: Normal) => {
  if (value === null) return false;
  if (typeof value === "number")
    return (min !== undefined && value < min) || (max !== undefined && value > max);
  return is !== undefined && value !== is;
};

/** Counts of things that are entries themselves: the entry is the message, not its number. */
const COUNTS = new Set(["docker", "omada"]);

interface Entry {
  readonly key: string;
  readonly kept: Kept;
  readonly place: Place;
}

/** Which services there are, and which of them a person may choose for an entry. */
export function servicesOf(memory: Memory, settings: Settings) {
  const { items, names } = memory;
  const there = withoutLost(memory);
  const usual = placesOf(
    // With the lost ones, so the address of the others stays the same.
    Object.entries(items).map(([key, { item, gone, pending }]) => ({
      item,
      // What is missing for one check is not gone yet.
      counts:
        !(gone && !pending) &&
        !settings.sources[sourceKey(item.source)]?.ignore &&
        !settings.items[key]?.ignore,
    })),
    names,
  );
  const services = new Map(there.map(([, { item }]) => [usual.of(item).id, usual.of(item)]));
  const choices = new Map(services);
  for (const [, { item }] of there)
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
  const everything = withoutLost(memory);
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

  /** Somebody accepted just this fault, and nothing else is to blame. */
  const isKnownFault = (entry: Entry) => !isOff(entry) && !causeOf(entry) && isAccepted(entry.kept);

  const watched = new Map(entries.map((e) => [e.key, e]));
  const troubled = new Set(
    everything
      .filter(([, { item }]) => item.status !== "ok")
      .map(([, { item }]) => sourceKey(item.source)),
  );
  const values = memory.sensors.flatMap((sensor) => {
    const key = keyOf(sensor);
    const from = sourceKey(sensor.source);
    const owner = watched.get(`${from}|${sensor.item}`);
    if (!owner || settings.sensors[key]?.ignore) return [];
    // The numbers stand with their entry.
    const entry = watched.get(`${from}|${shownAt(sensor)}`) ?? owner;
    const range = limits(sensor, settings);
    const accepted = isAccepted(owner.kept) ? owner.kept.known : undefined;
    // The state of the entry says it already, unless somebody accepted that; a newer version changes no light.
    const said =
      (owner.kept.item.status !== "ok" && !accepted) ||
      sensor.id.endsWith(":updates") ||
      (COUNTS.has(sensor.source.package) && troubled.has(from));
    const odd = !said && isOutside(sensor, range);
    const mark = memory.marks?.[key];
    const then = accepted?.values?.[key];
    const known =
      odd &&
      (isKnown(mark?.known, sensor, range) ||
        (then !== undefined && isKnown({ value: then }, sensor, range)));
    return [{ key, sensor, entry, said, ...range, odd, known, mark }];
  });
  return { entries, values, isOff, causeOf, isKnownFault, isOneOfSeveral, maybe };
}
export type Survey = ReturnType<typeof survey>;

export function assess(known: Known): Pick<HomeState, "at" | "services" | "failure"> {
  const {
    memory,
    settings,
    help,
    looked,
    updates = [],
    cleanups = [],
    failure,
    language,
    now,
  } = known;
  const { entries, values, isOff, causeOf, isKnownFault, isOneOfSeveral, maybe } = survey(
    memory,
    settings,
  );
  const isQuiet = ({ kept }: Entry) => kept.quietUntil !== undefined && kept.quietUntil > now;

  function partOf(entry: Entry, version: VersionRow | undefined): Part {
    const { key, kept, place } = entry;
    const { item } = kept;
    const off = isOff(entry);
    const cause = causeOf(entry);
    const link = itemLink(item, settings.sources[sourceKey(item.source)]?.address);
    const rows = valuesOf(key);
    const known = !failure && isKnownFault(entry);
    const own: Light =
      failure || cause
        ? "muted"
        : off
          ? "good"
          : isQuiet(entry) && !known
            ? "muted"
            : LIGHT[kept.status];
    // A fault of the entry itself comes first. What is said about the entry is not said about its values.
    const byValue =
      !failure &&
      (known || own === "good" || own === "muted") &&
      rows.some((row) => row.odd && !row.accepted);
    return {
      id: toSlug(key),
      what: "item",
      kind: item.kind,
      name: itemName(item, language) || place.name,
      light: byValue ? "warn" : own,
      troubles: kept.reasons.map((r) => troubleOf(r, item.source.package, help, language)),
      ...(own === "good" && kept.status === "ok" && !kept.pending
        ? {
            fine: fineOf(
              item,
              memory.sensors.filter((s) => sourceKey(s.source) === sourceKey(item.source)),
              language,
            ),
          }
        : {}),
      // Since when the value is so, only the list of faults knows.
      ...(byValue ? { byValue } : { since: kept.since }),
      ...(kept.atFirst && !byValue ? { atFirst: true } : {}),
      ...(off ? { off } : {}),
      ...(kept.pending ? { checking: true } : {}),
      ...(cause
        ? {
            cause: {
              service: cause.place.id,
              part: toSlug(cause.key),
              name: itemName(cause.kept.item, language),
            },
          }
        : {}),
      ...(known && kept.known && !byValue
        ? { known: { by: kept.known.by, at: kept.known.at } }
        : {}),
      ...(isQuiet(entry) && kept.quietUntil && !known && !byValue
        ? { quietUntil: kept.quietUntil, behind: LIGHT[kept.status] }
        : {}),
      ...(kept.gone ? { gone: true } : {}),
      source: item.source.name,
      ...(link ? { link } : {}),
      ...(isOneOfSeveral(item) ? { oneOfSeveral: true } : {}),
      ...(item.image?.name
        ? { image: item.image.name + (item.image.tag ? `:${item.image.tag}` : "") }
        : {}),
      ...(kept.note ? { note: kept.note } : {}),
      ...(rows.length ? { values: rows } : {}),
      ...(version ? { version } : {}),
      ...(kept.earlier.length
        ? {
            earlier: kept.earlier.map((p) => ({ light: LIGHT[p.status], from: p.from, to: p.to })),
          }
        : {}),
    };
  }

  const whyNobody = ({ lookup }: Item): NonNullable<VersionRow["why"]> => {
    if (!lookup) return "silent";
    if (!settings.lookUp) return "off";
    const last = looked[lookupKey(lookup)];
    return last && (last.failed !== undefined || !last.found) ? "failed" : "waiting";
  };

  /**
   * An app and the container it runs in are one program: the app knows exactly what runs, the container
   * often what is newer. Only when it is certain that they belong together and do not contradict each other.
   */
  function joined(own: readonly Entry[], rows: readonly VersionRow[]) {
    const items = own.filter(({ kept }) => !kept.gone).map(({ key, kept }) => ({ key, ...kept }));
    const [app, second] = items.filter(({ item }) => item.kind === "app");
    if (!app || second) return null;
    const [container, other] = items.filter(
      ({ item }) => item.kind === "container" && appIdOf(item) === app.item.source.package,
    );
    if (!container || other) return null;
    const [mine, its] = [app, container].map(({ key }) => rows.find((v) => v.id === toSlug(key)));
    if (!mine || !its || differ(mine.running, its.running)) return null;
    const running = mine.running ?? its.running;
    const movable = its.container ? { container: its.container } : {};
    // Another image with the version that runs already: only its tag tells the two apart.
    if (its.newer && plain(its.newer) === plain(running)) return null;
    const ids = [mine.id, its.id];
    const only = mine.newer === null ? (its.newer !== null || mine.why ? its : mine) : mine;
    if (mine.newer === null || its.newer === null)
      return { ids, row: { ...only, ...movable, name: mine.name, running } };
    // A container may know only that there is another image, and "1.0.3" is "v1.0.3".
    if (!mine.newer || (its.newer && plain(mine.newer) !== plain(its.newer))) return null;
    const { skipped, ...row } = mine;
    const both = skipped && its.skipped ? { skipped } : {};
    return {
      ids,
      row: { ...row, ...movable, running, also: { id: its.id, newer: its.newer }, ...both },
    };
  }

  /** What to say about each entry, and every version once. */
  function versionsOf(own: readonly Entry[]) {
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
          name: itemName(item, language),
          running: runningVersion(item, found),
          newer,
          from: item.reported ? "system" : found ? "internet" : "nobody",
          ...(item.reported || found ? {} : { why: whyNobody(item) }),
          ...(newer === null ? {} : { by: saidBy(item) }),
          ...(item.lookup?.from === "image" ? { tag: item.lookup.tag ?? "latest" } : {}),
          ...(newer !== null && item.kind === "container" ? { container: toSlug(key) } : {}),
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
    const pair = joined(own, rows);
    return {
      of: (id: string) => (pair?.ids.includes(id) ? pair.row : rows.find((row) => row.id === id)),
      once: pair
        ? rows.flatMap((row) =>
            row.id === pair.ids[0] ? [pair.row] : pair.ids.includes(row.id) ? [] : [row],
          )
        : rows,
    };
  }

  /** What is still to be seen of an update. */
  const since = new Date(Date.parse(now) - UPDATE_SHOWN * 3_600_000).toISOString();
  const shownUpdates = updates.filter((run) => !run.to || asksPerson(run) || run.to > since);

  /** A part of its own only for what is newer: there it is read about, skipped and updated. */
  function newerOf(id: string, own: readonly Entry[], all: readonly VersionRow[]): Part[] {
    const rows = all.filter((row) => row.newer !== null);
    const ids = new Set(own.map(({ key }) => toSlug(key)));
    const runs = shownUpdates.filter((run) => ids.has(run.id));
    if (!rows.length && !runs.length) return [];
    const concerned = own.filter(
      ({ key }) =>
        rows.some((row) => [row.id, row.also?.id].includes(toSlug(key))) ||
        runs.some((run) => run.id === toSlug(key)),
    );
    const sources = [...new Set(concerned.map(({ kept }) => kept.item.source.name))];
    return [
      {
        id: `v.${id}`,
        what: "versions",
        name: "",
        light: runs.some(asksPerson) ? "warn" : "good",
        troubles: [],
        source: sources.join(", "),
        versions: rows,
        ...(runs.length ? { updates: runs } : {}),
      },
    ];
  }

  const byName = new Intl.Collator(language, { numeric: true, sensitivity: "base" }).compare;

  function valuesOf(of: string): ValueRow[] {
    const own = values.filter((v) => v.entry.key === of);
    return own.map(({ key, sensor, min, max, is, odd, known, mark }): ValueRow => {
      const quiet = mark?.quietUntil !== undefined && mark.quietUntil > now;
      const cleanup = cleanups.find((run) => run.id === toSlug(key));
      const address = settings.sources[sourceKey(sensor.source)]?.address;
      const link = valueLink(sensor, address);
      const affected = (sensor.affected ?? [])
        .map((a) => {
          const page = affectedLink(a, sensor.source, address);
          const { id, name } = a;
          const detail = affectedDetail(a, sensor.source);
          return { id, name, ...(detail ? { detail } : {}), ...(page ? { link: page } : {}) };
        })
        // GitHub's come with the most severe or the oldest first.
        .sort((a, b) => (sensor.source.package === "github" ? 0 : byName(a.name, b.name)));
      // A value that should not fall counts what is there, and names what is missing.
      const counts = typeof sensor.value === "number" && sensor.normal?.min === undefined;
      const more = counts && affected.length ? Number(sensor.value) - affected.length : 0;
      return {
        id: toSlug(key),
        name: isGerman(language) ? sensor.name_de : sensor.name,
        value: sensor.value,
        unit: sensor.unit,
        ...(min === undefined ? {} : { min }),
        ...(max === undefined ? {} : { max }),
        ...(typeof is === "boolean" ? { is } : {}),
        odd,
        ...(link ? { link } : {}),
        ...(affected.length ? { affected } : {}),
        ...(more > 0 ? { more } : {}),
        ...(odd && (known || quiet) ? { accepted: true as const } : {}),
        ...(isCleanable(sensor) ? { cleanable: true as const } : {}),
        ...(cleanup && (!cleanup.to || cleanup.to > since) ? { cleanup } : {}),
        ...(mark?.known ? { known: mark.known } : {}),
        ...(quiet && mark?.quietUntil ? { quietUntil: mark.quietUntil } : {}),
        ...(mark?.note ? { note: mark.note } : {}),
      };
    });
  }

  const services = [...new Map(entries.map((e) => [e.place.id, e.place])).values()].map(
    (place): Service => {
      const own = entries
        .filter((e) => e.place.id === place.id)
        // The service itself first, then what it runs in.
        .sort(
          (a, b) =>
            Number(a.kept.item.kind === "container") - Number(b.kept.item.kind === "container") ||
            byName(itemName(a.kept.item, language), itemName(b.kept.item, language)),
        );
      const versions = versionsOf(own);
      const parts = [
        ...own.map((entry) => partOf(entry, versions.of(toSlug(entry.key)))),
        ...newerOf(place.id, own, versions.once),
      ];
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
        light: worst(parts.filter((p) => !p.known).map((p) => p.light)),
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
export function selectionOf(
  known: Pick<Known, "memory" | "settings" | "language" | "help" | "failure">,
): Selection {
  const { memory, settings, language, help, failure } = known;
  const { entries: watched, values, isOff, isKnownFault } = survey(memory, settings);
  const off = new Set(watched.filter(isOff).map((e) => e.key));
  const accepted = new Set(watched.filter(isKnownFault).map((e) => e.key));
  const odd = new Set(values.filter((v) => v.odd && !v.known).map((v) => v.key));
  const entries = withoutLost(memory);
  const { usual, services } = servicesOf(memory, settings);
  const byName = new Intl.Collator(language, { numeric: true, sensitivity: "base" }).compare;
  const systems = new Map<string, System>();
  const add = (source: Item["source"], more: Pick<System, "items"> | Pick<System, "values">) => {
    const key = sourceKey(source);
    const system = systems.get(key) ?? {
      id: toSlug(key),
      name: source.name,
      package: source.package,
      reports: help
        .filter((h) => h.package === source.package)
        .map((h) => (isGerman(language) ? h.de : h))
        .map(({ name, means }) => ({ name, means })),
      watch: !settings.sources[key]?.ignore,
      address: settings.sources[key]?.address ?? "",
      usualAddress: usualAddress(source),
      knownAddress: "",
      items: [],
      values: [],
    };
    systems.set(key, {
      ...system,
      // An entry from before may still lack it.
      knownAddress: system.knownAddress || (source.address ?? ""),
      items: "items" in more ? [...system.items, ...more.items] : system.items,
      values: "values" in more ? [...system.values, ...more.values] : system.values,
    });
  };
  for (const [key, { item, status, reasons }] of entries) {
    const own = settings.items[key];
    const [trouble] = reasons.map((r) => troubleOf(r, item.source.package, help, language));
    add(item.source, {
      items: [
        {
          key,
          name: itemName(item, language),
          kind: item.kind,
          watch: !own?.ignore,
          mayBeOff: own?.mayBeOff === true,
          service: own?.service ?? "",
          usual: usual.of(item).name,
          ...(item.kind === "container" && usual.alone(item).id !== usual.of(item).id
            ? { alone: usual.alone(item).id }
            : {}),
          light: failure ? "muted" : off.has(key) ? "good" : LIGHT[status],
          ...(trouble ? { trouble: trouble.help?.name ?? trouble.detail ?? trouble.reason } : {}),
          ...(off.has(key) ? { off: true as const } : {}),
          ...(accepted.has(key) ? { known: true as const } : {}),
        },
      ],
    });
  }
  for (const sensor of memory.sensors) {
    const own = settings.sensors[keyOf(sensor)];
    const link = valueLink(sensor, settings.sources[sourceKey(sensor.source)]?.address);
    const from = sourceKey(sensor.source);
    const of = `${from}|${sensor.item}`;
    const shown = `${from}|${shownAt(sensor)}`;
    add(sensor.source, {
      values: [
        {
          key: keyOf(sensor),
          name: isGerman(language) ? sensor.name_de : sensor.name,
          value: sensor.value,
          unit: sensor.unit,
          ...(link ? { link } : {}),
          watch: !own?.ignore,
          min: own?.min ?? null,
          max: own?.max ?? null,
          usualMin: sensor.normal?.min ?? null,
          usualMax: sensor.normal?.max ?? null,
          is: own?.is ?? null,
          usualIs: typeof sensor.normal?.is === "boolean" ? sensor.normal.is : null,
          odd: !failure && odd.has(keyOf(sensor)),
          at: memory.items[shown] ? shown : of,
          of,
          ...(sensor.id.endsWith(":updates") ? { updates: true as const } : {}),
        },
      ],
    });
  }
  return {
    systems: [...systems.values()]
      .map((s) => ({ ...s, items: [...s.items].sort((a, b) => byName(a.name, b.name)) }))
      .sort((a, b) => byName(a.name, b.name)),
    services: [...services.values()]
      .map(({ id, name }) => ({ id, name }))
      .sort((a, b) => byName(a.name, b.name)),
  };
}
