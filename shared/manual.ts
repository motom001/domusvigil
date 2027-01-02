/**
 * Where the pages of the manual open on the web, in reading order: the source without its ending, and its name in
 * the German and the English address. The website is built from it, and the search of the Workbench leads there.
 */
export const SITE = "https://motom001.github.io/domusvigil/";

export const MANUAL = [
  ["docs/manual/README", "index", "index"],
  ["docs/manual/try", "ausprobieren", "try"],
  ["docs/deploy", "betreiben", "run"],
  ["docs/manual/status", "lage", "status"],
  ["docs/manual/faults", "stoerungen", "faults"],
  ["docs/manual/versions", "neue-versionen", "versions"],
  ["docs/manual/monitoring", "ueberwachung", "monitoring"],
  ["docs/manual/mqtt", "mqtt", "mqtt"],
  ["docs/manual/accounts", "konten", "accounts"],
  ["docs/manual/problems", "probleme", "problems"],
].map(([source, de, en]) => ({
  de: { file: `${source}.de.md`, out: `handbuch/${de}.html` },
  en: { file: `${source}.md`, out: `en/manual/${en}.html` },
}));

/** The start of the manual in the language of the person. */
export const manualStart = (language: string) =>
  SITE + (language.startsWith("de") ? "handbuch/" : "en/manual/");
