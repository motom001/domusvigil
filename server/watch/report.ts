/**
 * What DomusVigil tells other systems about the home: one report for MQTT and for the reading interface. Its
 * fields are German, as the topics are; docs/manual/mqtt.md names each. It knows nothing of Home Assistant. Pure.
 */
import { createHash } from "node:crypto";
import {
  type Ending,
  type Failure,
  type Light,
  type Part,
  type Service,
  type ValueRow,
  asksPerson,
  isNewer,
  waits,
} from "../../shared/watch.ts";
import { workHref } from "../../shared/work.ts";
import { type Known, assess } from "./assess.ts";
import { type Cases, settledOf } from "./cases.ts";
import { isGerman } from "./help.ts";
import { fromSlug, keyOf } from "./home.ts";
import { type Idents, identify, plainId } from "./idents.ts";

/**
 * How a service is, the most pressing first: an update runs, broken, noticeable, something else is to blame,
 * cannot be checked, off and allowed to be, in order. `veraltet` takes the place of all when the last check is
 * too old.
 */
const STATES = [
  "aktualisierung",
  "stoerung",
  "warnung",
  "folgestoerung",
  "unbekannt",
  "aus",
  "ok",
] as const;
export type State = (typeof STATES)[number] | "veraltet";

export interface ServiceLine {
  readonly kennung: string;
  readonly name: string;
  readonly gruppe: string;
  readonly zustand: State;
  /** The state before the check became too old. */
  readonly davor?: State;
  readonly seit: string | null;
  /** The last time its system gave an answer about it. */
  readonly geprueft: string | null;
  readonly grund?: string;
  /** What is to blame, with `folgestoerung`. */
  readonly ursache?: string;
  /** Something here waits for a person. */
  readonly auffaellig: boolean;
  /** Somebody marked what is wrong as known. */
  readonly bekannt: boolean;
  /** Somebody muted what is wrong. */
  readonly stumm: boolean;
  /** Something was seen that does not count yet. */
  readonly in_pruefung: boolean;
  readonly auffaelligkeiten: number;
  readonly updates: number;
}
export interface FaultLine {
  /** Of this one fault, the same until it is over. */
  readonly kennung: string;
  readonly art: "stoerung" | "warnung";
  readonly dienst: string;
  readonly dienst_name: string;
  readonly eintrag: string;
  readonly grund: string;
  readonly seit: string;
  /** When it began to count, or its mute ended; never before `seit`. */
  readonly gemeldet: string;
  readonly link?: string;
  /** Only for the reading interface. */
  readonly notiz?: string;
}
export interface UpdateLine {
  readonly dienst: string;
  readonly dienst_name: string;
  readonly eintrag: string;
  readonly laeuft: string | null;
  /** "" when only known that there is one. */
  readonly neu: string;
  readonly link?: string;
}
export interface EndedLine extends Omit<FaultLine, "gemeldet"> {
  readonly ausgang: (typeof ENDINGS)[Ending];
  readonly bis: string;
  /** When DomusVigil noticed the end. */
  readonly gemeldet: string;
}
export interface Report {
  readonly pruefung: {
    readonly zuletzt: string | null;
    /** The last check is overdue, or CustosHome does not answer. */
    readonly veraltet: boolean;
    readonly grund?: string;
    readonly takt_minuten: number;
  };
  readonly dienste: readonly ServiceLine[];
  readonly auffaelligkeiten: readonly FaultLine[];
  /** So many more that somebody knows about or has muted. */
  readonly bekannt: number;
  readonly stumm: number;
  readonly updates: readonly UpdateLine[];
  /** The last one first. */
  readonly verlauf: readonly EndedLine[];
}

const ENDINGS = {
  good: "behoben",
  eased: "gebessert",
  gone: "verschwunden",
  unwatched: "nicht_ueberwacht",
  allowed: "darf_aus_sein",
  known: "bekannt",
} as const satisfies Record<Ending, string>;

