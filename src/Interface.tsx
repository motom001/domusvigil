/** Workbench, "Reading interface": the one key with which another program may read what DomusVigil knows. */
import { useState } from "react";
import { Button, Notice, ask } from "@basis-app/ui";
import { PageHead, type Texts } from "@basis-app/workbench";
import type { InterfaceKey } from "../shared/mqtt.ts";
import { send, useTimes, useWatch } from "./home.ts";

export function InterfacePage({
  texts,
  narrow,
}: {
  readonly texts: Texts;
  readonly narrow: boolean;
}) {
  const { t, language } = texts;
  const times = useTimes(language);
  const { data, failed } = useWatch<InterfaceKey>("interface");
  /** What the last press of a button gave; the key itself is only here. */
  const [fresh, setFresh] = useState<InterfaceKey | null>(null);
  const [busy, setBusy] = useState<"POST" | "DELETE" | null>(null);
  const [error, setError] = useState(false);
  const state = fresh ?? data;
  if (!state)
    return failed ? (
      <Notice tone="bad">{t("status.failed")}</Notice>
    ) : (
      <p className="app-quiet">{t("status.loading")}</p>
    );
  const { made, key } = state;

  async function change(method: "POST" | "DELETE") {
    const what = method === "POST" ? "renew" : "remove";
    if (made) {
      const sure = await ask({
        title: t(`interface.${what}-ask`),
        text: t("interface.stops"),
        yes: t(`interface.${what}`),
        danger: true,
      });
      if (!sure) return;
    }
    setBusy(method);
    setError(false);
    try {
      setFresh(await send<InterfaceKey>(method, "interface"));
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="app-form">
      <PageHead
        title={t("workbench.area.interface.name")}
        narrow={narrow}
        texts={texts}
        help={false}
      >
        {t("interface.lead")}
      </PageHead>
      {error && <Notice tone="bad">{t("monitoring.wrong")}</Notice>}
      <p role="status">
        {made ? t("interface.made", { when: times.at(made) }) : t("interface.none")}
      </p>
      {key && (
        <>
          <Notice tone="warn">{t("interface.once")}</Notice>
          <Copied label={t("interface.key")} value={key} texts={texts} />
        </>
      )}
      <div className="app-tags">
        <Button
          kind={made ? "secondary" : "primary"}
          busy={busy === "POST"}
          onClick={() => void change("POST")}
        >
          {t(made ? "interface.renew" : "interface.create")}
        </Button>
        {made && (
          <Button busy={busy === "DELETE"} onClick={() => void change("DELETE")}>
            {t("interface.remove")}
          </Button>
        )}
      </div>
      <h2 className="app-title">{t("interface.where")}</h2>
      <Copied label={t("interface.mcp")} value={`${location.origin}/mcp`} texts={texts} />
      <Copied
        label={t("interface.rest")}
        value={`${location.origin}/rest/v1/faults`}
        texts={texts}
      />
      <p className="app-quiet">{t("interface.rest-hint")}</p>
    </div>
  );
}

/** A value to take along. Without https the browser has no clipboard: then there is no button. */
function Copied({
  label,
  value,
  texts: { t },
}: {
  readonly label: string;
  readonly value: string;
  readonly texts: Texts;
}) {
  const [copied, setCopied] = useState("");
  return (
    <>
      <label className="app-field">
        <span>{label}</span>
        <input readOnly value={value} onFocus={(event) => event.target.select()} />
      </label>
      {navigator.clipboard && (
        <div>
          <Button
            aria-label={`${t("interface.copy")}: ${label}`}
            onClick={() =>
              void navigator.clipboard.writeText(value).then(
                () => setCopied(value),
                () => setCopied(""),
              )
            }
          >
            {t(copied === value ? "interface.copied" : "interface.copy")}
          </Button>
        </div>
      )}
    </>
  );
}
