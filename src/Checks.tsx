/** Workbench, "Checks": how often DomusVigil looks at the home. */
import { useState } from "react";
import { Notice, SaveBar, useDraft } from "@basis-app/ui";
import { PageHead, type Texts } from "@basis-app/workbench";
import { type CheckChoice, MINUTES } from "../shared/watch.ts";
import { useSaving, useWatch } from "./home.ts";
import { barTexts } from "./parts.tsx";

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
  const fits =
    Number.isInteger(form.minutes) && form.minutes >= MINUTES.min && form.minutes <= MINUTES.max;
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
        title={t("workbench.area.checks.name")}
        narrow={narrow}
        texts={texts}
        help={false}
      />
      {error && <Notice tone="bad">{t("monitoring.wrong")}</Notice>}
      <label className="app-field">
        <span>{t("checks.minutes")}</span>
        <input
          type="number"
          min={MINUTES.min}
          max={MINUTES.max}
          required
          value={Number.isNaN(form.minutes) ? "" : form.minutes}
          onChange={(event) => setForm({ minutes: event.target.valueAsNumber })}
        />
        <small className="app-quiet">{t("checks.minutes-hint")}</small>
      </label>
      <SaveBar
        draft={draft}
        item={t("workbench.area.checks.name")}
        texts={barTexts(texts)}
        busy={busy}
        invalid={!fits}
      />
    </form>
  );
}
