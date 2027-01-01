/**
 * Finds the one place in a compose file that names the version of a service, and what stands there after an
 * update. It reads only as much of YAML as it takes: a file it does not understand is left to a person.
 */
export interface Place {
  /** Lines that are in the file exactly once, the last one with the image. */
  readonly old: string;
  readonly new: string;
}

const indentOf = (line: string) => /^ */u.exec(line)?.[0].length ?? 0;
const isBlank = (line: string) => /^\s*(?:#.*)?$/u.test(line);
/** The name of a key on a line of its own: `web:`, `"web":  # comment`. */
const keyOf = (line: string) =>
  /^\s*(["']?)([\w.-]+)\1\s*:\s*(?:#.*)?$/u.exec(line.replace(/\r$/u, ""))?.[2];

/** `service` is the name in compose, `image` the name without a tag. Null: not there as plain text. */
export function versionPlace(
  text: string,
  { service, image, from, to }: Readonly<Record<"service" | "image" | "from" | "to", string>>,
): Place | null {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => /^services\s*:\s*(?:#.*)?\r?$/u.test(line));
  if (start < 0) return null;
  let depth: number | null = null;
  let own = false;
  let inner: number | null = null;
  for (let n = start + 1; n < lines.length; n += 1) {
    const line = lines[n] ?? "";
    if (isBlank(line)) continue;
    const indent = indentOf(line);
    if (indent === 0) break;
    depth ??= indent;
    if (indent <= depth) {
      own = keyOf(line) === service;
      inner = null;
      continue;
    }
    if (!own) continue;
    inner ??= indent;
    if (indent !== inner) continue;
    const found = /^(\s*image\s*:\s*)(["']?)([^\s"'#]+)\2(\s*(?:#.*)?)$/u.exec(line);
    if (!found) continue;
    const [, before = "", quote = "", value, after = ""] = found;
    if (value !== `${image}:${from}`) return null;
    const changed = `${before}${quote}${image}:${to}${quote}${after}`;
    // The same line may stand at another service too: then the lines above tell which one is meant.
    for (let first = n; first > start; first -= 1) {
      const above = lines.slice(first, n).map((one) => `${one}\n`);
      const old = above.join("") + line;
      const at = text.indexOf(old);
      if (at >= 0 && text.indexOf(old, at + 1) < 0) return { old, new: above.join("") + changed };
    }
    return null;
  }
  return null;
}
