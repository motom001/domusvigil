/** The app as it runs for people: `npm run build`, then `npm start`. */
import {
  Startup,
  chain,
  listenEarly,
  nodeListener,
  parseTrust,
  siteFiles,
} from "@basis-app/server";
import { fileURLToPath } from "node:url";
import { APP } from "../shared/app.ts";
import { demo, port, publicUrl, trustProxy } from "./settings.ts";
import { startApp } from "./start.ts";
import { beforeStop } from "./stop.ts";
import { versionOfPage } from "./version.ts";

const { trust, error } = parseTrust(trustProxy);
if (error) console.warn(error);

const version = versionOfPage();
console.log(`${APP.name} ${version} is starting`);

// The port is open at once and shows "… is starting" until the app is ready.
const startup = new Startup({
  appName: APP.name,
  steps: [{ key: "database" }],
  onError: (e, step) => console.error(`The start stopped in step ${step}:`, e),
});
const early = await listenEarly(startup, { port, trust });
try {
  startup.step("database");
  const starting = startApp({ demo, version });
  beforeStop(async () => {
    // Running requests get their answer first, for at most three seconds.
    await early.close();
    const started = await starting.catch(() => null); // a failed start has said so already
    started?.app.rescue?.stop();
    await started?.app.monitor.stop();
    await started?.store.close();
  });
  const { app, signIn } = await starting;
  const page = siteFiles({ folder: fileURLToPath(new URL("../dist", import.meta.url)) });
  early.serve(nodeListener(chain(app.handler, page), { trust, onError: (e) => console.error(e) }));
  console.log(
    `${APP.name} is ready after ${process.uptime().toFixed(1)} s: ${publicUrl}\nSign in: ${signIn}`,
  );
} catch (e) {
  startup.fail(e);
  // The start page tells why for a while, then whatever runs the app may start it again.
  setTimeout(() => process.exit(1), 60_000);
}
