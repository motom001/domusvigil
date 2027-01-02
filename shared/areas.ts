/**
 * The areas of the Workbench, where the app is run. Browser and server read the same list. An area of the
 * app's own goes here too, with its texts and content;
 * what people do every day belongs into the work area (`work.ts`).
 */
import {
  type AreaDefinition,
  createAreaList,
  SIGN_IN_PROTECTION_AREA,
  standardAreas,
} from "@basis-app/workbench";

/** The page of the manual each area leads to with its "?", by its id in `manual.ts`. */
const HELP: Readonly<Record<string, string>> = {
  monitoring: "monitoring",
  connection: "run",
  mqtt: "mqtt",
  interface: "mqtt",
  checks: "monitoring",
  "version-check": "monitoring",
  users: "accounts",
  "sign-in-protection": "accounts",
  logging: "problems",
  log: "problems",
  errors: "problems",
  "maintenance-mode": "problems",
  health: "problems",
  versions: "run",
};

const withHelp = (area: AreaDefinition): AreaDefinition => {
  const help = HELP[area.path];
  return help ? { ...area, help } : area;
};

export const areas = createAreaList({
  groups: ["watch", "accounts", "settings", "maintenance"],
  groupIcons: { watch: "house" },
  areas: [
    { path: "monitoring", group: "watch", icon: "eye", middle: true },
    { path: "connection", group: "watch", icon: "plug" },
    { path: "mqtt", group: "watch", icon: "lightbulb" },
    { path: "interface", group: "watch", icon: "book-open" },
    // Who may choose what is watched may also say how often.
    { path: "checks", group: "settings", icon: "activity", alsoWith: ["monitoring"] },
    { path: "version-check", group: "settings", icon: "package", alsoWith: ["monitoring"] },
    // Comes along with the users by itself; here it stands with the other settings.
    { ...SIGN_IN_PROTECTION_AREA, group: "settings" },
    // What every app of the family has. Hidden is not gone: the search finds it, and "Customise Workbench" shows it.
    ...standardAreas({
      users: "shown",
      region: "shown",
      languages: "shown",
      designs: "shown",
      logging: "shown",
      log: "shown",
      errors: "shown",
      "maintenance-mode": "hidden",
      health: "shown",
      versions: "shown",
    }),
  ].map(withHelp),
});

/** What the navigation shows until an admin chooses otherwise; only the last level, "all", shows the hidden areas. */
export const START_LEVEL = "household";

/** Where an address of an entry leads that is a page of its own; the list of areas moves only whole areas. */
export const entryMovedTo = (area: string, entry: string | undefined): string | null =>
  area === "monitoring" && entry === "options" ? areas.href("checks") : null;
