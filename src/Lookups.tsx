/** Workbench, "Version check": choose when newer versions are looked up, search now, and see who is asked. */
import { useState } from "react";
import { Button, Notice, SaveBar, Switch, logTime, useDraft, useLive } from "@basis-app/ui";
import { PageHead, type Texts } from "@basis-app/workbench";
import {
  EVERY,
  type LookupChoice,
  type LookupLine,
  type LookupRun,
  type LookupSource,
  type Lookups as State,
} from "../shared/watch.ts";
import { type Times, send, useSaving, useTimes, useWatch } from "./home.ts";
import { barTexts, switchTexts } from "./parts.tsx";

/** While a search runs, its protocol is read this often. */
const LIVE_MS = 1000;

/** 5 January 2026 was a Monday. */
const weekdayName = (day: number, language: string) =>
  new Intl.DateTimeFormat(language, { weekday: "long", timeZone: "UTC" }).format(
    Date.UTC(2026, 0, 4 + day),
  );

export function VersionCheckPage({
  texts,
  narrow,
}: {
  readonly texts: Texts;
  readonly narrow: boolean;
}) {
  const { t } = texts;
  const state = useWatch<State>("lookups", true);
  if (!state.data)
    return state.failed ? (
      <Notice tone="bad">{t("status.failed")}</Notice>
    ) : (
      <p className="app-quiet">{t("status.loading")}</p>
    );
  return (
    <>
      <PlanForm texts={texts} narrow={narrow} saved={state.data.choice} />
      <Search texts={texts} data={state.data} failed={state.failed} load={state.load} />
    </>
  );
}

