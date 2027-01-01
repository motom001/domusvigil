/**
 * One yes for everything: what DomusVigil is about to change is handed in at CustosHome as a plan, before it
 * begins. The plan allows exactly these calls. A CustosHome without plans for API keys asks before each call.
 */
import type { Logger } from "@basis-app/workbench/server";
import { HomeError } from "./custoshome.ts";
import type { Hands, PlanStep } from "./hands.ts";
import type { Source } from "./home.ts";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
/** CustosHome keeps a question open for 10 minutes and holds a call for 40 seconds: end before it asks anew. */
export const ANSWER_MS = 9 * MINUTE;
const SILENT_MS = 10 * MINUTE;
/** CustosHome takes no longer purpose. */
const PURPOSE_MAX = 200;

export type Language = "en" | "de";
export const languageOf = (language: string): Language => (language.startsWith("de") ? "de" : "en");

/** What the person reads in CustosHome. */
export const WORDS = {
  en: {
    update: (name: string, to: string) => `Update ${name} to ${to || "the newest version"}`,
    back: "only if the new version does not run",
    clean: "only if the new version runs",
    remove: (count: number, size: string, names: string) =>
      `Remove ${String(count)} unused ${count === 1 ? "image" : "images"}, ${size}: ${names}`,
  },
  de: {
    update: (name: string, to: string) =>
      `${name} auf ${to || "die neueste Version"} aktualisieren`,
    back: "nur wenn die neue Version nicht läuft",
    clean: "nur wenn die neue Version läuft",
    remove: (count: number, size: string, names: string) =>
      `${String(count)} ${count === 1 ? "ungenutztes Image" : "ungenutzte Images"} löschen, ${size}: ${names}`,
  },
} as const;

const cut = (text: string) => {
  const chars = [...text];
  return chars.length > PURPOSE_MAX ? `${chars.slice(0, PURPOSE_MAX - 1).join("")}…` : text;
};

export type Agreed =
  | { readonly is: "open"; readonly id: string }
  /** No plan is possible, so CustosHome asks before each call. */
  | { readonly is: "none" }
  | { readonly is: "denied" | "unanswered" };

/** Hands in a plan and waits for the answer. Asked again with the same steps, it is the same question. */
export async function agree(options: {
  readonly hands: Hands;
  readonly docker: Source;
  readonly purpose: string;
  readonly steps: readonly PlanStep[];
  /** It was handed in before DomusVigil was started anew. */
  readonly id?: string | undefined;
  readonly logger: Logger;
  readonly clock: () => number;
  readonly sleep: (ms: number) => Promise<void>;
  /** The question is there; the id as soon as CustosHome gives one. */
  readonly asked: (at: { readonly id?: string; readonly url?: string }) => Promise<void>;
}): Promise<Agreed> {
  const { hands, docker, steps, logger, clock, sleep, asked } = options;
  const purpose = cut(options.purpose);
  let { id } = options;
  const from = clock();
  let silentSince: number | null = null;
  // CustosHome holds the call while it asks, so the page says so before the answer.
  await asked({ ...(id ? { id } : {}) });
  for (;;) {
    let said;
    try {
      said = await (id ? hands.planState(id) : hands.propose(docker, purpose, steps));
      silentSince = null;
    } catch (error) {
      if (!(error instanceof HomeError) || error.why === "refused") throw error;
      silentSince ??= clock();
      if (clock() - silentSince > SILENT_MS) throw error;
      await sleep(5 * SECOND);
      continue;
    }
    if (said.is === "open" || said.is === "denied") return said;
    if (said.is === "over") return { is: "unanswered" };
    if (said.is === "refused") {
      logger.warn("CustosHome takes no plan for this, so it asks before each step", {
        purpose,
        says: said.says,
      });
      return { is: "none" };
    }
    id = said.id;
    await asked({ id, ...(said.url ? { url: said.url } : {}) });
    if (clock() - from > ANSWER_MS) return { is: "unanswered" };
    await sleep(SECOND);
  }
}
