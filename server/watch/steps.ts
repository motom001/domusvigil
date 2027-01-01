/** Writes down a check while it runs, step by step; the page reads it again and again. */
import type { CheckRun, CheckStep, Failure } from "../../shared/watch.ts";

export function stepsOf(iso: () => string) {
  const steps: CheckStep[] = [];
  const from = iso();
  let to: string | undefined;
  let failure: Failure | undefined;
  return {
    /** A new step, or news of the one that is there already; what is over stands in the order it ended. */
    tell(what: CheckStep["what"], news: Partial<CheckStep> = {}) {
      const place = what === "silent" ? -1 : steps.findIndex((s) => s.what === what);
      if (place >= 0) steps.splice(place, 1);
      steps.push({ at: iso(), what, state: "waiting", ...news });
    },
    fail(why: Failure) {
      failure = why;
    },
    finish() {
      to = iso();
      // What was still open when the check ended gets no answer any more.
      for (const [i, step] of steps.entries())
        if (step.state === "waiting") steps[i] = { ...step, state: "none" };
    },
    read: (): CheckRun => ({
      from,
      ...(to ? { to } : {}),
      ...(failure ? { failure } : {}),
      // What is still open comes last.
      steps: [
        ...steps.filter((step) => step.state !== "waiting"),
        ...steps.filter((step) => step.state === "waiting"),
      ],
    }),
  };
}
export type Steps = ReturnType<typeof stepsOf>;
