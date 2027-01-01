/** The parts of a service in words: their names, their state, and the next steps. */
import {
  SAVE_BAR_TEXTS_DE,
  SAVE_BAR_TEXTS_EN,
  SWITCH_TEXTS_DE,
  SWITCH_TEXTS_EN,
  Tag,
} from "@basis-app/ui";
import type { Texts } from "@basis-app/workbench";
import { areas } from "../shared/areas.ts";
import {
  type Part,
  STEP_LINK,
  type Settled,
  type Service,
  type VersionRow,
  hasNewer,
  isNewer,
  plainStep,
  systemOf,
} from "../shared/watch.ts";

export const barTexts = ({ language }: Texts) =>
  language.startsWith("de") ? SAVE_BAR_TEXTS_DE : SAVE_BAR_TEXTS_EN;
export const switchTexts = ({ language }: Texts) =>
  language.startsWith("de") ? SWITCH_TEXTS_DE : SWITCH_TEXTS_EN;

export interface Found {
  readonly service: Service;
  readonly part: Part;
}

/** The name of a part: versions are named by the page, a container by what it is. */
export function partName({ service, part }: Found, { t }: Texts): string {
  if (part.what !== "item") return t(`part.${part.what}`);
  if (part.kind === "container") {
    const alone = service.parts.filter((p) => p.kind === "container").length === 1;
    return alone ? t("kind.container") : `${t("kind.container")} ${part.name}`;
  }
  return part.name === service.name ? t(`kind.${part.kind ?? "other"}`) : part.name;
}

export const sinceText = (part: Part, { t }: Texts, when: string) =>
  t(part.atFirst ? "part.at-first" : "part.since", { when });

export function versionText({ running, newer, why, skipped }: VersionRow, t: Texts["t"]): string {
  const now = running ?? t("value.unknown");
  if (why) return `${now} (${t(`version.why-${why}`)})`;
  const state =
    newer === null
      ? t("version.up-to-date")
      : skipped
        ? newer
          ? t("version.skipped-named", { version: newer })
          : t("version.skipped")
        : newer
          ? t("version.new", { version: newer })
          : t("version.new-unnamed");
  return `${now}, ${state}`;
}

/**
 * What an update makes of the page: it runs, it asks the person, or it is over. One that is over steps back
 * behind what is newer.
 */
function updateOf({ updates = [], versions = [] }: Part) {
  const now = updates.find((run) => !run.to);
  if (now) return now.steps.at(-1)?.state === "asked" ? "asked" : "runs";
  if (updates.some((run) => run.end === "open")) return "open";
  if (updates.some((run) => run.byHand)) return "hand";
  return updates[0]?.end && !versions.length ? updates[0].end : null;
}

/** One line on how it is. */
export function partState({ part }: Found, { t }: Texts): string {
  const update = updateOf(part);
  if (update) return t(`update.part-${update}`);
  if (part.versions) {
    const newer = part.versions.filter(isNewer);
    if (newer.length)
      return [
        ...new Set(
          newer.map((v) =>
            v.newer ? t("version.new", { version: v.newer }) : t("version.new-unnamed"),
          ),
        ),
      ].join(", ");
    const named = part.versions.find((v) => v.newer);
    return named?.newer
      ? t("version.skipped-named", { version: named.newer })
      : t("version.skipped");
  }
  if (part.byValue)
    return (part.values ?? [])
      .filter((v) => v.odd && !v.accepted)
      .map((v) => `${v.name} ${valueText(v.value, v.unit, { t })}`)
      .join(", ");
  if (part.off) return t("part.off");
  if (part.light === "good") return t(part.kind === "container" ? "part.runs" : "light.good");
  const [trouble] = part.troubles;
  return trouble?.help?.name ?? trouble?.detail ?? t(`light.${part.light}`);
}

export function valueText(
  value: number | string | boolean | null,
  unit: string | null,
  { t, language }: Pick<Texts, "t"> & { readonly language?: string },
): string {
  if (value === null) return t("value.unknown");
  if (typeof value === "boolean") return t(value ? "value.yes" : "value.no");
  if (typeof value === "string")
    // A moment, such as the last backup, as people read it.
    return /^\d{4}-\d\d-\d\dT[\d:.]+Z$/u.test(value) && !Number.isNaN(Date.parse(value))
      ? new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(
          new Date(value),
        )
      : value;
  if (unit === "s") {
    const hours = value / 3600;
    const [amount, of] =
      hours >= 48 ? [hours / 24, "day"] : hours >= 1 ? [hours, "hour"] : [value / 60, "minute"];
    return new Intl.NumberFormat(language, {
      style: "unit",
      unit: of,
      unitDisplay: "long",
      maximumFractionDigits: 0,
    }).format(amount);
  }
  return value.toLocaleString(language) + (unit ? ` ${unit}` : "");
}

/** Seconds are for machines: a limit for a duration is set and shown in hours. */
export const HOUR = 3600;
const inHours = (limit: number) => Number((limit / HOUR).toFixed(6));
export const limitIn = (limit: number, unit: string | null) =>
  unit === "s" ? inHours(limit) : limit;

