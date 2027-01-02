/**
 * A made-up home, faults included, in the same form as CustosHome answers. It goes through the same code as
 * a real one, so Dana sees a broken home without breaking hers.
 */
import { type Cases, NO_CASES } from "./cases.ts";
import type { Answer, Help, Home, Item, Kind, Reason, Sensor, Source, Status } from "./home.ts";
import type { Hands, Image, Job, Pair } from "./hands.ts";
import { keyOf } from "./home.ts";
import { EMPTY, type Memory } from "./memory.ts";
import { type FindNewest, type Found, askedHosts, firstAddress, newerThan } from "./newest.ts";
import { type Settings, USUAL } from "./settings.ts";

const from = (id: string, name: string): Source => ({ package: id, connection: null, name });
const DOCKER = from("docker", "Docker");
const FRITZBOX = from("fritzbox", "FRITZ!Box");
const OMADA = from("omada", "Omada");
const HOME_ASSISTANT: Source = {
  ...from("home_assistant", "Home Assistant"),
  address: "https://home-assistant.example.org",
};
const ADGUARD = from("adguard_home", "AdGuard Home");
const NAS = from("ugreen", "NAS");

type State = readonly [Status, ...Reason[]];
const OK: State = ["ok"];

const item = (
  source: Source,
  id: string,
  name: string,
  kind: Kind,
  [status, ...reasons]: State,
  more: Partial<Item> = {},
): Item => ({
  id: `${source.package}:${id}`,
  name,
  kind,
  status,
  reasons,
  version: null,
  source,
  ...more,
});

/** `project/service`, image and tag; its digest is made up from the name. */
function container(id: string, image: string, tag: string, state = OK, version?: string): Item {
  const full = /^[^/]+\.[^/]+\//u.test(image)
    ? image
    : `docker.io/${image.includes("/") ? "" : "library/"}${image}`;
  return item(DOCKER, id, id.split("/")[1] ?? id, "container", state, {
    version: version ?? (/^v?\d/u.test(tag) ? tag : null),
    lookup: { from: "image", image: full, tag },
    image: { name: image, tag, digest: "sha256:0a" },
  });
}

const ITEMS: readonly Item[] = [
  item(FRITZBOX, "box", "FRITZ!Box", "device", OK, {
    version: "8.02",
    reported: { update: false, version: null },
  }),
  item(FRITZBOX, "internet", "Internet", "other", OK),
  item(FRITZBOX, "telephony", "Telephony", "other", OK),
  item(OMADA, "controller", "Omada Controller", "app", ["down", { id: "not_reachable" }]),
  item(HOME_ASSISTANT, "core", "Home Assistant", "app", OK, {
    version: "2026.12.2",
    reported: { update: true, version: "2026.12.4" },
  }),
  item(ADGUARD, "server", "AdGuard Home", "app", OK, {
    version: "0.107.70",
    reported: { update: false, version: null },
  }),
  item(NAS, "system", "NAS", "device", OK),
  item(DOCKER, "engine", "Docker", "app", OK, { version: "29.0.0" }),
  container("network/omada", "mbentley/omada-controller", "6.0", [
    "down",
    { id: "stopped", detail: "Exited (137) 3 hours ago" },
  ]),
  container("network/adguard", "adguard/adguardhome", "v0.107.70"),
  container("smarthome/homeassistant", "ghcr.io/home-assistant/home-assistant", "2026.12.2"),
  container("smarthome/zigbee2mqtt", "ghcr.io/koenkk/zigbee2mqtt", "2.7.1"),
  container("smarthome/mosquitto", "eclipse-mosquitto", "2"),
  container("media/jellyfin", "jellyfin/jellyfin", "latest", OK, "10.11.4"),
  container("garden/app", "ghcr.io/example/garden", "next", OK, "3.4.1"),
  container("garden/db", "postgres", "17"),
  container("garden/import", "ghcr.io/example/garden-import", "next", [
    "down",
    { id: "stopped", detail: "Exited (0) 2 days ago" },
  ]),
  container("domusvigil/app", "ghcr.io/motom001/domusvigil", "next"),
];

const sensor = (
  source: Source,
  id: string,
  of: string,
  name: string,
  name_de: string,
  value: Sensor["value"],
  unit: string | null = null,
  normal?: Sensor["normal"],
  affected?: Sensor["affected"],
): Sensor => ({
  id: `${source.package}:${id}`,
  item: `${source.package}:${of}`,
  name,
  name_de,
  value,
  unit,
  source,
  ...(normal ? { normal } : {}),
  ...(affected ? { affected } : {}),
});

