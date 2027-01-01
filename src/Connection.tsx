/** Workbench: the one connection DomusVigil has, to CustosHome. */
import { useState } from "react";
import {
  Button,
  Disclosure,
  Notice,
  SAVE_BAR_TEXTS_DE,
  SAVE_BAR_TEXTS_EN,
  SaveBar,
  ask,
  logTime,
  useDraft,
  useLive,
} from "@basis-app/ui";
import { PageHead, type Texts } from "@basis-app/workbench";
import type { CheckRun, CheckStep, Connection, HomeState } from "../shared/watch.ts";
import { type Times, changed, send, useTimes, useWatch } from "./home.ts";

/** While a check runs, its steps are read this often. */
const LIVE_MS = 500;

interface Props {
  readonly texts: Texts;
  readonly narrow: boolean;
}

export function ConnectionPage(props: Props) {
  const { t } = props.texts;
  const { data, failed } = useWatch<Connection>("connection");
  // Here and not in the form: that one starts anew after saving, the steps stay.
  const check = useWatch<CheckRun | null>("check", true);
  if (failed) return <Notice tone="bad">{t("connection.error.other")}</Notice>;
  if (!data) return <p className="app-quiet">{t("status.loading")}</p>;
  return (
    <ConnectionForm
      key={`${data.url} ${String(data.hasKey)}`}
      saved={data}
      last={check.data}
      load={check.load}
      {...props}
    />
  );
}

function ConnectionForm({
  saved,
  last,
  load,
  texts,
  narrow,
}: Props & {
  readonly saved: Connection;
  readonly last: CheckRun | null;
  readonly load: () => Promise<void>;
}) {
  const { t, language } = texts;
  const start = { url: saved.url, key: "" };
  const [form, setForm] = useState(start);
  const [busy, setBusy] = useState<"check" | "save" | "remove" | null>(null);
  /** The check that was over when the button was pressed; what comes after it is the new one. */
  const [before, setBefore] = useState<string | null>(null);
  const [open, setOpen] = useState(!saved.hasKey);
  const [error, setError] = useState<string | null>(null);
  const { data: state } = useWatch<HomeState>("state", true);
  const times = useTimes(language);
  const words = language.startsWith("de") ? SAVE_BAR_TEXTS_DE : SAVE_BAR_TEXTS_EN;
  const draft = useDraft(start, form, {
    isNew: false,
    reset: () => setForm(start),
    texts: words,
  });
  // Saving checks as well.
  const asked = busy === "check" || busy === "save";
  useLive(load, { on: asked || (last !== null && !last.to), every: LIVE_MS });
  const starting = asked && (!last || last.from === before);
  const why = state?.failure?.why ?? (starting ? undefined : last?.failure);

  const run = async (what: "check" | "save" | "remove", work: () => Promise<unknown>) => {
    setBusy(what);
    setBefore(last?.to ? last.from : null);
    setError(null);
    try {
      await work();
      if (what === "save") setForm((old) => ({ ...old, key: "" }));
      changed();
    } catch (e) {
      const reason = e instanceof Error && ["url", "key"].includes(e.message) ? e.message : "other";
      setError(t(`connection.error.${reason}`));
    } finally {
      setBusy(null);
    }
  };
  const remove = async () => {
    const sure = await ask({
      title: t("connection.remove-ask"),
      text: t("connection.remove-text"),
      yes: t("connection.remove"),
      danger: true,
    });
    if (sure) await run("remove", () => send("DELETE", "connection"));
  };

  return (
    <form
      className="app-form app-connection"
      onKeyDown={draft.onKeyDown}
      onSubmit={(event) => {
        event.preventDefault();
        void run("save", () => send("PUT", "connection", form));
      }}
    >
      <PageHead
        title={t("workbench.area.connection.name")}
        narrow={narrow}
        texts={texts}
        help={false}
      >
        {t("connection.lead")}
      </PageHead>
      {error && <Notice tone="bad">{error}</Notice>}
      {saved.hasKey && why && <Notice tone="bad">{t(`failure.${why}`)}</Notice>}
      {saved.hasKey && state?.at && !why && (
        <Notice tone="good">{t("connection.works", { when: times.ago(state.at) })}</Notice>
      )}
      <div className="app-about">
        <Disclosure framed open={open} onToggle={() => setOpen(!open)} controls="app-how">
          {t("connection.how")}
        </Disclosure>
        <ol id="app-how" className="ba-disclosure-body" hidden={!open}>
          {[1, 2, 3].map((step) => (
            <li key={step}>{t(`connection.how-${String(step)}`)}</li>
          ))}
        </ol>
      </div>
      <label className="app-field">
        <span>{t("connection.url")}</span>
        <input
          type="url"
          required
          placeholder="https://custoshome.example.org"
          value={form.url}
          onChange={(event) => setForm({ ...form, url: event.target.value })}
        />
      </label>
      <label className="app-field">
        <span>{t("connection.key")}</span>
        <input
          type="password"
          autoComplete="off"
          required={!saved.hasKey}
          value={form.key}
          onChange={(event) => setForm({ ...form, key: event.target.value })}
        />
        <small className="app-quiet">
          {t(saved.hasKey ? "connection.key-kept" : "connection.key-hint")}
        </small>
      </label>
      <SaveBar
        draft={draft}
        item={t("connection.item")}
        texts={words}
        busy={busy === "save"}
        invalid={!form.url.trim() || busy !== null}
        remove={
          saved.hasKey && (
            <div className="app-actions__group">
              <Button
                busy={busy === "check"}
                busyText={t("connection.running")}
                disabled={busy !== null}
                onClick={() => void run("check", () => send("POST", "check"))}
              >
                {t("connection.check")}
              </Button>
              <Button
                kind="danger"
                busy={busy === "remove"}
                disabled={busy !== null}
                onClick={() => void remove()}
              >
                {t("connection.remove")}
              </Button>
            </div>
          )
        }
      />
      {(saved.hasKey || asked) && (
        <Steps texts={texts} times={times} run={last} starting={starting} />
      )}
    </form>
  );
}

/** What the check does, one step after the other, and how it ended. */
function Steps({
  texts: { t, language },
  times,
  run,
  starting,
}: {
  readonly texts: Texts;
  readonly times: Times;
  readonly run: CheckRun | null;
  readonly starting: boolean;
}) {
  const said = starting
    ? t("connection.starting")
    : run &&
      (!run.to
        ? t("connection.running")
        : t(run.failure ? "connection.check-failed" : "connection.check-done", {
            when: times.ago(run.to),
          }));
  return (
    <section className="app-steps">
      <p role="status">{said}</p>
      {run && !starting && (
        <ol className="app-protocol" aria-label={t("connection.steps")}>
          {run.steps.map((step, i) => (
            <li key={i}>
              <time dateTime={step.at}>{logTime(step.at, language)}</time>
              <span>{stepText(step, t)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

const stepText = ({ what, state, count = 0, total = 0, name = "" }: CheckStep, t: Texts["t"]) =>
  what === "silent"
    ? t("connection.step-silent", { name })
    : t(`connection.step-${what}-${state}`, { count, total });
