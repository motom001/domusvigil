/** Workbench, "Sign-in protection": whom a second factor or a passkey is required of, and the way back in. */
import { Notice, SectionTitle } from "@basis-app/ui";
import { PageHead, SignInProtection, type Texts } from "@basis-app/workbench";
import { repository } from "../package.json";
import { areas } from "../shared/areas.ts";
import { REQUIREMENTS } from "../shared/duty.ts";
import { setUpHref, useDuty } from "./sign-in-duty.ts";

const MANUAL = {
  de: "docs/manual/problems.de.md#kein-admin-kann-sich-mehr-anmelden",
  en: "docs/manual/problems.md#no-admin-can-sign-in-any-more",
};

export function ProtectionPage({
  texts,
  narrow,
  when,
}: {
  readonly texts: Texts;
  readonly narrow: boolean;
  /** Changes when what the person has may have changed. */
  readonly when: unknown;
}) {
  const { t } = texts;
  const own = useDuty(when);
  const manual = MANUAL[texts.language.startsWith("de") ? "de" : "en"];
  return (
    <div className="ba-users-page app-protection">
      <PageHead
        title={t("workbench.area.sign-in-protection.name")}
        narrow={narrow}
        texts={texts}
        help={false}
      />
      {own && !own.passkey && (own.passkeyCounts || !own.secondFactor) && (
        <Notice tone="info">
          {t(own.secondFactor ? "protection.own-no-passkey" : "protection.own-none")}{" "}
          <a href={setUpHref(own)}>{t("protection.own-set-up")}</a>
        </Notice>
      )}
      <SignInProtection
        texts={texts}
        api={REQUIREMENTS["second-factor"]}
        passkeysApi={REQUIREMENTS.passkey}
      />
      <section>
        <SectionTitle>{t("protection.back")}</SectionTitle>
        <ul>
          <li>
            {t("protection.back-person")}{" "}
            <a href={areas.href("users")}>{t("workbench.area.users.name")}</a>
          </li>
          <li>
            {t("protection.back-admin")}{" "}
            <a
              href={`https://github.com/${repository}/blob/main/${manual}`}
              target="_blank"
              rel="noreferrer"
            >
              {t("protection.back-manual")}
            </a>
          </li>
        </ul>
      </section>
    </div>
  );
}