const SENSORS: readonly Sensor[] = [
  sensor(FRITZBOX, "internet/connected", "internet", "Connected", "Verbunden", true, null, {
    is: true,
  }),
  sensor(FRITZBOX, "internet/download", "internet", "Download", "Download", 250, "Mbit/s"),
  sensor(FRITZBOX, "internet/upload", "internet", "Upload", "Upload", 40, "Mbit/s"),
  sensor(FRITZBOX, "devices_online", "box", "Devices online", "Geräte online", 31),
  sensor(
    FRITZBOX,
    "handset/1",
    "box",
    "Handset kitchen connected",
    "Mobilteil Küche verbunden",
    true,
    null,
    { is: true },
  ),
  sensor(
    FRITZBOX,
    "handset/2",
    "box",
    "Handset guest room connected",
    "Mobilteil Gästezimmer verbunden",
    false,
    null,
    { is: true },
  ),
  sensor(
    FRITZBOX,
    "number/5550100",
    "telephony",
    "Number 5550100 registered",
    "Rufnummer 5550100 angemeldet",
    true,
    null,
    { is: true },
  ),
  sensor(NAS, "storage", "system", "Storage used", "Speicher belegt", 91, "%", { max: 90 }),
  sensor(NAS, "temperature", "system", "Temperature", "Temperatur", 41, "°C", { max: 60 }),
  sensor(HOME_ASSISTANT, "registry_devices", "core", "Devices", "Geräte", 31),
  sensor(
    HOME_ASSISTANT,
    "unreachable_devices",
    "core",
    "Devices not reachable",
    "Nicht erreichbare Geräte",
    2,
    null,
    undefined,
    [
      { id: "a1", name: "Cellar door", detail: "Cellar", path: "/config/devices/device/a1" },
      { id: "b2", name: "Greenhouse valve", detail: "Garden", path: "/config/devices/device/b2" },
    ],
  ),
  sensor(HOME_ASSISTANT, "devices", "core", "Counted entities", "Gezählte Entitäten", 84),
  sensor(
    HOME_ASSISTANT,
    "unreachable",
    "core",
    "Entities not reachable",
    "Nicht erreichbare Entitäten",
    9,
  ),
  sensor(ADGUARD, "blocked", "server", "Queries blocked", "Anfragen geblockt", 14.2, "%"),
  sensor(DOCKER, "running", "engine", "Running containers", "Laufende Container", 8),
  sensor(
    DOCKER,
    "images_unused",
    "engine",
    "Images no container uses",
    "Images, die kein Container nutzt",
    0,
  ),
  sensor(
    DOCKER,
    "images_unused_size",
    "engine",
    "Size of the unused images",
    "Speicher der ungenutzten Images",
    0,
    "GB",
  ),
];

/** Old versions that were left behind: where from, tags, how many, MB each. */
const IMAGES: readonly Image[] = (
  [
    ["ghcr.io/example/garden", [], 6, 310],
    ["ghcr.io/example/garden-import", [], 3, 95],
    ["docker.io/jellyfin/jellyfin", [], 1, 1240],
    ["ghcr.io/koenkk/zigbee2mqtt", ["ghcr.io/koenkk/zigbee2mqtt:2.6.0"], 1, 205],
    ["docker.io/library/alpine", ["alpine:3.22", "alpine:latest"], 1, 8],
  ] as const
).flatMap(([repository, tags, many, mb], row) =>
  Array.from({ length: many }, (_, i) => ({
    id: `${String(row + 1)}${String(i)}`.padEnd(64, "a7c3"),
    tags,
    repository,
    size: (mb + i * 2) * 1_000_000,
    created: new Date(Date.UTC(2026, 11, 20 - row * 6 - i, 9)).toISOString(),
    usedBy: [],
  })),
);

const help = (
  id: string,
  reason: string,
  en: readonly [string, string, ...string[]],
  de: readonly [string, string, ...string[]],
): Help => {
  const words = ([name, means, ...steps]: readonly [string, string, ...string[]]) => ({
    name,
    means,
    steps,
  });
  return { package: id, reason, link: null, ...words(en), de: words(de) };
};

const HELP: readonly Help[] = [
  help(
    "omada",
    "not_reachable",
    [
      "The Omada controller does not answer",
      "Wi-Fi keeps running, but the network cannot be managed or checked.",
      "Check that the controller runs.",
      "Restart the controller.",
    ],
    [
      "Der Omada-Controller antwortet nicht",
      "Das WLAN läuft weiter, aber das Netzwerk lässt sich nicht verwalten und nicht prüfen.",
      "Prüfe, ob der Controller läuft.",
      "Starte den Controller neu.",
    ],
  ),
  help(
    "docker",
    "stopped",
    [
      "Container does not run",
      "The container is stopped. Exit code 0 means that it ended by itself or was stopped, any other one an error.",
      "Look for the last error in the log of the container.",
      "Start the container.",
    ],
    [
      "Container läuft nicht",
      "Der Container ist gestoppt. Exit-Code 0 heißt, er hat sich selbst beendet oder wurde gestoppt, jeder andere steht für einen Fehler.",
      "Sieh im Log des Containers nach dem letzten Fehler.",
      "Starte den Container.",
    ],
  ),
];

