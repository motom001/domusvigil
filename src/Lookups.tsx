/** Workbench, "Version check": choose when newer versions are looked up, search now, and see who is asked. */
import { useId, useState } from "react";
import {
  Button,
  Disclosure,
  Notice,
  SaveBar,
  Switch,
  Tag,
  logTime,
  useDraft,
  useLive,
} from "@basis-app/ui";
import { PageHead, type Texts } from "@basis-app/workbench";
import {
  type AskedAddress,
  EVERY,
  LIMIT,
  type LookupChoice,
  type LookupLine,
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
      <PageHead
        title={t("workbench.area.version-check.name")}
        narrow={narrow}
        texts={texts}
        help={false}
      >
        {t("lookups.lead")}
      </PageHead>
      <PlanForm texts={texts} saved={state.data.choice} />
      <Search texts={texts} data={state.data} failed={state.failed} load={state.load} />
    </>
  );
}

function PlanForm({
  texts,
  saved: loaded,
}: {
  readonly texts: Texts;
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
      <h2 className="app-title">{t("lookups.plan")}</h2>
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
      <Protocol texts={texts} times={times} data={data} busy={busy} />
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
      <Sources texts={texts} times={times} sources={data.sources} />
    </section>
  );
}

function Protocol({
  texts: { t, language },
  times,
  data: { run, sources },
  busy,
}: {
  readonly texts: Texts;
  readonly times: Times;
  readonly data: State;
  readonly busy: boolean;
}) {
  const id = useId();
  /** Open while it runs, until a person decides otherwise. */
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? busy;
  const over = run?.to;
  // Until the new search begins, the protocol is still that of the last one.
  const starting = busy && (!run || over !== undefined);
  const results = run?.lines.filter((line) => line.what === "result") ?? [];
  // After a restart only the answers are left.
  const last = lastOf(sources);
  const said = starting
    ? t("lookups.starting")
    : !run
      ? last && t("lookups.last-time", { when: times.ago(last) })
      : over === undefined
        ? t("lookups.running", { done: run.done, total: run.total })
        : t(`lookups.done-${run.by}`, {
            when: times.ago(over),
            total: run.total,
            newer: results.filter((line) => "newer" in line && line.newer !== null).length,
            failed: results.filter((line) => "failed" in line).length,
          });
  return (
    <>
      <p role="status">{said}</p>
      {run && !starting && (
        <>
          <Disclosure open={open} onToggle={() => setChosen(!open)} controls={id}>
            {t("lookups.protocol")}
          </Disclosure>
          <ol
            id={id}
            hidden={!open}
            className="app-protocol"
            aria-label={t("lookups.protocol")}
            tabIndex={0}
            reversed
          >
            {run.lines
              .map((line, i) => (
                <li key={i} className={line.what === "result" ? "app-protocol__result" : undefined}>
                  <time dateTime={line.at}>{logTime(line.at, language)}</time>
                  <span>{lineText(line, t)}</span>
                </li>
              ))
              .reverse()}
          </ol>
        </>
      )}
    </>
  );
}

