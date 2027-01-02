/**
 * Where the pages of the manual open on the web, in reading order: the source without its ending, its name in the
 * German and the English address, and its area. The website is built from it, and the search of the Workbench leads
 * there.
 */
export const SITE = "https://motom001.github.io/domusvigil/";

export const MANUAL = [
  ["docs/manual/overview", "ueberblick", "overview", "learn"],
  ["docs/manual/try", "ausprobieren", "try", "learn"],
  ["docs/deploy", "betreiben", "run", "install"],
  ["docs/manual/status", "lage", "status", "use"],
  ["docs/manual/faults", "stoerungen", "faults", "use"],
  ["docs/manual/versions", "neue-versionen", "versions", "use"],
  ["docs/manual/monitoring", "ueberwachung", "monitoring", "manage"],
  ["docs/manual/mqtt", "mqtt", "mqtt", "manage"],
  ["docs/manual/accounts", "konten", "accounts", "manage"],
  ["docs/manual/problems", "probleme", "problems", "help"],
].map(([source = "", de, id = "", area = ""]) => ({
  id,
  source,
  area,
  path: { de: `handbuch/${de}.html`, en: `en/manual/${id}.html` },
}));

/** The start page of the manual, which its search stands on. */
export const MANUAL_START = { de: "handbuch/", en: "en/manual/" };

/** The start of the manual in the language of the person. */
export const manualStart = (language: string) =>
  SITE + MANUAL_START[language.startsWith("de") ? "de" : "en"];

/**
 * Where the links "Manual" and "?" in the Workbench lead. The website names its pages in the language of the page,
 * the Workbench only by their id, so the server sends people on: `/manual/de/accounts` to `handbuch/konten.html`.
 */
export const MANUAL_LINKS = "/manual/{lang}/";
export function manualPage(pathname: string): string | null {
  const [, language, id] = /^\/manual\/([a-z]+)\/([a-z-]*)\/?$/u.exec(pathname) ?? [];
  if (language === undefined) return null;
  const page = MANUAL.find((one) => one.id === id);
  return page ? SITE + page.path[language === "de" ? "de" : "en"] : manualStart(language);
}