function PlanForm({
  texts,
  narrow,
  saved: loaded,
}: {
  readonly texts: Texts;
  readonly narrow: boolean;
  readonly saved: LookupChoice;
}) {
  const { t } = texts;
  const [saved, setSaved] = useState(loaded);
  const [form, setForm] = useState(loaded);
  const { busy, error, save } = useSaving("lookups");
  const draft = useDraft(saved, form, { isNew: false, reset: () => setForm(saved) });
  /** A time of day is meant by the clock of the person who sets it. */
  const setPlan = (plan: Partial<LookupChoice>) =>
    setForm({ ...form, zone: Intl.DateTimeFormat().resolvedOptions().timeZone, ...plan });
  return (
    <form
      className="app-form"
      onKeyDown={draft.onKeyDown}
      onSubmit={(event) => {
        event.preventDefault();
        void save(form).then((ok) => ok && setSaved(form));
      }}
    >
      <PageHead
        title={t("workbench.area.version-check.name")}
        narrow={narrow}
        texts={texts}
        help={false}
      />
      {error && <Notice tone="bad">{t("monitoring.wrong")}</Notice>}
      <Switch
        label={t("lookups.look-up")}
        hint={t("lookups.look-up-hint")}
        checked={form.lookUp}
        onChange={(lookUp) => setForm({ ...form, lookUp })}
        texts={switchTexts(texts)}
      />
      {form.lookUp && (
        <div className="app-plan">
          <label className="app-field">
            <span>{t("lookups.every")}</span>
            <select
              value={form.every}
              onChange={(event) => {
                const every = EVERY.find((hours) => hours === Number(event.target.value));
                if (every !== undefined) setPlan({ every });
              }}
            >
              {EVERY.map((hours) => (
                <option key={hours} value={hours}>
                  {t(`lookups.every-${String(hours)}`)}
                </option>
              ))}
            </select>
          </label>
          {form.every === 168 && (
            <label className="app-field">
              <span>{t("lookups.weekday")}</span>
              <select
                value={form.weekday}
                onChange={(event) => setPlan({ weekday: Number(event.target.value) })}
              >
                {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                  <option key={day} value={day}>
                    {weekdayName(day, texts.language)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {form.every !== 0 && (
            <label className="app-field">
              <span>{t("lookups.at")}</span>
              <input
                type="time"
                required
                value={form.at}
                onChange={(event) => setPlan({ at: event.target.value })}
              />
              <small className="app-quiet">
                {t(form.every < 24 ? "lookups.at-hint-hours" : "lookups.at-hint", {
                  zone: form.zone,
                  hours: form.every,
                })}
              </small>
            </label>
          )}
        </div>
      )}
      <SaveBar
        draft={draft}
        item={t("workbench.area.version-check.name")}
        texts={barTexts(texts)}
        busy={busy}
        invalid={form.at === ""}
      />
    </form>
  );
}

function Search({
  texts,
  data,
  failed,
  load,
}: {
  readonly texts: Texts;
  readonly data: State;
  readonly failed: boolean;
  readonly load: () => Promise<void>;
}) {
  const { t, language } = texts;
  const times = useTimes(language);
  const { lookUp: on, every } = data.choice;
  const [asked, setAsked] = useState(false);
  const [error, setError] = useState(false);
  const busy = asked || data.busy;
  useLive(load, { on: busy, every: LIVE_MS });

  async function start() {
    setAsked(true);
    setError(false);
    try {
      await send("POST", "lookups");
      await load();
    } catch {
      setError(true);
    } finally {
      setAsked(false);
    }
  }

  return (
    <section className="app-lookups">
      <h2 className="app-title">{t("lookups.title")}</h2>
      {failed && <Notice tone="bad">{t("status.failed")}</Notice>}
      {error && <Notice tone="bad">{t("lookups.failed")}</Notice>}
      <p className="app-quiet">
        {!on
          ? t("lookups.off")
          : every === 0
            ? t("lookups.by-hand")
            : data.next && t("lookups.next", { when: times.at(data.next) })}
      </p>
      {data.demo && <p className="app-quiet">{t("lookups.demo")}</p>}
      <Button busy={busy} disabled={!on || !data.sources.length} onClick={() => void start()}>
        {t("lookups.now")}
      </Button>
      <Protocol texts={texts} times={times} run={data.run} busy={busy} />
      <Sources texts={texts} times={times} sources={data.sources} />
    </section>
  );
}

function Protocol({
  texts: { t, language },
  times,
  run,
  busy,
}: {
  readonly texts: Texts;
  readonly times: Times;
  readonly run: LookupRun | null;
  readonly busy: boolean;
}) {
  const over = run?.to;
  // Until the new search begins, the protocol is still that of the last one.
  const starting = busy && (!run || over !== undefined);
  const results = run?.lines.filter((line) => line.what === "result") ?? [];
  const said = starting
    ? t("lookups.starting")
    : run &&
      (over === undefined
        ? t("lookups.running", { done: run.done, total: run.total })
        : t(`lookups.done-${run.by}`, {
            when: times.ago(over),
            total: run.total,
            newer: results.filter((line) => "newer" in line && line.newer !== null).length,
            failed: results.filter((line) => "failed" in line).length,
          }));
  return (
    <>
      <p role="status">{said}</p>
      {run && !starting && (
        <ol className="app-protocol" aria-label={t("lookups.protocol")} tabIndex={0} reversed>
          {run.lines
            .map((line, i) => (
              <li key={i} className={line.what === "result" ? "app-protocol__result" : undefined}>
                <time dateTime={line.at}>{logTime(line.at, language)}</time>
                <span>{lineText(line, t)}</span>
              </li>
            ))
            .reverse()}
        </ol>
      )}
    </>
  );
}

function lineText(line: LookupLine, t: Texts["t"]): string {
  const { about } = line;
  if (line.what === "ask") return `${line.address}: ${answerText(line.answer, t)}`;
  if ("failed" in line) return t("lookups.no-result", { about, why: line.failed });
  if (line.newer === null) return t("lookups.same", { about });
  return line.newer
    ? t("lookups.found", { about, version: line.newer })
    : t("lookups.found-unnamed", { about });
}

function answerText(answer: number | "waiting" | "none", t: Texts["t"]): string {
  if (typeof answer === "string") return t(`lookups.answer-${answer}`);
  if (answer < 400) return t("lookups.answer-ok");
  if (answer === 401) return t("lookups.answer-token");
  if (answer === 404) return t("lookups.answer-missing");
  return answer === 429 ? t("lookups.answer-limit") : t("lookups.answer-error", { status: answer });
}

function Sources({
  texts: { t },
  times,
  sources,
}: {
  readonly texts: Texts;
  readonly times: Times;
  readonly sources: readonly LookupSource[];
}) {
  return (
    <>
      <h2 className="app-title">{t("lookups.sources")}</h2>
      <p className="app-quiet">
        {t(sources.length ? "lookups.sources-hint" : "lookups.sources-none")}
      </p>
      {sources.length > 0 && (
        <div className="app-scroll">
          <table className="app-table">
            <thead>
              <tr>
                {["source", "about", "for", "last"].map((column) => (
                  <th key={column} scope="col">
                    {t(`lookups.${column}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sources.map(({ id, hosts: [host, ...more], about, question, names, at, result }) => (
                <tr key={id}>
                  <th scope="row">
                    {host}
                    {more.length > 0 && (
                      <small className="app-quiet">
                        {t("lookups.if-needed", { hosts: more.join(", ") })}
                      </small>
                    )}
                  </th>
                  <td>
                    {about}
                    <small className="app-quiet">{t(`lookups.question-${question}`)}</small>
                  </td>
                  <td>{names.join(", ")}</td>
                  <td>
                    {t(`lookups.result-${result}`)}
                    {at && result !== "never" && (
                      <small className="app-quiet">{times.ago(at)}</small>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
