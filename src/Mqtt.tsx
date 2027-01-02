/** Workbench, "MQTT": give what DomusVigil knows to MQTT through CustosHome, and announce it in Home Assistant. */
import { useState } from "react";
import { Button, Disclosure, Notice, SaveBar, Switch, useDraft } from "@basis-app/ui";
import { PageHead, type Texts } from "@basis-app/workbench";
import { EXPIRE_MINUTES, type MqttChoice, type MqttState, SEND_MINUTES } from "../shared/mqtt.ts";
import { changed, send, useSaving, useTimes, useWatch } from "./home.ts";
import { barTexts, switchTexts } from "./parts.tsx";

interface Props {
  readonly texts: Texts;
  readonly narrow: boolean;
}

export function MqttPage({ texts, narrow }: Props) {
  const { t } = texts;
  const { data, failed } = useWatch<MqttState>("mqtt", true);
  if (!data)
    return failed ? (
      <Notice tone="bad">{t("status.failed")}</Notice>
    ) : (
      <p className="app-quiet">{t("status.loading")}</p>
    );
  return (
    <div className="app-form">
      <PageHead title={t("workbench.area.mqtt.name")} narrow={narrow} texts={texts} help={false}>
        {t("mqtt.lead")}
      </PageHead>
      <Now texts={texts} state={data} />
      <Choice texts={texts} saved={{ on: data.on, homeAssistant: data.homeAssistant }} />
      <How texts={texts} open={!data.on} />
    </div>
  );
}

/** Whether it arrives, and a way to try at once. */
function Now({ texts, state }: { readonly texts: Texts; readonly state: MqttState }) {
  const { t, language } = texts;
  const times = useTimes(language);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const { on, connected, at, count, trouble } = state;
  async function now() {
    setBusy(true);
    setError(false);
    try {
      await send("POST", "mqtt");
      changed();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  if (!connected) return <Notice tone="info">{t("mqtt.no-home")}</Notice>;
  if (!on && !trouble) return null;
  return (
    <>
      <div role="status">
        {trouble ? (
          <Notice tone="bad">
            {t(`mqtt.trouble.${trouble.why}`)} {t("mqtt.since", { when: times.at(trouble.since) })}
            {trouble.says && ` ${t("mqtt.says", { text: trouble.says })}`}
          </Notice>
        ) : at ? (
          <Notice tone="good">{t("mqtt.works", { when: times.ago(at), count })}</Notice>
        ) : (
          <Notice tone="info">{t("mqtt.starting")}</Notice>
        )}
      </div>
      {error && <Notice tone="bad">{t("monitoring.wrong")}</Notice>}
      <div>
        <Button busy={busy} onClick={() => void now()}>
          {t("mqtt.now")}
        </Button>
      </div>
    </>
  );
}

function Choice({ texts, saved: loaded }: { readonly texts: Texts; readonly saved: MqttChoice }) {
  const { t } = texts;
  const [saved, setSaved] = useState(loaded);
  const [form, setForm] = useState(loaded);
  const { busy, error, save } = useSaving("mqtt");
  const draft = useDraft(saved, form, { isNew: false, reset: () => setForm(saved) });
  return (
    <form
      className="app-form"
      onKeyDown={draft.onKeyDown}
      onSubmit={(event) => {
        event.preventDefault();
        void save(form).then((ok) => ok && setSaved(form));
      }}
    >
      {error && <Notice tone="bad">{t("monitoring.wrong")}</Notice>}
      <Switch
        label={t("mqtt.on")}
        hint={t("mqtt.on-hint", { minutes: SEND_MINUTES })}
        checked={form.on}
        onChange={(on) => setForm({ ...form, on })}
        texts={switchTexts(texts)}
      />
      {form.on && (
        <Switch
          label={t("mqtt.home-assistant")}
          hint={t("mqtt.home-assistant-hint", { minutes: EXPIRE_MINUTES })}
          checked={form.homeAssistant}
          onChange={(homeAssistant) => setForm({ ...form, homeAssistant })}
          texts={switchTexts(texts)}
        />
      )}
      <SaveBar
        draft={draft}
        item={t("workbench.area.mqtt.name")}
        texts={barTexts(texts)}
        busy={busy}
      />
    </form>
  );
}

function How({ texts: { t }, open: first }: { readonly texts: Texts; readonly open: boolean }) {
  const [open, setOpen] = useState(first);
  return (
    <div className="app-about">
      <Disclosure framed open={open} onToggle={() => setOpen(!open)} controls="app-mqtt-how">
        {t("mqtt.how")}
      </Disclosure>
      <ol id="app-mqtt-how" className="ba-disclosure-body" hidden={!open}>
        {[1, 2, 3].map((step) => (
          <li key={step}>{t(`mqtt.how-${String(step)}`)}</li>
        ))}
      </ol>
    </div>
  );
}
