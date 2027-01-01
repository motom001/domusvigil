/** From when the shown state is: the last status check and the last version check, each a card with its button. */
import { type ReactNode, useState } from "react";
import { Notice, useLive } from "@basis-app/ui";
import type { Texts } from "@basis-app/workbench";
import { areas } from "../shared/areas.ts";
import type { CheckRun, HomeState } from "../shared/watch.ts";
import { changed, send, useTimes, useWatch } from "./home.ts";

/** While something runs that was started here, the state is read this often. */
const LIVE_MS = 1000;

type Job = "check" | "lookups";

export function Freshness({
  texts,
  state: { at, lookup },
  manages,
  load,
  children,
}: {
  readonly texts: Texts;
  readonly state: HomeState;
  /** Cards that stand before these two. */
  readonly children?: ReactNode;
  /** May this person start a check? */
  readonly manages: boolean;
  readonly load: () => Promise<void>;
}) {
  const { t, language } = texts;
  const times = useTimes(language);
  const [asked, setAsked] = useState<readonly Job[]>([]);
  const [error, setError] = useState<string | null>(null);
  const looking = asked.includes("lookups") || lookup?.busy === true;
  useLive(load, { on: looking || asked.length > 0, every: LIVE_MS });

  async function start(job: Job) {
    setAsked((old) => [...old, job]);
    setError(null);
    try {
      const answer = await send<unknown>("POST", job);
      // One check without an answer is no fault of the home yet, but the person who asked wants to know.
      const why = job === "check" ? (answer as CheckRun | null)?.failure : undefined;
      if (why) setError(`failure.${why}`);
      await load();
      changed();
    } catch {
      setError("fresh.error");
    } finally {
      setAsked((old) => old.filter((one) => one !== job));
    }
  }

  /** Large the time of today or an earlier day, small below it how long ago or the exact time. */
  const when = (iso: string | null): readonly [string, string?] => {
    if (!iso) return ["–", t("fresh.never")];
    const date = new Date(iso);
    const isToday = date.toDateString() === new Date().toDateString();
    const shown = new Intl.DateTimeFormat(
      language,
      isToday ? { timeStyle: "short" } : { day: "2-digit", month: "2-digit" },
    );
    return [shown.format(date), isToday ? times.ago(iso) : times.at(iso)];
  };
  const [checkedAt, checkedAgo] = when(at);
  const [lookedAt, lookedAgo] = when(lookup?.at ?? null);
  const failed = lookup?.failed ?? 0;
  const checking = asked.includes("check");

  return (
    <>
      <ul className="ba-wb-cards app-cards">
        {children}
        <Card
          title={t("fresh.status")}
          value={checkedAt}
          sub={checking ? t("fresh.checking") : checkedAgo}
          href={manages ? areas.href("checks") : undefined}
          again={
            manages && (
              <Again label={t("fresh.check")} busy={checking} start={() => void start("check")} />
            )
          }
        />
        {lookup && (
          <Card
            title={t("fresh.versions")}
            value={lookedAt}
            sub={
              looking
                ? t("fresh.looking")
                : [
                    lookedAgo,
                    ...(failed
                      ? [t(failed === 1 ? "fresh.failed-one" : "fresh.failed", { count: failed })]
                      : []),
                    ...(lookup.off ? [t("fresh.off")] : []),
                  ].join(", ")
            }
            href={manages ? areas.href("version-check") : undefined}
            again={
              manages &&
              !lookup.off && (
                <Again label={t("fresh.look")} busy={looking} start={() => void start("lookups")} />
              )
            }
          />
        )}
      </ul>
      {error && <Notice tone="bad">{t(error)}</Notice>}
    </>
  );
}

function Card({
  title,
  value,
  sub,
  href,
  again,
}: {
  readonly title: string;
  readonly value: string;
  readonly sub: string | undefined;
  readonly href: string | undefined;
  readonly again: ReactNode;
}) {
  const content = (
    <>
      <span className="ba-wb-card__title">{title}</span>
      <span className="ba-wb-card__value">{value}</span>
      <span className="ba-wb-card__sub" role="status">
        {sub}
      </span>
    </>
  );
  // The button lies over the card instead of in it: a link must not hold a button.
  return (
    <li className={again ? "ba-wb-card app-card-again" : "ba-wb-card"}>
      {href ? <a href={href}>{content}</a> : <div>{content}</div>}
      {again}
    </li>
  );
}

/** A round arrow, which turns while it runs. */
function Again({
  label,
  busy,
  start,
}: {
  readonly label: string;
  readonly busy: boolean;
  readonly start: () => void;
}) {
  return (
    <button
      type="button"
      className="app-again"
      aria-label={label}
      title={label}
      aria-busy={busy || undefined}
      disabled={busy}
      onClick={start}
    >
      <svg
        className="ba-icon"
        viewBox="0 0 24 24"
        width="1em"
        height="1em"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
        <path d="M21 3v5h-5" />
      </svg>
    </button>
  );
}

/** The same on the overview of the Workbench; nothing there while DomusVigil has nobody to ask. */
export function FreshnessOverview({
  texts,
  manages,
}: {
  readonly texts: Texts;
  readonly manages: boolean;
}) {
  const { data, load } = useWatch<HomeState>("state", true);
  if (!data || data.from === "nowhere") return null;
  return (
    <>
      <h2 className="app-title">{texts.t("fresh.title")}</h2>
      <Freshness texts={texts} state={data} manages={manages} load={load} />
    </>
  );
}