const NEWEST: Readonly<Record<string, Found>> = {
  "docker.io/jellyfin/jellyfin": {
    digest: "sha256:0b",
    version: "10.11.5",
    link: "https://github.com/jellyfin/jellyfin/releases/tag/v10.11.5",
  },
  "ghcr.io/home-assistant/home-assistant": {
    version: "2026.12.4",
    higher: ["2026.12.4", "2026.12.3"],
    link: "https://github.com/home-assistant/core/releases/tag/2026.12.4",
  },
  "ghcr.io/koenkk/zigbee2mqtt": { version: null },
  "docker.io/adguard/adguardhome": { version: null },
};

export const demoHome: Home = {
  ask: async (tell = () => {}): Promise<Answer> => {
    tell("items", ITEMS.length);
    tell("values", SENSORS.length);
    return {
      items: ITEMS,
      sensors: SENSORS,
      sources: [DOCKER, FRITZBOX, OMADA, HOME_ASSISTANT, ADGUARD, NAS],
      failed: [],
    };
  },
  help: async () => HELP,
};

/** How long a step of an update takes in the made-up home, in seconds. */
const TAKES = { pull: 8, replace: 4, restore: 4, forget: 2 } as const;
/** The layers of a made-up image. */
const LAYERS = 8;

/** The made-up home with somebody who can change it: an update there goes as it does in a real one. */
export function demoWorld(clock: () => number): { readonly home: Home; readonly hands: Hands } {
  /** What runs by now, by the name of the container. */
  const now = new Map<string, Partial<Item>>();
  const before = new Map<string, Partial<Item> | undefined>();
  const jobs: { step: keyof typeof TAKES; container: string; from: number; tag: string | null }[] =
    [];
  let images = IMAGES;
  let askedAt: number | null = null;
  /** So long "the person" takes to answer. */
  const answered = () => {
    askedAt ??= clock();
    if (clock() - askedAt < 5000) return false;
    askedAt = null;
    return true;
  };
  const counted = (one: Sensor): Sensor => {
    if (one.id === "docker:images_unused")
      return {
        ...one,
        value: images.length,
        affected: [...images]
          .sort((a, b) => b.size - a.size)
          .map(({ id, tags, repository, size, created }) => ({
            id,
            name: tags.join(", ") || (repository ?? ""),
            detail: `${String(size / 1e6)} MB, ${(created ?? "").slice(0, 10)}`,
          })),
      };
    const sum = images.reduce((all, { size }) => all + size, 0);
    return one.id === "docker:images_unused_size"
      ? { ...one, value: Math.round(sum / 1e7) / 100 }
      : one;
  };
  const itemOf = (name: string) => ITEMS.find((i) => i.source === DOCKER && i.name === name);
  const isOver = (job: (typeof jobs)[number]) => clock() - job.from >= TAKES[job.step] * 1000;
  const begunAt = (name: string) =>
    [...jobs].reverse().find((job) => job.step === "replace" && job.container === name)?.from ?? 0;

  const moved = (item: Item, tag: string | null): Partial<Item> => {
    const found = item.lookup?.from === "image" ? NEWEST[item.lookup.image] : undefined;
    const image = { name: null, digest: null, ...item.image, tag: tag ?? item.image?.tag ?? null };
    return {
      version: tag ?? found?.version ?? item.version,
      image: { ...image, digest: found?.digest ?? image.digest },
      ...(item.lookup?.from === "image" ? { lookup: { ...item.lookup, tag: image.tag } } : {}),
    };
  };
  const world = (one: Item): Item => {
    const own = one.source === DOCKER ? now.get(one.name) : undefined;
    if (own) return { ...one, ...own };
    const core = now.get("homeassistant")?.version;
    return one.source === HOME_ASSISTANT && core
      ? { ...one, version: core, reported: { update: core !== "2026.12.4", version: "2026.12.4" } }
      : one;
  };
  return {
    home: {
      ...demoHome,
      ask: async (tell) => {
        const answer = await demoHome.ask(tell);
        return { ...answer, items: answer.items.map(world), sensors: answer.sensors.map(counted) };
      },
    },
    hands: {
      missing: async () => [],
      asks: async (_, step) => step === "replace" || step === "remove",
      progress: async () => ({
        jobs: jobs.map((job, id): Job => {
          const layers = Math.floor(((clock() - job.from) / (TAKES.pull * 1000)) * LAYERS);
          return {
            id,
            step: job.step,
            container: job.container,
            state: isOver(job) ? "done" : "running",
            says:
              job.step === "pull" ? `${String(layers)} of ${String(LAYERS)} layers are here` : "",
            started: new Date(job.from).toISOString(),
          };
        }),
        kept: [...before.keys()].map((container): Pair => {
          const age = clock() - begunAt(container);
          const health = age < 12_000 ? "health: starting" : "healthy";
          const status = `Up ${String(Math.round(age / 1000))} seconds (${health})`;
          return { container, state: "running", status };
        }),
      }),
      plans: async () => true,
      propose: async () => ({ is: "asked", id: "plan" }),
      planState: async (id) => (answered() ? { is: "open", id } : { is: "asked", id }),
      planDone: async () => {},
      take: async (_, step, container, tag) => {
        const item = itemOf(container);
        if (!item) return { is: "refused", says: "" };
        jobs.push({ step, container, from: clock(), tag });
        if (step === "replace") {
          before.set(container, now.get(container));
          now.set(container, moved(item, tag));
        } else if (step !== "pull") {
          const old = before.get(container);
          if (step === "restore" && old) now.set(container, old);
          else if (step === "restore") now.delete(container);
          before.delete(container);
        }
        return { is: "done" };
      },
      images: async () => images,
      removeImages: async (_, ids) => {
        const gone = new Set(ids);
        images = images.filter(({ id }) => !gone.has(id));
        return { is: "done", removed: ids, kept: [] };
      },
      // A made-up home tells nobody anything.
      publish: async () => ({ is: "missing" }),
      composeFiles: async () => ["/srv/smarthome/compose.yaml"],
      find: async function* (path) {
        const services = ITEMS.filter((i) => i.id.startsWith("docker:smarthome/")).map((i) => {
          const image = { ...i.image, ...now.get(i.name)?.image };
          // The file still has the version from before.
          const tag = i.image?.tag ?? "latest";
          return `  ${i.name}:\n    image: ${image.name ?? ""}:${tag}\n`;
        });
        yield { storage: "", path, text: `services:\n${services.join("")}`, version: "1" };
      },
      edit: async () => ({ is: "done" }),
    },
  };
}