export const hoursText = (language: string, hours?: number) => {
  const style = { style: "unit", unit: "hour", unitDisplay: "long" } as const;
  const format = new Intl.NumberFormat(language, style);
  return hours === undefined
    ? (format.formatToParts(2).find((part) => part.type === "unit")?.value ?? "h")
    : format.format(hours);
};

/** A limit as somebody set it, never rounded to a day as the value beside it. */
export const limitText = (limit: number, unit: string | null, language: string): string =>
  unit === "s"
    ? hoursText(language, inHours(limit))
    : limit.toLocaleString(language) + (unit ? ` ${unit}` : "");

/** The name of a value, and with an address an arrow that leads to what is behind it. */
export const ValueName = ({
  name,
  link,
  t,
}: {
  readonly name: string;
  readonly link: string | undefined;
  readonly t: Texts["t"];
}) =>
  link ? (
    <>
      {name}
      {"\u00a0"}
      <a
        className="app-jump"
        href={link}
        target="_blank"
        rel="noreferrer"
        title={t("value.open")}
        aria-label={`${name}: ${t("value.open")}`}
      >
        ↗
      </a>
    </>
  ) : (
    name
  );

export const KnownTag = ({ t }: { readonly t: Texts["t"] }) => <Tag small>{t("part.known")}</Tag>;

export function LightTag({ part, t }: { readonly part: Part; readonly t: Texts["t"] }) {
  const update = updateOf(part);
  if (update === "runs" || update === "asked")
    return (
      <Tag tone={update === "asked" ? "warn" : "info"} dot small>
        {t(`update.tag-${update}`)}
      </Tag>
    );
  if (hasNewer(part))
    return (
      <Tag tone="info" dot small>
        {t("part.new")}
      </Tag>
    );
  if (part.known) return <KnownTag t={t} />;
  return (
    <>
      <Tag tone={part.light} dot small>
        {t(part.quietUntil ? "part.quiet" : `light.${part.light}`)}
      </Tag>
      {part.checking && <Tag small>{t("part.checking")}</Tag>}
    </>
  );
}

/** A fault that is over, in the same form as one that lasts. */
export const foundOf = ({ service, part }: Settled, all: readonly Found[]): Found => ({
  part,
  service: all.find((x) => x.service.id === service.id)?.service ?? {
    ...service,
    group: "other",
    light: "good",
    newer: false,
    parts: [part],
  },
});

export const SettledTag = ({ t }: { readonly t: Texts["t"] }) => (
  <Tag tone="good" dot small>
    {t("status.settled-one")}
  </Tag>
);

export const partTitle = (found: Found, texts: Texts): string => {
  const { service, part } = found;
  const { t } = texts;
  const update = updateOf(part);
  if (update) return `${service.name}: ${t(`update.part-${update}`)}`;
  if (part.versions) {
    const count = part.versions.filter(isNewer).length;
    return count
      ? t("version.title-new", { count, service: service.name })
      : t("version.title-skipped", { service: service.name });
  }
  const name = partName(found, texts);
  const own =
    part.name === service.name || part.kind === "container" ? `${service.name}, ${name}` : name;
  // Two Home Assistants: only the connection tells which one is meant.
  const full = part.oneOfSeveral
    ? t("part.of-connection", {
        name: part.name === service.name ? part.name : own,
        source: part.source,
      })
    : own;
  if (part.byValue) {
    const short = part.name === service.name && !part.oneOfSeveral && part.kind !== "container";
    return t("value.odd-title", { name: short ? service.name : full });
  }
  if (part.off) return `${full}: ${t("part.off")}`;
  return part.light === "good"
    ? t("part.is-good", { name: full })
    : `${full}: ${partState(found, texts)}`;
};

/** One step; for who may change what is watched, with the way to just this entry or value. */
export function Step({
  step,
  part,
  linked,
}: {
  readonly step: string;
  readonly part: Part;
  readonly linked: boolean;
}) {
  const found = STEP_LINK.exec(step);
  if (!found || !linked) return plainStep(step);
  const value = part.byValue && part.values?.find((v) => v.odd && !v.accepted);
  const id = value ? value.id : part.id;
  return (
    <>
      {step.slice(0, found.index)}
      <a href={`${areas.href("monitoring", systemOf(id))}#${id}`}>{found[1]}</a>
      {step.slice(found.index + found[0].length)}
    </>
  );
}

export const stepsOf = ({ part }: Found, { t }: Texts): readonly string[] => {
  const update = updateOf(part);
  if (update === "asked" || update === "open" || update === "hand")
    return [t(`update.next-${update}`)];
  if (update) return [];
  const newer = part.versions?.filter(isNewer) ?? [];
  if (newer.length) {
    const inContainer = newer.filter((row) => row.also ?? row.tag);
    const how =
      inContainer.length === 0
        ? "system"
        : inContainer.length < newer.length
          ? "both"
          : "container";
    return [t("version.step-1"), t("version.step-2"), t(`version.step-3-${how}`)];
  }
  if (part.byValue) return [t("value.odd-step-1"), t("value.odd-step-2")];
  return part.troubles[0]?.help?.steps ?? [];
};
