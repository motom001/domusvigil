/**
 * Which service an entry of CustosHome belongs to. CustosHome merges nothing (its ADR 0004), so Home
 * Assistant comes twice: as a container and as a connection. The image and the compose project bring both
 * together here; a person can choose otherwise in the Workbench.
 */
import type { Group } from "../../shared/watch.ts";
import { isGerman } from "./help.ts";
import { type Item, type Sensor, type Source, sourceKey, toSlug } from "./home.ts";

interface App {
  readonly name: string;
  readonly group: Group;
  /** Names of its images, without docker.io/ and library/. */
  readonly images?: readonly string[];
}

/** By the id of the package in CustosHome; more apps without a package of their own below. */
const APPS: Readonly<Record<string, App>> = {
  docker: { name: "Docker", group: "server" },
  ugreen: { name: "NAS", group: "server" },
  fritzbox: { name: "FRITZ!Box", group: "network" },
  omada: { name: "Omada", group: "network", images: ["mbentley/omada-controller"] },
  adguard_home: { name: "AdGuard Home", group: "network", images: ["adguard/adguardhome"] },
  adguard_home_sync: {
    name: "AdGuard Home Sync",
    group: "network",
    images: [
      "ghcr.io/bakito/adguardhome-sync",
      "lscr.io/linuxserver/adguardhome-sync",
      "linuxserver/adguardhome-sync",
    ],
  },
  npm: { name: "Nginx Proxy Manager", group: "network", images: ["jc21/nginx-proxy-manager"] },
  home_assistant: {
    name: "Home Assistant",
    group: "smart_home",
    images: ["ghcr.io/home-assistant/home-assistant", "homeassistant/home-assistant"],
  },
  homey: { name: "Homey", group: "smart_home", images: ["ghcr.io/athombv/homey-shs"] },
  hue: { name: "Philips Hue", group: "smart_home" },
  zigbee2mqtt: {
    name: "Zigbee2MQTT",
    group: "smart_home",
    images: ["koenkk/zigbee2mqtt", "ghcr.io/koenkk/zigbee2mqtt"],
  },
  esphome: {
    name: "ESPHome",
    group: "smart_home",
    images: ["ghcr.io/esphome/esphome", "esphome/esphome"],
  },
  mosquitto: { name: "Mosquitto", group: "smart_home", images: ["eclipse-mosquitto"] },
  influxdb: { name: "InfluxDB", group: "server", images: ["influxdb"] },
  jellyfin: {
    name: "Jellyfin",
    group: "media",
    images: ["jellyfin/jellyfin", "lscr.io/linuxserver/jellyfin", "linuxserver/jellyfin"],
  },
  tvheadend: {
    name: "Tvheadend",
    group: "media",
    images: ["lscr.io/linuxserver/tvheadend", "linuxserver/tvheadend"],
  },
  go2rtc: { name: "go2rtc", group: "media", images: ["alexxit/go2rtc", "ghcr.io/alexxit/go2rtc"] },
  actual_budget: {
    name: "Actual Budget",
    group: "other",
    images: [
      "actualbudget/actual-server",
      "ghcr.io/actualbudget/actual",
      "ghcr.io/actualbudget/actual-server",
    ],
  },
  github: { name: "GitHub", group: "development" },
  // The family of basis-app.
  custoshome: { name: "CustosHome", group: "own", images: ["ghcr.io/motom001/custoshome"] },
  domusvigil: { name: "DomusVigil", group: "own", images: ["ghcr.io/motom001/domusvigil"] },
  domuspagina: { name: "DomusPagina", group: "own", images: ["ghcr.io/motom001/domuspagina"] },
  domusvox: { name: "DomusVox", group: "own", images: ["ghcr.io/motom001/domusvox"] },
  ablago: {
    name: "Ablago",
    group: "own",
    images: ["ghcr.io/motom001/ablago", "ghcr.io/motom001/dms-komplett"],
  },
  netcup_ccp: { name: "netcup CCP", group: "own", images: ["ghcr.io/motom001/netcup-ccp"] },
};

const BY_IMAGE = new Map(
  Object.entries(APPS).flatMap(([id, app]) => (app.images ?? []).map((image) => [image, id])),
);

const appOfImage = (item: Item): string | null => {
  const image = (item.image?.name ?? "").toLowerCase().replace(/^docker\.io\/(?:library\/)?/u, "");
  return BY_IMAGE.get(image) ?? null;
};

/** CustosHome names entries in English only, unlike values; what a German reader would stumble over. */
const GERMAN_NAMES: Readonly<Record<string, string>> = { "fritzbox:telephony": "Telefonie" };

export const itemName = ({ id, name }: Item, language: string) =>
  (isGerman(language) ? GERMAN_NAMES[id] : undefined) ?? name;

/**
 * The entry a person looks for a value at. Nearly always the one CustosHome names; only the handsets hang on
 * the box there, and everybody expects them beside the phone numbers.
 */
export const shownAt = ({ id, item }: Sensor) =>
  id.startsWith("fritzbox:handset/") ? "fritzbox:telephony" : item;

