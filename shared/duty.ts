/** What "Sign-in protection" asks of the signed-in person, as `GET /api/sign-in-duty` says it. */
export const DUTY = "/api/sign-in-duty";

export interface SignInDuty {
  /** `missing`: nothing opens before it is set up; `pending`: signed in since before, set up by the next sign-in. */
  readonly state: "ok" | "pending" | "missing";
  /** What is still to be set up; a passkey serves as the second factor too. */
  readonly needs: "passkey" | "second-factor" | null;
  readonly passkey: boolean;
  readonly secondFactor: boolean;
  /** A passkey counts only with a fixed address that starts with https://. */
  readonly passkeyCounts: boolean;
  /** May switch the requirement off, so nobody who manages it is shut out by it. */
  readonly manages: boolean;
}

/** The requirements per role, kept by the packages. */
export const REQUIREMENTS = {
  passkey: "/api/passkeys/requirement",
  "second-factor": "/api/account/second-factor/requirement",
} as const;
