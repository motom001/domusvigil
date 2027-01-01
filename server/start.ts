/** Opens the data folder and starts the app with it; for `main.ts` and for `npm run dev`. */
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { loadServerKey, sqliteStore } from "@basis-app/server";
import { syncDebug } from "@basis-app/workbench/server";
import { APP } from "../shared/app.ts";
import { createApp } from "./app.ts";
import { adminEmail, dataDir, publicUrl } from "./settings.ts";

export async function startApp(options: { readonly demo: boolean; readonly version?: string }) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const store = sqliteStore({ path: join(dataDir, "app.db") });
  const key = loadServerKey(join(dataDir, "server.key"));
  const app = createApp({
    store,
    key,
    publicUrl,
    rescueFile: join(dataDir, "RESCUE"),
    ...options,
  });
  // The page of the log begins anew with every start, so it says why there is nothing before this.
  app.log
    .module("system")
    .info(
      `${APP.name}${options.version ? ` ${options.version}` : ""} started; earlier lines are in the log of the container`,
    );
  // A debug mode that was switched on goes on after a start.
  await syncDebug(store.settings, app.log, undefined);
  const password = randomBytes(12).toString("base64url");
  const signIn = (await app.firstAccount(adminEmail, password))
    ? `${adminEmail} / ${password} (shown only now)`
    : "with your account";
  app.monitor.start();
  app.rescue?.start();
  return { app, signIn, store };
}