export interface Place {
  readonly id: string;
  readonly name: string;
  readonly group: Group;
}

/** `docker:garden/db/2` → "garden"; null for a container without a compose project. */
const projectOf = (item: Item) =>
  item.kind === "container" ? (/^[^:]+:([^/]+)\/.+$/u.exec(item.id)?.[1] ?? null) : null;

const capital = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

/** What the services are made from: everything that is known, and what of it still counts. */
export interface Member {
  readonly item: Item;
  /** Watched, and still named by CustosHome. */
  readonly counts: boolean;
}

export interface Places {
  /** The service of an item, as far as DomusVigil can tell. */
  of(item: Item): Place;
  /** A container as a service by itself, whatever it runs. */
  alone(item: Item): Place;
  /** For a container that stands alone only because several connections are possible: those. */
  maybe(item: Item): readonly Place[];
}

/** "6.3" and "6.3.0.45" may be one, "2026.12.2" and "2026.11.0" are not; without both nobody knows. */
function differ(a: string | null, b: string | null): boolean {
  const [x, y] = [a, b].map((v) => /^v?(\d+(?:\.\d+)+)$/u.exec(v ?? "")?.[1]?.split("."));
  return Boolean(x && y && x.some((n, i) => y[i] !== undefined && Number(n) !== Number(y[i])));
}

/** Puts every item into its service. Knows all items at once, because a container follows its project. */
export function placesOf(members: readonly Member[]): Places {
  interface Linked {
    readonly source: Source;
    counts: boolean;
    versions: string[];
  }
  const connections = new Map<string, Map<string, Linked>>();
  /** How many containers run each app. */
  const running = new Map<string, number>();
  for (const { item, counts } of members) {
    const { source, version } = item;
    const same = connections.get(source.package) ?? new Map<string, Linked>();
    connections.set(source.package, same);
    const one = same.get(sourceKey(source)) ?? { source, counts: false, versions: [] };
    same.set(sourceKey(source), one);
    one.counts ||= counts;
    if (item.kind === "app" && version) one.versions.push(version);
    const app = item.kind === "container" && counts && appOfImage(item);
    if (app) running.set(app, (running.get(app) ?? 0) + 1);
  }
  // One connection is the service itself; of several, each is one, under the name a person gave it. One that
  // is switched off still counts here, so the address of the other one stays the same.
  const ofSource = (source: Source): Place => {
    const app = APPS[source.package];
    const several = (connections.get(source.package)?.size ?? 0) > 1;
    return {
      id: several ? toSlug(`${source.package}.${source.connection ?? ""}`) : source.package,
      name: several ? source.name : (app?.name ?? source.name),
      group: app?.group ?? "other",
    };
  };
  /** Of several connections, those that count and may be what runs in this container. */
  const fitting = (id: string, container: Item): Linked[] =>
    [...(connections.get(id)?.values() ?? [])].filter(
      (c) => c.counts && !c.versions.some((v) => differ(v, container.version)),
    );
  const ofApp = (id: string, container: Item): Place | null => {
    const known = [...(connections.get(id)?.values() ?? [])];
    if (known.length > 1) {
      // Certain only with one connection in use and one container; otherwise a person is asked.
      const [only] = fitting(id, container);
      const certain = known.filter((c) => c.counts).length === 1 && (running.get(id) ?? 0) <= 1;
      return only && certain ? ofSource(only.source) : null;
    }
    const app = APPS[id];
    return app ? { id, name: app.name, group: app.group } : null;
  };

  // The apps of each compose project: its database belongs to the only one there is.
  const apps = new Map<string, Map<string, Item>>();
  const projectKey = (item: Item) => `${sourceKey(item.source)}|${projectOf(item) ?? ""}`;
  for (const { item } of members) {
    const app = projectOf(item) && appOfImage(item);
    if (app) apps.set(projectKey(item), (apps.get(projectKey(item)) ?? new Map()).set(app, item));
  }
  /** Which app a container belongs to, and the container that runs it. */
  const appOf = (item: Item): readonly [string, Item] | undefined => {
    const own = appOfImage(item);
    if (own) return [own, item];
    const siblings = projectOf(item) ? [...(apps.get(projectKey(item)) ?? [])] : [];
    return siblings.length === 1 ? siblings[0] : undefined;
  };

  const alone = (item: Item): Place => {
    const project = projectOf(item);
    const name = project && !appOf(item) ? project : item.name;
    const host = item.source.connection ? `${item.source.connection}.` : "";
    return { id: toSlug(`c.${host}${name}`), name: capital(name), group: "other" };
  };
  return {
    of(item) {
      if (item.kind !== "container") return ofSource(item.source);
      const app = appOf(item);
      return (app && ofApp(...app)) ?? alone(item);
    },
    alone,
    maybe(item) {
      const app = item.kind === "container" ? appOfImage(item) : null;
      if (!app || ofApp(app, item)) return [];
      return fitting(app, item).map((c) => ofSource(c.source));
    },
  };
}
