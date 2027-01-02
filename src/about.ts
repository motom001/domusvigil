/** What the app says about itself, in "About" of the menu under the person's name and in "My account". */
import type { AboutApp, Texts } from "@basis-app/workbench";
import { repository } from "../package.json";
import { APP, shortVersion } from "../shared/app.ts";
import { manualStart } from "../shared/manual.ts";
import { version } from "./version.ts";

const source = `https://github.com/${repository}`;

export const about = ({ t, language }: Texts): AboutApp => ({
  name: APP.name,
  version: shortVersion(version),
  text: t("about.text"),
  licence: "Apache-2.0",
  source,
  manual: manualStart(language),
  releases: `${source}/releases`,
  support: APP.sponsor,
});
