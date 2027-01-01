/** Workbench, "Status check": how often DomusVigil asks CustosHome how the home is doing. */
import { useState } from "react";
import { Notice, SaveBar, useDraft } from "@basis-app/ui";
import { PageHead, type Texts } from "@basis-app/workbench";
import { type CheckChoice, MINUTES } from "../shared/watch.ts";
import { useSaving, useWatch } from "./home.ts";
import { barTexts } from "./parts.tsx";

function everyText(minutes: number, t: Texts["t"]): string {
  if ([1, 60, 1440].includes(minutes)) return t(`checks.every-${String(minutes)}`);
  return minutes % 60
    ? t("checks.every-minutes", { count: minutes })
    : t("checks.every-hours", { count: minutes / 60 });
}

const gapText = (minutes: number, language: string) =>
  new Intl.NumberFormat(language, {
    style: "unit",
    unit: minutes % 60 ? "minute" : "hour",
    unitDisplay: "long",
  }).format(minutes % 60 ? minutes : minutes / 60);

interface Props {
  readonly texts: Texts;
  readonly narrow: boolean;
}

export function ChecksPage(props: Props) {
  const { t } = props.texts;
  const { data, failed } = useWatch<CheckChoice>("checks");
  if (data) return <ChecksForm saved={data} {...props} />;
  if (failed) return <Notice tone="bad">{t("status.failed")}</Notice>;
  return <p className="app-quiet">{t("status.loading")}</p>;
}

function ChecksForm({ saved: loaded, texts, narrow }: Props & { readonly saved: CheckChoice }) {
  const { t } = texts;
  const [saved, setSaved] = useState(loaded);
  const [form, setForm] = useState(loaded);
  const { busy, error, save } = useSaving("checks");
  const draft = useDraft(saved, form, { isNew: false, reset: () => setForm(saved) });
  // Another number may be kept from when it was typed in.
  const offered = [...new Set([...MINUTES.offered, saved.minutes])].sort((a, b) => a - b);
  return (
    <form
      className="app-form"
      onKeyDown={draft.onKeyDown}
      onSubmit={(event) => {
        event.preventDefault();
        void save(form).then((ok) => ok && setSaved(form));
      }}
    >
      <PageHead title={t("workbench.area.checks.name")} narrow={narrow} texts={texts} help={false}>
        {t("checks.lead")}
      </PageHead>
      {error && <Notice tone="bad">{t("monitoring.wrong")}</Notice>}
      <label className="app-field">
        <span>{t("checks.minutes")}</span>
        <select
          value={form.minutes}
          onChange={(event) => setForm({ minutes: Number(event.target.value) })}
        >
          {offered.map((minutes) => (
            <option key={minutes} value={minutes}>
              {everyText(minutes, t)}
            </option>
          ))}
        </select>
      </label>
      <Notice tone={form.minutes >= 60 ? "warn" : "info"}>
        {t("checks.late", { gap: gapText(form.minutes, texts.language) })}
      </Notice>
      <p className="app-quiet">{t("checks.minutes-hint")}</p>
      <SaveBar
        draft={draft}
        item={t("workbench.area.checks.name")}
        texts={barTexts(texts)}
        busy={busy}
      />
    </form>
  );
}
