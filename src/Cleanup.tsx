/** Removes images no container uses: the window to choose them, and how it went. */
import { useState } from "react";
import {
  Button,
  CheckField,
  DIALOG_TEXTS_DE,
  DIALOG_TEXTS_EN,
  Dialog,
  Notice,
} from "@basis-app/ui";
import type { Texts } from "@basis-app/workbench";
import {
  CLEANUP_MAX,
  type CleanupPlan,
  type CleanupRun,
  type UnusedImage,
} from "../shared/watch.ts";
import { type Times, changed, send, useWatch } from "./home.ts";
import { Tool, WhyFailed } from "./Update.tsx";

/** 235600000 → "236 MB", as Docker counts: 1 GB are 1000 MB. */
export function sizeText(bytes: number, language: string): string {
  const [value, unit, digits] = bytes >= 1e9 ? [bytes / 1e9, "GB", 1] : [bytes / 1e6, "MB", 0];
  return `${value.toLocaleString(language, { maximumFractionDigits: digits })} ${unit}`;
}
const sizeOf = (images: readonly UnusedImage[]) => images.reduce((sum, { size }) => sum + size, 0);

export function CleanupDialog({
  id,
  texts,
  onClose,
}: {
  /** The value that counts the images. */
  readonly id: string;
  readonly texts: Texts;
  readonly onClose: () => void;
}) {
  const { t, language } = texts;
  const { data: plan, failed } = useWatch<CleanupPlan>(`cleanup-plans/${id}`);
  /** What a person changed; until then everything without a tag is chosen. */
  const [changes, setChanges] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const images = plan?.images ?? [];
  const isChosen = ({ id: image, tags, stays }: UnusedImage) =>
    !stays && (changes.get(image) ?? tags.length === 0);
  const choose = (some: readonly UnusedImage[], on: boolean) => {
    setChanges(new Map([...changes, ...some.map((one) => [one.id, on] as const)]));
    // The word given was about another choice.
    setReady(false);
  };
  const chosen = images.filter(isChosen);
  const nameless = images.filter(({ tags }) => !tags.length);
  const named = images.filter(({ tags }) => tags.length);
  const names = [...new Set(nameless.map(({ name }) => name))].sort((a, b) => a.localeCompare(b));
  const may = plan && !plan.block && images.length > 0;

  const start = async () => {
    setBusy(true);
    try {
      const body = { images: chosen.map(({ id: image, tags }) => ({ id: image, tags })) };
      await send("POST", `cleanups/${id}`, body);
      changed();
      onClose();
    } catch (e) {
      const notNow = e instanceof Error && e.message === "not-now";
      setError(t(notNow ? "cleanup.not-now" : "part.failed"));
      setBusy(false);
    }
  };
  const list = (some: readonly UnusedImage[]) => (
    <ul className="app-images">
      {some.map((one) => (
        <li key={one.id}>
          <CheckField
            label={`${one.tags.join(", ") || one.id.slice(0, 12)} (${detailOf(one, texts)})`}
            {...(one.stays ? { hint: t("cleanup.stays") } : {})}
          >
            <input
              type="checkbox"
              checked={isChosen(one)}
              disabled={one.stays === true}
              onChange={(event) => choose([one], event.target.checked)}
            />
          </CheckField>
        </li>
      ))}
    </ul>
  );
  return (
    <Dialog
      title={t("cleanup.title")}
      intro={may && t("cleanup.intro")}
      onClose={onClose}
      texts={language.startsWith("de") ? DIALOG_TEXTS_DE : DIALOG_TEXTS_EN}
      actions={
        <>
          <Button onClick={onClose}>{t(may ? "update.cancel" : "update.close")}</Button>
          {may && (
            <Button
              kind="danger"
              disabled={!ready || !chosen.length}
              busy={busy}
              onClick={() => void start()}
            >
              {t("cleanup.start", { count: chosen.length })}
            </Button>
          )}
        </>
      }
    >
      <div className="app-update">
        {error && <Notice tone="bad">{error}</Notice>}
        {failed && <Notice tone="bad">{t("cleanup.no-plan")}</Notice>}
        {!plan && !failed && <p className="app-quiet">{t("cleanup.looking")}</p>}
        {plan?.block && (
          <Notice tone="warn">
            <p>{t(plan.block === "busy" ? "cleanup.block-busy" : `update.block-${plan.block}`)}</p>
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
        {plan && !plan.block && !images.length && <Notice tone="info">{t("cleanup.none")}</Notice>}
        {may && (
          <>
            {nameless.length > 0 && (
              <section>
                <h3 className="app-title">{t("cleanup.nameless")}</h3>
                <p className="app-quiet">{t("cleanup.nameless-hint")}</p>
                <ul className="app-images">
                  {names.map((name) => {
                    const same = nameless.filter((one) => one.name === name);
                    const on = same.filter(isChosen).length;
                    const size = sizeText(sizeOf(same), language);
                    return (
                      <li key={name}>
                        <CheckField
                          label={name || t("cleanup.unknown")}
                          hint={t("cleanup.group", { count: same.length, size })}
                        >
                          <input
                            type="checkbox"
                            checked={on === same.length}
                            ref={(box) => {
                              if (box) box.indeterminate = on > 0 && on < same.length;
                            }}
                            onChange={(event) => choose(same, event.target.checked)}
                          />
                        </CheckField>
                        {same.length > 1 && (
                          <details className="app-images">
                            <summary>{t("cleanup.single")}</summary>
                            {list(same)}
                          </details>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
            {named.length > 0 && (
              <section>
                <h3 className="app-title">{t("cleanup.named")}</h3>
                <p className="app-quiet">{t("cleanup.named-hint")}</p>
                {list(named)}
              </section>
            )}
            <Notice tone="warn">
              <p>
                <strong>
                  {t("cleanup.sum", {
                    count: chosen.length,
                    size: sizeText(sizeOf(chosen), language),
                  })}
                </strong>{" "}
                {t("cleanup.less")}
              </p>
              <p>{t("cleanup.for-good")}</p>
              <p>
                {t("cleanup.asks", { count: Math.max(1, Math.ceil(chosen.length / CLEANUP_MAX)) })}
              </p>
            </Notice>
            <CheckField label={t("cleanup.ready")}>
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

/** "20.12.2026, 236 MB" */
function detailOf({ created, size }: UnusedImage, { t, language }: Texts): string {
  const at = created === null ? NaN : Date.parse(created);
  const words = sizeText(size, language);
  if (Number.isNaN(at)) return words;
  const when = new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(at);
  return t("cleanup.one", { when, size: words });
}

/** A removal as it stands. */
export function CleanupProgress({
  run,
  texts: { t, language },
  times,
  manages,
}: {
  readonly run: CleanupRun;
  readonly texts: Texts;
  readonly times: Times;
  readonly manages: boolean;
}) {
  const [error, setError] = useState(false);
  const seen = async () => {
    try {
      await send("PUT", `cleanups/${run.id}`, { next: "seen" });
      setError(false);
    } catch {
      setError(true);
    }
    changed();
  };
  const { removed, kept, failed } = run;
  const isGood = !failed && !kept.some(({ why }) => why !== "gone");
  return (
    <section className="app-update" aria-label={t("cleanup.title")}>
      <p>
        <strong>{t(run.to ? "cleanup.title" : "cleanup.runs", { count: run.chosen })}</strong>{" "}
        <span className="app-quiet">
          {t("update.by", { by: run.by, when: times.at(run.from) })}
        </span>
      </p>
      {error && <Notice tone="bad">{t("part.failed")}</Notice>}
      <div role="status">
        {run.to ? (
          <Notice tone={isGood ? "good" : "warn"}>
            <p>
              {removed
                ? t("cleanup.done", { count: removed, size: sizeText(run.size, language) })
                : t("cleanup.done-none")}{" "}
              {removed > 0 && t("cleanup.less")}
            </p>
            {failed && <WhyFailed failed={failed} t={t} />}
          </Notice>
        ) : (
          <Notice tone="info">
            <p>{t(run.asked ? "update.asked" : "cleanup.working")}</p>
            {run.asked && run.url && manages && (
              <p>
                <a href={run.url} target="_blank" rel="noreferrer">
                  {t("update.answer")} <span aria-hidden="true">↗</span>
                </a>
              </p>
            )}
            {removed > 0 && <p>{t("cleanup.so-far", { count: removed, total: run.chosen })}</p>}
          </Notice>
        )}
      </div>
      {kept.length > 0 && (
        <details>
          <summary>{t("cleanup.kept", { count: kept.length })}</summary>
          <ul className="app-affected">
            {kept.map(({ name, why, says }) => (
              <li key={name}>
                {name}{" "}
                <span className="app-quiet">{t(`cleanup.why-${why}`, { says: says ?? "" })}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {manages && run.to && (
        <div className="app-actions">
          <Button onClick={() => void seen()}>{t("update.seen")}</Button>
        </div>
      )}
    </section>
  );
}
