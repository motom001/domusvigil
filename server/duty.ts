/**
 * Holds people to "Sign-in protection". The packages keep the requirement and say who still lacks it; the
 * app decides what stays closed until then: everything but setting it up, signing out and, for whoever
 * manages the protection, switching it off.
 */
import type { AdminAreas, Passkeys, SecondFactor, sessionOf } from "@basis-app/server";
import { PROTECTION } from "../shared/areas.ts";
import { REQUIREMENTS, type SignInDuty } from "../shared/duty.ts";

type Person = NonNullable<Awaited<ReturnType<typeof sessionOf>>>;

const trimmed = (pathname: string) => pathname.replace(/(?<=[^/])\/+$/u, "");

/** Open to somebody who still has to set it up. Everything that is not named here stays closed. */
const OPEN = [
  /^\/(?:signin|rescue|_basis)(?:\/|$)/u,
  /^\/signout$/u,
  /^\/account\/(?:passkeys|second-factor|notices)$/u,
  /^\/api\/(?:status|sign-in-duty|account)$/u,
  /^\/api\/account\/second-factor(?:\/|$)/u,
  /^\/api\/passkeys(?:\/(?!accounts(?:\/|$))|$)/u,
];

export function createDuty({
  passkeys,
  secondFactor,
  adminAreas,
}: {
  readonly passkeys: Passkeys;
  readonly secondFactor: SecondFactor;
  readonly adminAreas: AdminAreas;
}) {
  const manages = async ({ actor }: Person) => {
    const areas = await adminAreas.managedAreas(actor);
    return areas === null || (areas !== false && areas.includes(PROTECTION));
  };

  const owed = async ({
    account,
    session,
  }: Person): Promise<Pick<SignInDuty, "state" | "needs">> => {
    const passkey = await passkeys.state(account, session.createdAt);
    const factor = await secondFactor.state(account, session.createdAt);
    // Whoever needs both only hears of the passkey: it counts for both.
    if (passkey === "missing" || (passkey === "pending" && factor !== "missing"))
      return { state: passkey, needs: "passkey" };
    return { state: factor, needs: factor === "ok" ? null : "second-factor" };
  };

  return {
    /** For the page: what is asked of this person, and what they have. */
    async of(person: Person): Promise<SignInDuty> {
      return {
        ...(await owed(person)),
        passkey: await passkeys.fulfils(person.account.id),
        secondFactor: await secondFactor.enabled(person.account.id),
        passkeyCounts: passkeys.requirementRp() !== null,
        manages: await manages(person),
      };
    },

    /** Why this request is turned down; null lets it through. */
    async refuses(
      person: Person,
      method: string,
      pathname: string,
    ): Promise<"set-up-first" | "forbidden" | null> {
      const path = trimmed(pathname);
      // The packages let every admin change a requirement; here it takes the right for the area.
      if (
        method !== "GET" &&
        Object.values<string>(REQUIREMENTS).includes(path) &&
        !(await manages(person))
      )
        return "forbidden";
      if (OPEN.some((open) => open.test(path))) return null;
      return (await owed(person)).state === "missing" ? "set-up-first" : null;
    },
  };
}
