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
  SIGN_IN_PROTECTION_AREA,
  USERS_AREA,
} from "@basis-app/workbench";

export const areas = createAreaList({
  groups: ["watch", "accounts", "settings", "maintenance"],
  groupIcons: { watch: "house" },
  areas: [
    { path: "monitoring", group: "watch", icon: "eye", middle: true },
    { path: "connection", group: "watch", icon: "plug" },
    { path: "mqtt", group: "watch", icon: "lightbulb" },
    { path: "interface", group: "watch", icon: "book-open" },
    USERS_AREA,
    // Who may choose what is watched may also say how often.
    { path: "checks", group: "settings", icon: "activity", alsoWith: ["monitoring"] },
    { path: "version-check", group: "settings", icon: "package", alsoWith: ["monitoring"] },
    // Comes along with the users by itself; here it stands with the other settings.
    { ...SIGN_IN_PROTECTION_AREA, group: "settings" },
    REGION_AREA,
    LANGUAGES_AREA,
    DESIGNS_AREA,
    { path: "log", group: "maintenance", icon: "scroll-text", middle: true },
    {
      path: "errors",
      group: "maintenance",
      icon: "triangle-alert",
      middle: true,
      counter: "errors",
    },
    { path: "versions", group: "maintenance", icon: "info" },
  ],
});

/** Where an address of an entry leads that is a page of its own; the list of areas moves only whole areas. */
export const entryMovedTo = (area: string, entry: string | undefined): string | null =>
  area === "monitoring" && entry === "options" ? areas.href("checks") : null;
