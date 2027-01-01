/** Updates a container: the window with everything to know before, and how it goes on, step by step. */
import { useState } from "react";
import {
  Button,
  CheckField,
  DIALOG_TEXTS_DE,
  DIALOG_TEXTS_EN,
  Dialog,
  DialogStep,
  type DialogStepState,
  DialogSteps,
  Field,
  Notice,
} from "@basis-app/ui";
import type { Texts } from "@basis-app/workbench";
import {
  BACKUP_DAYS,
  type UpdatePlan,
  type UpdateRun,
  type UpdateStep,
  type VersionRow,
} from "../shared/watch.ts";
import { type Times, changed, send, useWatch } from "./home.ts";

const DAY = 24 * 3_600_000;
/** `v2.1.0` → "2": another one may bring bigger changes. */
const firstNumber = (version: string) => /\d+/u.exec(version)?.[0];

export function UpdateDialog({
  row,
  texts,
  times,
  onClose,
}: {
  readonly row: VersionRow;
  readonly texts: Texts;
  readonly times: Times;
  readonly onClose: () => void;
}) {
  const { t, language } = texts;
  const id = row.container ?? "";
  const { data: plan, failed } = useWatch<UpdatePlan>(`update-plans/${id}`);
  const [chosen, setChosen] = useState<string>();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const target = plan?.choices.find((one) => one.tag === chosen) ?? plan?.choices[0];
  const may = plan && !plan.block && target;

  const start = async () => {
    if (!target) return;
    setBusy(true);
    try {
      await send("POST", `updates/${id}`, { tag: target.tag });
      changed();
      onClose();
    } catch (e) {
      const notNow = e instanceof Error && e.message === "not-now";
      setError(t(notNow ? "update.not-now" : "part.failed"));
      setBusy(false);
    }
  };
  return (
    <Dialog
      title={t("update.title", { name: plan?.name ?? row.name })}
      intro={plan && !plan.block && t("update.intro")}
      onClose={onClose}
      texts={language.startsWith("de") ? DIALOG_TEXTS_DE : DIALOG_TEXTS_EN}
      actions={
        <>
          <Button onClick={onClose}>{t(may ? "update.cancel" : "update.close")}</Button>
          {may && (
            <Button kind="primary" disabled={!ready} busy={busy} onClick={() => void start()}>
              {t("version.update")}
            </Button>
          )}
        </>
      }
    >
      <div className="app-update">
        {error && <Notice tone="bad">{error}</Notice>}
        {failed && <Notice tone="bad">{t("update.no-plan")}</Notice>}
        {!plan && !failed && <p className="app-quiet">{t("update.looking")}</p>}
        {plan?.block && (
          <Notice tone="warn">
            <p>{t(`update.block-${plan.block}`)}</p>
            {plan.missing.length > 0 && (
              <ul>
                {plan.missing.map((tool) => (
                  <li key={tool}>
                    <Tool tool={tool} t={t} />
                  </li>
                ))}
              </ul>
            )}
          </Notice>
        )}
        {plan && !plan.block && !target && <Notice tone="info">{t("update.nothing")}</Notice>}
        {may && (
          <>
            {plan.moving === null ? (
              <Field label={t("update.to")} hint={t("update.from", { version: plan.before })}>
                <select value={target.tag} onChange={(event) => setChosen(event.target.value)}>
                  {plan.choices.map((one, i) => (
                    <option key={one.tag} value={one.tag}>
                      {i === 0 ? t("update.newest", { version: one.name }) : one.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <div>
                <p>
                  <strong>
                    {t("update.from-to", {
                      from: plan.before || t("update.unnamed-now"),
                      to: target.name || t("update.unnamed"),
                    })}
                  </strong>
                </p>
                <p className="app-quiet">{t("update.moving", { tag: plan.moving })}</p>
              </div>
            )}
            <section>
              <h3 className="app-title">{t("update.know")}</h3>
              <ul>
                {plan.link && (
                  <li>
                    <a href={plan.link} target="_blank" rel="noreferrer">
                      {t("update.read")}
                    </a>
                    {target !== plan.choices[0] && ` ${t("update.read-newest")}`}
                  </li>
                )}
                {target.name &&
                  plan.before &&
                  firstNumber(target.name) !== firstNumber(plan.before) && (
                    <li>{t("update.big")}</li>
                  )}
                <li>{t("update.down")}</li>
                {plan.dns && <li>{t("update.dns")}</li>}
                {plan.siblings.length > 0 && (
                  <li>{t("update.siblings", { names: plan.siblings.join(", ") })}</li>
                )}
                {plan.compose && (
                  <li>
                    {t(`update.compose-${plan.compose.how}`, { file: plan.compose.file ?? "" })}
                  </li>
                )}
                <li>{t("update.back")}</li>
                <li>
                  {t(plan.once ? "update.asks-once" : "update.asks")}{" "}
                  {plan.once && plan.compose?.how === "edit" && t("update.asks-file")}
                </li>
              </ul>
            </section>
            <Notice tone="warn">
              <p>{t("update.backup")}</p>
              {plan.lastBackup !== undefined && (
                <LastBackup at={plan.lastBackup} t={t} times={times} />
              )}
            </Notice>
            <CheckField label={t("update.ready")}>
              <input
                type="checkbox"
                checked={ready}
                onChange={(event) => setReady(event.target.checked)}
              />
            </CheckField>
          </>
        )}
      </div>
    </Dialog>
  );
}

const NAMED = [
  "docker.images.pull",
  "docker.containers.replace",
  "docker.containers.restore",
  "docker.containers.forget",
  "docker.updates.list",
  "docker.images.list",
  "docker.images.remove",
];

/** A tool as the rights of CustosHome name it, with its id. */
export const Tool = ({ tool, t }: { readonly tool: string; readonly t: Texts["t"] }) => (
  <>
    {NAMED.includes(tool) && `${t(`update.tool-${tool}`)} `}
    <code>{tool}</code>
  </>
);

function LastBackup({
  at,
  t,
  times,
}: {
  readonly at: string | null;
  readonly t: Texts["t"];
  readonly times: Times;
}) {
  if (at === null) return <p>{t("update.backup-never")}</p>;
  const days = Math.floor((Date.now() - Date.parse(at)) / DAY);
  return (
    <p>
      <strong>{t("update.backup-last", { when: times.ago(at) })}</strong>
      {days >= BACKUP_DAYS && ` ${t("update.backup-old", { count: days })}`}
    </p>
  );
}

const STATE: Readonly<Record<UpdateStep["state"], DialogStepState>> = {
  asked: "ask",
  running: "running",
  done: "done",
  failed: "failed",
};
const TONE = { done: "good", unchanged: "warn", back: "warn", open: "warn" } as const;

/** One update as it stands, and what a person can decide. */
export function UpdateProgress({
  run,
  texts: { t },
  times,
  manages,
}: {
  readonly run: UpdateRun;
  readonly texts: Texts;
  readonly times: Times;
  readonly manages: boolean;
}) {
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const decide = async (next: "check" | "forget" | "restore" | "seen") => {
    setBusy(true);
    try {
      await send("PUT", `updates/${run.id}`, { next });
      setError(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
    changed();
  };
  const to = run.after || t("update.unnamed");
  // What did not happen needs no line, so the steps to come are named only while it runs.
  const coming = run.to
    ? []
    : (["pull", "replace", "check", "forget"] as const).filter(
        (what) =>
          !run.steps.some((step) => step.what === what || step.what === "restore") &&
          run.steps.length > 0,
      );
  return (
    <section className="app-update" aria-label={t("update.title", { name: run.name })}>
      <h2 className="app-title">
        {t(run.to ? "update.was" : "update.runs", { name: run.name, version: to })}
      </h2>
      <p className="app-quiet">{t("update.by", { by: run.by, when: times.at(run.from) })}</p>
      {error && <Notice tone="bad">{t("part.failed")}</Notice>}
      <div role="status">
        {run.end && <Notice tone={TONE[run.end]}>{t(`update.end-${run.end}`)}</Notice>}
      </div>
      <DialogSteps label={t("update.steps")}>
        {run.steps.map((step) => (
          <DialogStep
            key={step.what}
            state={STATE[step.state]}
            title={t(`update.step-${step.what}`)}
            stateLabel={t(`update.state-${step.state}`)}
          >
            <StepMore step={step} manages={manages} t={t} />
          </DialogStep>
        ))}
        {coming.map((what) => (
          <DialogStep
            key={what}
            state="waiting"
            title={t(`update.step-${what}`)}
            stateLabel={t("update.state-waiting")}
          />
        ))}
      </DialogSteps>
      {run.byHand && (
        <Notice tone="warn">
          <p>{t("update.hand")}</p>
          {run.byHand.file && (
            <p>
              <code>{run.byHand.file}</code>
            </p>
          )}
          <p>
            {t("update.hand-line", { old: run.byHand.old })} <code>{run.byHand.new}</code>
          </p>
        </Notice>
      )}
      {manages && run.end === "open" && (
        <div className="app-actions">
          <Button disabled={busy} onClick={() => void decide("check")}>
            {t("update.check-again")}
          </Button>
          <Button disabled={busy} onClick={() => void decide("forget")}>
            {t("update.keep")}
          </Button>
          <Button disabled={busy} onClick={() => void decide("restore")}>
            {t("update.restore")}
          </Button>
        </div>
      )}
      {manages && run.to && run.end !== "open" && (
        <div className="app-actions">
          <Button disabled={busy} onClick={() => void decide("seen")}>
            {t(run.byHand ? "update.seen-hand" : "update.seen")}
          </Button>
        </div>
      )}
    </section>
  );
}

/** Below a step: what it waits for, how far it is, or why it failed. */
function StepMore({
  step,
  manages,
  t,
}: {
  readonly step: UpdateStep;
  readonly manages: boolean;
  readonly t: Texts["t"];
}) {
  const { what, state, url, count, total } = step;
  if (state === "asked")
    return (
      <>
        <p>{t("update.asked")}</p>
        {url && manages && (
          <p>
            <a href={url} target="_blank" rel="noreferrer">
              {t("update.answer")} <span aria-hidden="true">↗</span>
            </a>
          </p>
        )}
      </>
    );
  if (state === "running" && count !== undefined && total !== undefined)
    return <p>{t("update.layers", { count, total })}</p>;
  if (state === "running" && what === "check") return <p>{t("update.checking")}</p>;
  return state === "failed" ? <WhyFailed failed={step} t={t} /> : null;
}

export function WhyFailed({
  failed: { why, says, tool },
  t,
}: {
  readonly failed: Pick<UpdateStep, "why" | "says" | "tool">;
  readonly t: Texts["t"];
}) {
  if (!why) return null;
  if (why === "forbidden" && tool)
    return (
      <>
        <p>
          {t("update.why-forbidden")} <Tool tool={tool} t={t} />
        </p>
        {says && (
          <>
            <p>{t("update.locked")}</p>
            <p>{t("update.why-said", { says })}</p>
          </>
        )}
      </>
    );
  return (
    <p>{says ? t("update.why-said", { says }) : t(`update.why-${says === "" ? "none" : why}`)}</p>
  );
}
