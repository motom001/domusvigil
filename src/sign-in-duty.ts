/** What "Sign-in protection" asks of the person, loaded from the server. */
import { useCallback, useEffect, useState } from "react";
import { accountHref } from "../shared/account.ts";
import { DUTY, type SignInDuty } from "../shared/duty.ts";

export async function loadDuty(): Promise<SignInDuty | null> {
  const answer = await fetch(DUTY, { headers: { accept: "application/json" } }).catch(() => null);
  return answer?.ok ? ((await answer.json()) as SignInDuty) : null;
}

/** Loads again whenever `when` changes, for example after "My account" was closed. */
export function useDuty(when: unknown) {
  const [duty, setDuty] = useState<SignInDuty | null>(null);
  const load = useCallback(async () => setDuty(await loadDuty()), []);
  useEffect(() => {
    void load();
  }, [load, when]);
  return duty;
}

/** In "My account": a passkey is the easiest and serves as the second factor too, where it counts. */
export const setUpHref = ({ passkeyCounts }: SignInDuty) =>
  accountHref("security", passkeyCounts ? "passkeys" : "second-factor");
