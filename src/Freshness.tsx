/** From when the shown state is: the last status check and the last version check, each a tile with its button. */
import { type ReactNode, useState } from "react";
import { INFO_TILE_TEXTS_DE, INFO_TILE_TEXTS_EN, InfoTile, useLive } from "@basis-app/ui";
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
  /** Tiles that stand before these two. */
  readonly children?: ReactNode;
  /** May this person start a check? */
  readonly manages: boolean;
  readonly load: () => Promise<void>;
}) {
  const { t, language } = texts;
  const times = useTimes(language);
  const [asked, setAsked] = useState<readonly Job[]>([]);
  const looking = asked.includes("lookups") || lookup?.busy === true;
  useLive(load, { on: looking || asked.length > 0, every: LIVE_MS });

  /** What goes wrong stands in the tile. */
  async function start(job: Job) {
    setAsked((old) => [...old, job]);
    try {
      const answer = await send<unknown>("POST", job).catch(() => {
        throw new Error(t("fresh.error"));
      });
      await load();
      changed();
      // One check without an answer is no fault of the home yet, but the person who asked wants to know.
      const why = job === "check" ? (answer as CheckRun | null)?.failure : undefined;
      if (why) throw new Error(t(`failure.${why}`));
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
  const common = { texts: language.startsWith("de") ? INFO_TILE_TEXTS_DE : INFO_TILE_TEXTS_EN };

  return (
    <ul className="ba-wb-cards app-cards">
      {children}
      <li className="ba-wb-card">
        <InfoTile
          {...common}
          title={t("fresh.status")}
          value={checkedAt}
          sub={<span role="status">{checking ? t("fresh.checking") : checkedAgo}</span>}
          href={manages ? areas.href("checks") : undefined}
          onReload={manages ? () => start("check") : undefined}
          reloadHint={t("fresh.check")}
        />
      </li>
      {lookup && (
        <li className="ba-wb-card">
          <InfoTile
            {...common}
            title={t("fresh.versions")}
            value={lookedAt}
            sub={
              <span role="status">
                {looking
                  ? t("fresh.looking")
                  : [
                      lookedAgo,
                      ...(failed
                        ? [t(failed === 1 ? "fresh.failed-one" : "fresh.failed", { count: failed })]
                        : []),
                      ...(lookup.off ? [t("fresh.off")] : []),
                    ].join(", ")}
              </span>
            }
            href={manages ? areas.href("version-check") : undefined}
            onReload={manages && !lookup.off ? () => start("lookups") : undefined}
            busy={looking}
            reloadHint={t("fresh.look")}
          />
        </li>
      )}
    </ul>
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