const WORDS = {
  en: {
    yes: "yes",
    no: "no",
    decide: "An update needs your decision",
    overdue: "The last check is overdue",
    unreachable: "CustosHome does not answer",
    refused: "CustosHome turns the API key down",
    "no-service": "CustosHome does not offer the service tools",
    unusable: "CustosHome gives an answer DomusVigil does not understand",
  },
  de: {
    yes: "ja",
    no: "nein",
    decide: "Ein Update braucht deine Entscheidung",
    overdue: "Die letzte Prüfung ist überfällig",
    unreachable: "CustosHome antwortet nicht",
    refused: "CustosHome lehnt den API-Schlüssel ab",
    "no-service": "CustosHome bietet die service-Werkzeuge nicht an",
    unusable: "CustosHome antwortet so, dass DomusVigil es nicht versteht",
  },
} as const satisfies Record<string, Record<Failure | "yes" | "no" | "decide" | "overdue", string>>;

const MINUTE = 60_000;
/** So much later than planned a check may come. */
const LATE = 15 * MINUTE;
const TEXT_MAX = 160;

const cut = (text: string) => {
  const chars = [...text];
  return chars.length > TEXT_MAX ? `${chars.slice(0, TEXT_MAX - 1).join("")}…` : text;
};
const latest = (times: readonly (string | undefined)[]) =>
  times.reduce<string | undefined>((a, b) => (!a || (b && b > a) ? b : a), undefined);
const earliest = (times: readonly (string | undefined)[]) =>
  times.reduce<string | undefined>((a, b) => (!a || (b && b < a) ? b : a), undefined);

const OF_LIGHT: Readonly<Record<Light, (typeof STATES)[number]>> = {
  bad: "stoerung",
  warn: "warnung",
  muted: "unbekannt",
  good: "ok",
};
const stateOf = (part: Part) =>
  part.off ? "aus" : part.cause ? "folgestoerung" : OF_LIGHT[part.behind ?? part.light];

const oddOf = (part: Part) => part.values?.filter((row) => row.odd && !row.accepted) ?? [];

export interface ReportInput {
  readonly known: Known;
  readonly cases: Cases;
  readonly idents: Idents;
  /** Where people open DomusVigil; without it there are no links. */
  readonly address?: string;
}