function lineText(line: LookupLine, t: Texts["t"]): string {
  const { about } = line;
  if (line.what === "ask") return `${line.address}: ${answerText(line.answer, t)}`;
  if ("failed" in line)
    return t("lookups.no-result", {
      about,
      why: line.failed === LIMIT ? t("lookups.answer-limit") : line.failed,
    });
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

const lastOf = (sources: readonly LookupSource[]): string | undefined =>
  sources
    .flatMap(({ at }) => at ?? [])
    .sort()
    .at(-1);

/** What an address is good for, read from its path. */
function purposeOf(address: string): string | null {
  if (/^hub\.docker\.com\/.*\/tags$|\/tags\/list$/u.test(address)) return "tags";
  if (/\/(?:manifests|blobs)\//u.test(address)) return "image";
  if (address.startsWith("hub.docker.com/")) return "name";
  if (address.startsWith("api.github.com/"))
    return address.endsWith("/releases/latest") ? "release" : "news";
  return address.endsWith("/token") ? "token" : null;
}

/** Everything that is asked, by the address it begins with; closed, a group still says what is up. */
function Sources({
  texts,
  times,
  sources,
}: {
  readonly texts: Texts;
  readonly times: Times;
  readonly sources: readonly LookupSource[];
}) {
  const { t } = texts;
  const hosts = [...new Set(sources.map(({ hosts: [host = ""] }) => host))];
  return (
    <>
      <h2 className="app-title">{t("lookups.sources")}</h2>
      <p className="app-quiet">
        {t(sources.length ? "lookups.sources-hint" : "lookups.sources-none")}
      </p>
      {hosts.map((host) => (
        <Host
          key={host}
          texts={texts}
          times={times}
          host={host}
          sources={sources.filter(({ hosts: [first] }) => first === host)}
        />
      ))}
    </>
  );
}

function Host({
  texts,
  times,
  host,
  sources,
}: {
  readonly texts: Texts;
  readonly times: Times;
  readonly host: string;
  readonly sources: readonly LookupSource[];
}) {
  const { t } = texts;
  const id = useId();
  const [open, setOpen] = useState(false);
  const count = (result: LookupSource["result"]) =>
    sources.filter((source) => source.result === result).length;
  const [newer, failed, last] = [count("newer"), count("failed"), lastOf(sources)];
  return (
    <div className="app-host">
      <Disclosure
        framed
        open={open}
        onToggle={() => setOpen(!open)}
        controls={id}
        hint={
          <span className="app-tags">
            {countText("lookups.count", sources.length, t)}
            {last && `, ${t("lookups.asked-when", { when: times.ago(last) })}`}
            {failed > 0 && (
              <Tag tone="bad" small>
                {t("lookups.count-failed", { count: failed })}
              </Tag>
            )}
            {newer > 0 && (
              <Tag tone="info" small>
                {t("lookups.count-newer", { count: newer })}
              </Tag>
            )}
          </span>
        }
      >
        {host}
      </Disclosure>
      <ul id={id} className="ba-disclosure-body app-sources" hidden={!open}>
        {sources.map((source) => (
          <Source key={source.id} texts={texts} times={times} source={source} />
        ))}
      </ul>
    </div>
  );
}

const countText = (key: string, count: number, t: Texts["t"]) =>
  count === 1 ? t(`${key}-one`) : t(key, { count });

const TONES = { never: "muted", failed: "bad", newer: "info", same: "good" } as const;

function Source({
  texts: { t },
  times,
  source: { hosts, about, question, asked, at, result, newer, failed, for: entries },
}: {
  readonly texts: Texts;
  readonly times: Times;
  readonly source: LookupSource;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const was = asked.some(({ answer }) => answer !== undefined);
  const names = entries.map(({ name, kind }) =>
    kind === "container" ? `${t("kind.container")} ${name}` : name,
  );
  return (
    <li>
      <div className="app-source__head">
        <strong>{about}</strong>
        <Tag tone={TONES[result]} small>
          {result === "newer" && newer
            ? t("lookups.newer", { version: newer })
            : t(`lookups.result-${result}`)}
        </Tag>
      </div>
      <p>{t("lookups.for", { names: names.join(", ") })}</p>
      <p className="app-quiet">{t(`lookups.question-${question}`)}</p>
      {failed !== undefined && (
        <p>{failed === LIMIT ? t("lookups.why-limit") : t("lookups.why-other", { why: failed })}</p>
      )}
      <Disclosure shape="row" open={open} onToggle={() => setOpen(!open)} controls={id}>
        {was ? countText("lookups.addresses", asked.length, t) : t("lookups.address-next")}
        {was && at && ` ${times.ago(at)}`}
      </Disclosure>
      <div id={id} hidden={!open}>
        <ul className="app-addresses">
          {asked.map((one) => (
            <Address key={one.address} one={one} t={t} />
          ))}
        </ul>
        {!was && hosts.length > 1 && (
          <p className="app-quiet">
            {t("lookups.if-needed", { hosts: hosts.slice(1).join(", ") })}
          </p>
        )}
      </div>
    </li>
  );
}

function Address({
  one: { address, answer },
  t,
}: {
  readonly one: AskedAddress;
  readonly t: Texts["t"];
}) {
  const purpose = purposeOf(address);
  const said = [
    ...(purpose ? [t(`lookups.asks-${purpose}`)] : []),
    ...(answer === undefined ? [] : [answerText(answer, t)]),
  ];
  return (
    <li>
      <code>https://{address}</code>
      <small className="app-quiet">{said.join(": ")}</small>
    </li>
  );
}
