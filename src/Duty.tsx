/** Instead of the app, while "Sign-in protection" asks for something the person has not set up yet. */
import { useState } from "react";
import { Button, Notice } from "@basis-app/ui";
import { createTexts } from "@basis-app/workbench";
import { REQUIREMENTS, type SignInDuty } from "../shared/duty.ts";
import { TEXTS } from "../shared/texts.ts";
import { signOut } from "./sign-out.ts";

export function DutyPage({
  duty,
  language,
  reload = () => window.location.reload(),
}: {
  readonly duty: SignInDuty & { readonly needs: NonNullable<SignInDuty["needs"]> };
  readonly language: string;
  readonly reload?: () => void;
}) {
  const { t } = createTexts(language, TEXTS);
  const [failed, setFailed] = useState(false);

  /** Both requirements, so that the next page is the app and not this one again. */
  const release = async () => {
    for (const api of Object.values(REQUIREMENTS)) {
      const answer = await fetch(api, {
        method: "PUT",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ admin: false }),
      }).catch(() => null);
      if (answer?.ok) continue;
      const body = (await answer?.json().catch(() => null)) as {
        code?: string;
        error?: string;
      } | null;
      if (body?.code === "not-fresh" || body?.error === "not-fresh")
        window.location.assign(
          `/signin/fresh?next=${encodeURIComponent(window.location.pathname)}`,
        );
      else setFailed(true);
      return;
    }
    reload();
  };

  return (
    <main className="app-duty">
      <h1>{t("duty.title")}</h1>
      <p>{t(`duty.${duty.needs}${duty.passkeyCounts ? "" : ".no-address"}`)}</p>
      <p className="app-actions">
        {duty.passkeyCounts && (
          <a className="ba-button ba-button--primary" href="/account/passkeys">
            {t("duty.add-passkey")}
          </a>
        )}
        {duty.needs === "second-factor" && (
          <a
            className={`ba-button${duty.passkeyCounts ? "" : " ba-button--primary"}`}
            href="/account/second-factor"
          >
            {t("duty.add-app")}
          </a>
        )}
        <Button onClick={reload}>{t("duty.done")}</Button>
      </p>
      {failed && <Notice tone="bad">{t("duty.release-failed")}</Notice>}
      {!duty.manages && <p className="app-quiet">{t("duty.ask")}</p>}
      <p className="app-actions">
        {duty.manages && (
          <Button small onClick={() => void release()}>
            {t("duty.release")}
          </Button>
        )}
        <Button small onClick={() => void signOut()}>
          {t("duty.sign-out")}
        </Button>
      </p>
    </main>
  );
}