export function reportOf({ known, cases, idents: before, address }: ReportInput): {
  readonly report: Report;
  readonly idents: Idents;
} {
  const { memory, settings, language, now, failure, ...rest } = known;
  const words = WORDS[isGerman(language) ? "de" : "en"];
  // With a failure the page shows nothing as certain; here the last known state stays, marked as old.
  const { services } = assess({ memory, settings, language, now, ...rest });
  const keysOf = ({ parts }: Service) =>
    parts.filter((p) => p.what === "item").map((p) => fromSlug(p.id));
  const { idents, of } = identify(
    before,
    services.map((service) => ({ page: service.id, keys: keysOf(service) })),
  );
  const overdue =
    !memory.at || Date.parse(now) - Date.parse(memory.at) > settings.minutes * MINUTE + LATE;
  const stale = failure ? words[failure.why] : overdue ? words.overdue : null;

  const linkTo = (service: string, part: string) =>
    address ? { link: address + workHref(service, part) } : {};
  const valueText = ({ name, value, unit }: ValueRow) =>
    `${name}: ${
      typeof value === "boolean" ? (value ? words.yes : words.no) : String(value)
    }${unit ? ` ${unit}` : ""}`;
  const reasonOf = (part: Part) => {
    const said = part.byValue
      ? oddOf(part).map(valueText)
      : part.troubles.map((t) => t.help?.name ?? t.detail ?? t.reason);
    return cut(said.join(", "));
  };
  const faultId = (service: string, key: string, since: string) =>
    `${service}-${createHash("sha256").update(`${key}|${since}`).digest("hex").slice(0, 8)}`;

  /** The case behind what is wrong; of several values the one that came first. */
  function caseOf(part: Part) {
    const keys = part.byValue ? oddOf(part).map((row) => fromSlug(row.id)) : [fromSlug(part.id)];
    const found = keys.flatMap((key) => {
      const one = cases.open[key];
      const quiet = part.byValue ? memory.marks?.[key]?.quietUntil : memory.items[key]?.quietUntil;
      return one
        ? [{ key, since: one.since, noticed: latest([one.noticed ?? one.since, quiet]) }]
        : [];
    });
    const [first] = [...found].sort((a, b) => (a.since < b.since ? -1 : 1));
    return first && { ...first, noticed: latest(found.map((one) => one.noticed)) ?? first.since };
  }

  const faults: FaultLine[] = [];
  const updates: UpdateLine[] = [];
  const count = { bekannt: 0, stumm: 0 };
  const dienste = services.map((service): ServiceLine => {
    const kennung = of.get(service.id) ?? plainId(service.id);
    const common = { dienst: kennung, dienst_name: cut(service.name) };
    const items = service.parts.filter((p) => p.what === "item");
    const open = service.parts.filter(waits);
    for (const part of open) {
      const art = part.light === "bad" ? "stoerung" : "warnung";
      const run = part.updates?.find(asksPerson);
      const since = run?.to ?? run?.from ?? part.since ?? memory.at ?? now;
      const one = caseOf(part) ?? { key: fromSlug(part.id), since, noticed: since };
      faults.push({
        kennung: faultId(kennung, one.key, one.since),
        art,
        ...common,
        eintrag: cut(part.name || run?.name || service.name),
        grund: run ? words.decide : reasonOf(part),
        seit: one.since,
        gemeldet: one.noticed,
        ...linkTo(service.id, part.id),
        ...(part.note ? { notiz: part.note } : {}),
      });
    }
    const newer = service.parts.flatMap((p) => p.versions?.filter(isNewer) ?? []);
    for (const row of newer)
      updates.push({
        ...common,
        eintrag: cut(row.name),
        laeuft: row.running,
        neu: row.newer ?? "",
        ...(row.link ? { link: row.link } : {}),
      });
    for (const part of items) {
      if (part.known) count.bekannt += 1;
      else if (part.quietUntil && part.behind !== "good") count.stumm += 1;
      // A muted value is not one somebody knows about.
      for (const row of part.values ?? [])
        if (row.accepted) count[row.quietUntil ? "stumm" : "bekannt"] += 1;
    }

    // What somebody knows about or muted only tells the state when nothing else does.
    const isSettled = (p: Part) =>
      p.known !== undefined || (p.quietUntil !== undefined && p.behind !== "good");
    const loud = items.filter((p) => !isSettled(p));
    const worstOf = (parts: readonly Part[]) =>
      STATES.find((state) => parts.some((p) => stateOf(p) === state)) ?? "ok";
    // Off is the service only when nothing of it runs.
    const isOff = items.length > 0 && items.every((p) => p.off);
    const on = isOff ? loud : loud.filter((p) => !p.off);
    const isLoud = on.some((p) => stateOf(p) !== "ok") || items.length === loud.length;
    const chosen = isLoud ? on : items.filter(isSettled);
    const plain = worstOf(chosen);
    const those = chosen.filter((p) => stateOf(p) === plain);
    const begins = those.map((p) => caseOf(p)?.since ?? p.since);
    const running = service.parts.flatMap((p) => p.updates ?? []).find((run) => !run.to);
    const state = running ? "aktualisierung" : plain;
    const because = plain === "ok" || plain === "aus" ? undefined : those.find((p) => reasonOf(p));
    const cause = those.find((p) => p.cause)?.cause?.name;
    return {
      kennung,
      name: cut(service.name),
      gruppe: service.group,
      zustand: stale ? "veraltet" : state,
      ...(stale ? { davor: state } : {}),
      seit:
        (stale
          ? memory.at
          : (running?.from ?? (plain === "ok" ? latest(begins) : earliest(begins)))) ?? null,
      geprueft:
        earliest(items.map((p) => memory.items[fromSlug(p.id)]?.seen ?? undefined)) ?? memory.at,
      ...(stale ? { grund: stale } : because && !running ? { grund: reasonOf(because) } : {}),
      ...(cause && !stale ? { ursache: cut(cause) } : {}),
      auffaellig: open.length > 0,
      bekannt: !isLoud && those.some((p) => p.known),
      stumm: !isLoud && those.some((p) => !p.known),
      in_pruefung: items.some((p) => p.checking),
      auffaelligkeiten: open.length,
      updates: newer.length,
    };
  });
  faults.sort(
    (a, b) =>
      Number(b.art === "stoerung") - Number(a.art === "stoerung") ||
      (a.gemeldet > b.gemeldet ? -1 : 1),
  );

  const owner = new Map(
    Object.entries(idents).flatMap(([id, { keys }]) => keys.map((k) => [k, id])),
  );
  const ended = settledOf(cases, { memory, help: known.help, language });
  const verlauf = cases.settled.flatMap((one, i): EndedLine[] => {
    const shown = ended[i];
    if (!shown) return [];
    const { part, service } = shown;
    const kennung = owner.get(keyOf(one.item)) ?? of.get(service.id) ?? plainId(service.id);
    const note = part.note ?? part.values?.[0]?.note;
    return [
      {
        kennung: faultId(kennung, one.key, one.since),
        art: one.light === "bad" ? "stoerung" : "warnung",
        dienst: kennung,
        dienst_name: cut(service.name),
        eintrag: cut(part.name),
        grund: reasonOf(part),
        seit: one.since,
        ausgang: ENDINGS[one.end],
        bis: one.to,
        gemeldet: one.ended ?? one.to,
        ...(note ? { notiz: note } : {}),
      },
    ];
  });
  return {
    idents,
    report: {
      pruefung: {
        zuletzt: memory.at,
        veraltet: stale !== null,
        ...(stale ? { grund: stale } : {}),
        takt_minuten: settings.minutes,
      },
      dienste,
      auffaelligkeiten: faults,
      ...count,
      updates,
      verlauf,
    },
  };
}

