/**
 * What an image is called, for apps the catalogue does not know. The image itself gives the letters
 * ("emqx-enterprise"); the registry, asked once per image, gives the way people write it ("EMQX Enterprise").
 */

/** Says nothing by itself: `vaultwarden/server` is Vaultwarden. */
const PLAIN = new Set(
  "api app backend client core docker frontend image main server service ui web webapp".split(" "),
);
/** Who packs the apps of others, so the owner says nothing about what belongs together. */
const PACKERS = new Set(["library", "linuxserver", "bitnami", "hotio", "binhex"]);
/** What apps bring along for themselves. */
const COMPANIONS = new Set(
  (
    "clickhouse clickhouse-server dragonfly elasticsearch kafka keydb mariadb meilisearch memcached minio " +
    "mongo mongodb mysql opensearch pgvecto-rs pgvector postgis postgres postgresql rabbitmq redis " +
    "timescaledb valkey zookeeper"
  ).split(" "),
);

/** `docker.io/library/influxdb` → "influxdb". */
export const shortImage = (image: string) =>
  image.toLowerCase().replace(/^docker\.io\/(?:library\/)?/u, "");

/** The part of an image that names the app. */
export function wordOf(image: string): string {
  const path = shortImage(image).split("/");
  const last = path.at(-1) ?? "";
  const owner = path.at(-2);
  // The first step may be a registry, such as "ghcr.io".
  return PLAIN.has(last) && owner && !/[.:]/u.test(owner) && !PACKERS.has(owner) ? owner : last;
}

export const isCompanion = (image: string) => COMPANIONS.has(wordOf(image));

/** Images of one owner are parts of one app; of a packer, or without an owner, each is one. */
export function familyOf(image: string): string {
  const short = shortImage(image);
  const path = short.split("/");
  const owner = path.at(-2);
  return owner && !/[.:]/u.test(owner) && !PACKERS.has(owner) ? path.slice(0, -1).join("/") : short;
}

export const readable = (word: string) => {
  const words = word.replace(/[-_]+/gu, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Foreign text is read only so far. */
const TEXT_MAX = 20_000;

/**
 * Finds how people write the name of an image in a text about it. Only the same letters count, so the label
 * of a base image or an advertisement never becomes the name of a service.
 */
export function spelling(image: string, text: unknown): string | null {
  if (typeof text !== "string") return null;
  const letters = [...wordOf(image).replace(/[^a-z\d]/gu, "")];
  if (letters.length < 2) return null;
  const same = new RegExp(`(?<![\\w./@:-])${letters.join("[ -]?")}(?![\\w/@:-]|\\.\\w)`, "giu");
  for (const [found] of text.slice(0, TEXT_MAX).matchAll(same))
    if (/\p{Lu}/u.test(found)) return found;
  return null;
}
