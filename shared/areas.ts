/**
 * The areas of the Workbench, where the app is run. Browser and server read the same list. An area of the
 * app's own goes here too, with its texts and content;
 * what people do every day belongs into the work area (`work.ts`).
 */
import {
  createAreaList,
  DESIGNS_AREA,
  LANGUAGES_AREA,
  REGION_AREA,
  USERS_AREA,
} from "@basis-app/workbench";

export const areas = createAreaList({
  groups: ["watch", "accounts", "settings", "maintenance"],
  groupIcons: { watch: "eye" },
  areas: [
    { path: "monitoring", group: "watch", middle: true },
    { path: "connection", group: "watch" },
    USERS_AREA,
    REGION_AREA,
    LANGUAGES_AREA,
    DESIGNS_AREA,
    { path: "log", group: "maintenance", middle: true },
    { path: "errors", group: "maintenance", middle: true, counter: "errors" },
    { path: "versions", group: "maintenance" },
  ],
});
