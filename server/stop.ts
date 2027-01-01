/**
 * The end of the app. As the first process of a container it gets no default for SIGTERM: without this,
 * Docker waits ten seconds at every update and then kills it in the middle of its work.
 */
import { APP } from "../shared/app.ts";

/** Docker kills after ten seconds; better to say before that what hangs. */
const LIMIT = 8_000;

let finish: () => Promise<void> = async () => {};

/** What has to be finished before the process ends; until this is called, nothing. */
export const beforeStop = (work: () => Promise<void>) => {
  finish = work;
};

async function stop(signal: string) {
  const began = Date.now();
  console.log(`${APP.name} is stopping (${signal})`);
  setTimeout(() => {
    console.error(`${APP.name} could not finish its work within ${LIMIT / 1000} s and ends now`);
    process.exit(1);
  }, LIMIT);
  try {
    await finish();
  } catch (error) {
    console.error(`${APP.name} did not stop cleanly:`, error);
    process.exit(1);
  }
  console.log(`${APP.name} has stopped after ${((Date.now() - began) / 1000).toFixed(1)} s`);
  process.exit(0);
}

// Only once: a second Ctrl+C in a terminal ends it at once.
for (const signal of ["SIGTERM", "SIGINT"] as const) process.once(signal, () => void stop(signal));
