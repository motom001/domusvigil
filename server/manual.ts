/** The manual for the search of the Workbench: read from `docs`, opened on the website. */
import { basename } from "node:path";
import { manualFolder } from "@basis-app/workbench/server";
import { MANUAL, SITE } from "../shared/manual.ts";

const address = new Map(
  MANUAL.flatMap(({ de, en }) => [de, en]).map(({ file, out }) => [basename(file), out]),
);
const part = (folder: string, leaveOut: readonly string[] = []) =>
  manualFolder({
    folder: new URL(`../docs/${folder}`, import.meta.url),
    leaveOut,
    path: (file) => address.get(file) ?? "",
  });
// The pages about running it lie beside the manual; the personas are for whoever builds the app.
const parts = [part("manual/"), part("", ["personas.md"])];

export const manual = {
  href: SITE,
  load: async (language: string) =>
    (await Promise.all(parts.map((one) => one.load(language)))).flatMap((found) => found ?? []),
};