export const demoNewest: FindNewest = async ({ lookup }) =>
  (lookup?.from === "image" ? NEWEST[lookup.image] : undefined) ?? { digest: "sha256:0a" };

/** The same with a protocol, as if somebody had been asked; `pause` lets a person follow it. */
export const demoFind =
  (watching: (get: typeof fetch) => typeof fetch, pause: number): FindNewest =>
  async (item) => {
    const ask = watching(async () => {
      if (pause) await new Promise((done) => setTimeout(done, pause));
      return new Response();
    });
    const { lookup } = item;
    const found = await demoNewest(item);
    const [, ...more] = askedHosts(item);
    if (lookup?.from === "image") {
      const path = lookup.image.split("/").slice(1).join("/");
      await ask(`https://${firstAddress(item)}`);
      if (newerThan(item, found) !== null)
        for (const host of more)
          await ask(
            host === "hub.docker.com"
              ? `https://${host}/v2/repositories/${path}/tags`
              : `https://${host}/repos/${path}/releases`,
          );
    }
    return found;
  };

/** What the home was like before the first look, so that not everything began just now. */
export function demoMemory(now: number): Memory {
  const ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString();
  return {
    ...EMPTY,
    // A spare handset that is not connected, and somebody knows.
    marks: {
      "fritzbox||fritzbox:handset/2": {
        known: { by: "Sam", at: ago(100), value: false },
        note: "Reserve",
      },
    },
    items: Object.fromEntries(
      ITEMS.map((one) => [
        keyOf(one),
        {
          item: one,
          status: one.status,
          reasons: one.reasons,
          since: ago(one.status === "ok" ? 264 : 3),
          earlier:
            one.id === "fritzbox:internet"
              ? [{ status: "down" as const, from: ago(265), to: ago(264) }]
              : [],
        },
      ]),
    ),
  };
}

/** One fault that is over, so the made-up home shows those too. */
export function demoCases(now: number): Cases {
  const ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString();
  const jellyfin = ITEMS.find((one) => one.id === "docker:media/jellyfin");
  if (!jellyfin) return NO_CASES;
  return {
    open: {},
    settled: [
      {
        key: keyOf(jellyfin),
        light: "bad",
        since: ago(28),
        to: ago(26),
        end: "good",
        place: { id: "jellyfin", name: "Jellyfin", group: "media" },
        item: jellyfin,
        reasons: [{ id: "stopped", detail: "Exited (1) 2 hours ago" }],
      },
    ],
  };
}

/** The import runs once a night and may be off. */
export const DEMO_SETTINGS: Settings = {
  ...USUAL,
  items: { "docker||docker:garden/import": { mayBeOff: true } },
};