export interface Message {
  readonly topic: string;
  readonly payload: string;
  readonly retain: boolean;
  readonly qos: 0 | 1;
}

export const ROOT = "domusvigil";
/** Entries of a list in one message; Home Assistant keeps no attributes above 16 KB. */
const LIST_MAX = 20;

/** The neutral values. The broker confirms each (`qos` 1). None is retained: without DomusVigil they run dry, and that is the sign. */
export function messagesOf(report: Report): Message[] {
  const say = (topic: string, payload: unknown): Message => ({
    topic: `${ROOT}/${topic}`,
    payload: typeof payload === "string" ? payload : JSON.stringify(payload),
    retain: false,
    qos: 1,
  });
  /** Everybody at the broker may read along, so what people write for themselves stays here. */
  const listOf = (lines: readonly object[], more: object = {}) => ({
    ...more,
    liste: lines.slice(0, LIST_MAX).map((line) => ({ ...line, notiz: undefined })),
    weitere: Math.max(0, lines.length - LIST_MAX),
  });
  const { pruefung, auffaelligkeiten, bekannt, stumm, updates, verlauf, dienste } = report;
  return [
    say("status", "online"),
    say("pruefung", pruefung),
    say("auffaelligkeiten", String(auffaelligkeiten.length)),
    say("auffaelligkeiten/liste", listOf(auffaelligkeiten, { bekannt, stumm })),
    say("updates", String(updates.length)),
    say("updates/liste", listOf(updates)),
    say("verlauf", listOf(verlauf)),
    ...dienste.map((one) => say(`dienste/${one.kennung}`, one)),
  ];
}

/** What is new in the messages, without the times that move with every check. */
export const gistOf = (report: Report) =>
  JSON.stringify(report, (name, value: unknown) =>
    name === "zuletzt" || name === "geprueft" || name === "notiz" ? undefined : value,
  );
