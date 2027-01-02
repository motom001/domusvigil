/** What the app says about itself, in one place for the browser and the server. */
export const APP = {
  name: "DomusVigil",
  /** Every setting from the environment starts with it: `DOMUSVIGIL_PORT`, `DOMUSVIGIL_DATA_DIR` … */
  prefix: "DOMUSVIGIL",
  /** The app's one colour; the logo in `public/logo.svg` uses it. */
  colour: "#8a2252",
  /** Worked out from it by the starter: text on the colour, and both for dark mode. */
  colourInk: "#ffffff",
  colourDark: "#b97a97",
  colourDarkInk: "#111111",
  /** Where "Support the project" leads, at the bottom left of both places and in "About". */
  sponsor: "https://github.com/sponsors/motom001",
} as const;

/** For reading: "0.2.1" for the build "0.2.1-next.202701010055"; Workbench → Versions names the whole build. */
export const shortVersion = (version: string) => version.replace(/[-+].*$/u, "");

/** What the page keeps in the browser (column widths, font size) starts with this. */
export const STORAGE_PREFIX = `${APP.prefix.toLowerCase()}:`;
