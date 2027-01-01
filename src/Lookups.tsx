/** Below "How often and what": search for newer versions now, watch it, and see who is asked. */
import { useState } from "react";
import { Button, Notice, logTime, useLive } from "@basis-app/ui";
import type { Texts } from "@basis-app/workbench";
import type {
  LookupLine,
  LookupPlan,
  LookupRun,
  LookupSource,
  Lookups as State,
} from "../shared/watch.ts";
import { type Times, send, useTimes, useWatch } from "./home.ts";

/** While a search runs, its protocol is read this often. */
const LIVE_MS = 1000;

export function Lookups({
  texts,
  on,
  plan,
}: {
  readonly texts: Texts;
  /** Switched on, as saved. */
  readonly on: boolean;
  readonly plan: LookupPlan;
}) {
  const { t, language } = texts;
  const times = useTimes(language);
  // The next time changes with the plan, so its text is loaded again after saving (`changed`).
  const { data, failed, load } = useWatch<State>("lookups", true);
  const [asked, setAsked] = useState(false);
  const [error, setError] = useState(false);
  const busy = asked || data?.busy === true;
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
          : plan.every === 0
            ? t("lookups.by-hand")
            : data?.next && t("lookups.next", { when: times.at(data.next) })}
      </p>
      {data?.demo && <p className="app-quiet">{t("lookups.demo")}</p>}
      <Button busy={busy} disabled={!on || !data?.sources.length} onClick={() => void start()}>
        {t("lookups.now")}
      </Button>
      {data && <Protocol texts={texts} times={times} run={data.run} busy={busy} />}
      {data && <Sources texts={texts} times={times} sources={data.sources} />}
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
