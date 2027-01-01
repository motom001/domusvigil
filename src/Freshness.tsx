/** From when the shown state is: the last status check and the last version check, each with its button. */
import { type ReactNode, useState } from "react";
import { Button, Notice, useLive } from "@basis-app/ui";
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
}: {
  readonly texts: Texts;
  readonly state: HomeState;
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

  const when = (iso: string | null) => {
    if (!iso) return t("fresh.never");
    const [date, ago] = [times.at(iso), times.ago(iso)];
    return ago === date ? date : `${date} (${ago})`;
  };
  const name = (key: string, area: string) =>
    manages ? <a href={areas.href(area)}>{t(key)}</a> : t(key);
  const failed = lookup?.failed ?? 0;

  return (
    <section className="app-fresh" aria-label={t("fresh.title")}>
      <Row
        name={name("fresh.status", "checks")}
        value={asked.includes("check") ? t("fresh.checking") : when(at)}
      >
        {manages && (
          <Button small busy={asked.includes("check")} onClick={() => void start("check")}>
            {t("fresh.check")}
          </Button>
        )}
      </Row>
      {lookup && (
        <Row
          name={name("fresh.versions", "version-check")}
          value={
            looking
              ? t("fresh.looking")
              : [
                  when(lookup.at),
                  ...(failed
                    ? [t(failed === 1 ? "fresh.failed-one" : "fresh.failed", { count: failed })]
                    : []),
                  ...(lookup.off ? [t("fresh.off")] : []),
                ].join(", ")
          }
        >
          {manages && !lookup.off && (
            <Button small busy={looking} onClick={() => void start("lookups")}>
              {t("fresh.look")}
            </Button>
          )}
        </Row>
      )}
      {error && <Notice tone="bad">{t(error)}</Notice>}
    </section>
  );
}

function Row({
  name,
  value,
  children,
}: {
  readonly name: ReactNode;
  readonly value: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="app-fresh__row">
      <p>
        {typeof name === "string" ? <span>{name}</span> : name}
        <span role="status" className="app-quiet">
          {value}
        </span>
      </p>
      {children}
    </div>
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
