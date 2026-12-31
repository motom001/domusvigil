/** Workbench: the one connection DomusVigil has, to CustosHome. */
import { useState } from "react";
import {
  Button,
  Notice,
  SAVE_BAR_TEXTS_DE,
  SAVE_BAR_TEXTS_EN,
  SaveBar,
  useDraft,
} from "@basis-app/ui";
import { PageHead, type Texts } from "@basis-app/workbench";
import type { Connection, HomeState } from "../shared/watch.ts";
import { changed, send, useTimes, useWatch } from "./home.ts";

interface Props {
  readonly texts: Texts;
  readonly narrow: boolean;
}

export function ConnectionPage(props: Props) {
  const { t } = props.texts;
  const { data, failed } = useWatch<Connection>("connection");
  if (failed) return <Notice tone="bad">{t("connection.error.other")}</Notice>;
  if (!data) return <p className="app-quiet">{t("status.loading")}</p>;
  return <ConnectionForm key={`${data.url} ${String(data.hasKey)}`} saved={data} {...props} />;
}

function ConnectionForm({ saved, texts, narrow }: Props & { readonly saved: Connection }) {
  const { t, language } = texts;
  const start = { url: saved.url, key: "" };
  const [form, setForm] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data: state } = useWatch<HomeState>("state", true);
  const times = useTimes(language);
  const draft = useDraft(start, form, { isNew: false, reset: () => setForm(start) });

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setForm((old) => ({ ...old, key: "" }));
      changed();
    } catch (e) {
      const reason = e instanceof Error && ["url", "key"].includes(e.message) ? e.message : "other";
      setError(t(`connection.error.${reason}`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="app-form"
      onKeyDown={draft.onKeyDown}
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => send("PUT", "connection", form));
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
      {saved.hasKey && state?.failure && (
        <Notice tone="bad">{t(`failure.${state.failure.why}`)}</Notice>
      )}
      {saved.hasKey && state?.at && !state.failure && (
        <Notice tone="good">{t("connection.works", { when: times.ago(state.at) })}</Notice>
      )}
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
      {saved.hasKey && (
        <div className="app-actions">
          <Button busy={busy} onClick={() => void run(() => send("POST", "check"))}>
            {t("connection.check")}
          </Button>
          <Button kind="danger" onClick={() => void run(() => send("DELETE", "connection"))}>
            {t("connection.remove")}
          </Button>
        </div>
      )}
      <section>
        <h2 className="app-title">{t("connection.how")}</h2>
        <ol>
          {[1, 2, 3].map((step) => (
            <li key={step}>{t(`connection.how-${String(step)}`)}</li>
          ))}
        </ol>
      </section>
      <SaveBar
        draft={draft}
        item={t("connection.item")}
        texts={language.startsWith("de") ? SAVE_BAR_TEXTS_DE : SAVE_BAR_TEXTS_EN}
        busy={busy}
        invalid={!form.url.trim()}
      />
    </form>
  );
}
