/**
 * Which service an entry of CustosHome belongs to. CustosHome merges nothing (its ADR 0004), so Home
 * Assistant comes twice: as a container and as a connection. The image and the compose project bring both
 * together here; a person can choose otherwise in the Workbench. An app of the family says itself who it is, in
 * the labels of its container; the list knows it only for images without them.
 */
import type { Group } from "../../shared/watch.ts";
import { isGerman } from "./help.ts";
import { familyOf, isCompanion, readable, shortImage, wordOf } from "./names.ts";
import { type Item, type Sensor, type Source, keyOf, sourceKey, toSlug } from "./home.ts";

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
  emqx: { name: "EMQX", group: "smart_home", images: ["emqx/emqx", "emqx/emqx-enterprise"] },
  zwave_js_ui: {
    name: "Z-Wave JS UI",
    group: "smart_home",
    images: ["zwavejs/zwave-js-ui", "ghcr.io/zwave-js/zwave-js-ui"],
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

/** What the labels say, unless they take the id of another maker's app: its faults could hide behind that. */
const toldBy = ({ app }: Item) => (app && (APPS[app.id]?.group ?? "own") === "own" ? app : null);

/** The app a container runs, by the id of its package. */
export const appIdOf = (item: Item): string | null =>
  toldBy(item)?.id ?? BY_IMAGE.get(shortImage(item.image?.name ?? "")) ?? null;

/** Name and group of the app a container runs. */
function appOfItem(item: Item): App | undefined {
  const [told, listed] = [toldBy(item), APPS[appIdOf(item) ?? ""]];
  return told ? { name: told.name ?? listed?.name ?? readable(told.id), group: "own" } : listed;
}

/** The image whose name a registry may know better; null where the catalogue has one, or nobody to ask. */
export const unnamedImage = (item: Item): string | null =>
  item.lookup?.from === "image" && !appIdOf(item) ? item.lookup.image : null;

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

const projectKey = (item: Item) => `${sourceKey(item.source)}|${projectOf(item) ?? ""}`;
/** Where a container is installed: its compose project, otherwise it stands for itself. */
const homeOf = (item: Item) => (projectOf(item) ? projectKey(item) : keyOf(item));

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
export function differ(a: string | null, b: string | null): boolean {
  const [x, y] = [a, b].map((v) => /^v?(\d+(?:\.\d+)+)$/u.exec(v ?? "")?.[1]?.split("."));
  return Boolean(x && y && x.some((n, i) => y[i] !== undefined && Number(n) !== Number(y[i])));
}

/** Puts every item into its service. Knows all items at once, because a container follows its project. */
export function placesOf(
  members: readonly Member[],
  /** How the registry writes the names of images. */
  names: Readonly<Record<string, string>> = {},
): Places {
  interface Linked {
    readonly source: Source;
    counts: boolean;
    versions: string[];
  }
  const connections = new Map<string, Map<string, Linked>>();
  /** How many containers run each app. */
  const running = new Map<string, number>();
  /** Apps with labels, and where each is installed: does one of its containers there still count? */
  const labelled = new Map<string, Item>();
  const installed = new Map<string, Map<string, boolean>>();
  for (const { item, counts } of members) {
    const { source, version } = item;
    const same = connections.get(source.package) ?? new Map<string, Linked>();
    connections.set(source.package, same);
    const one = same.get(sourceKey(source)) ?? { source, counts: false, versions: [] };
    same.set(sourceKey(source), one);
    one.counts ||= counts;
    if (item.kind === "app" && version) one.versions.push(version);
    const app = item.kind === "container" ? appIdOf(item) : null;
    if (!app) continue;
    if (counts) running.set(app, (running.get(app) ?? 0) + 1);
    if (toldBy(item) && !labelled.has(app)) labelled.set(app, item);
    const places = installed.get(app) ?? new Map<string, boolean>();
    installed.set(app, places.set(homeOf(item), places.get(homeOf(item)) || counts));
  }
  /**
   * One of several installations of an app, such as a test beside the real one. Only for apps with labels; the
   * containers of any other app stay together.
   */
  const isSeparate = (app: string, container: Item): boolean => {
    const places = installed.get(app);
    if (!labelled.has(app) || !places || places.size < 2) return false;
    const counting = [...places].filter(([, counts]) => counts).map(([place]) => place);
    return counting.length !== 1 || counting[0] !== homeOf(container);
  };
  // One connection is the service itself; of several, each is one, under the name a person gave it. One that
  // is switched off still counts here, so the address of the other one stays the same.
  const ofSource = (source: Source): Place => {
    const told = labelled.get(source.package);
    const own = told && appOfItem(told);
    // The name of one installation is not that of all.
    const isOne = told && !isSeparate(source.package, told);
    const app = isOne ? own : (APPS[source.package] ?? own);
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
    if (isSeparate(id, container)) return null;
    const known = [...(connections.get(id)?.values() ?? [])];
    if (known.length > 1) {
      // Certain only with one connection in use and one container; otherwise a person is asked.
      const [only] = fitting(id, container);
      const certain = known.filter((c) => c.counts).length === 1 && (running.get(id) ?? 0) <= 1;
      return only && certain ? ofSource(only.source) : null;
    }
    const app = appOfItem(container);
    return app ? { id, name: app.name, group: app.group } : null;
  };

  // Who is in a compose project: its database belongs to the only app there is.
  interface Project {
    readonly apps: Map<string, Item>;
    /** Containers the catalogue does not know, by what belongs together. */
    readonly families: Map<string, Item[]>;
    readonly companions: Item[];
  }
  const projects = new Map<string, Project>();
  /** Compose calls what it builds itself `project-service`. */
  const family = (item: Item) => {
    const [image, project] = [item.image?.name ?? "", projectOf(item) ?? ""];
    return !image || /^[-_]/u.test(image.startsWith(project) ? image.slice(project.length) : "")
      ? ""
      : familyOf(image);
  };
  for (const { item } of members) {
    if (!projectOf(item)) continue;
    const key = projectKey(item);
    const own: Project = projects.get(key) ?? {
      apps: new Map(),
      families: new Map(),
      companions: [],
    };
    projects.set(key, own);
    const app = appIdOf(item);
    if (app) own.apps.set(app, item);
    else if (isCompanion(item.image?.name ?? "")) own.companions.push(item);
    else own.families.set(family(item), [...(own.families.get(family(item)) ?? []), item]);
  }
  /** Which app a container belongs to, and the container that runs it. */
  const appOf = (item: Item): readonly [string, Item] | undefined => {
    const own = appIdOf(item);
    if (own) return [own, item];
    const siblings = [...(projects.get(projectKey(item))?.apps ?? [])];
    return siblings.length === 1 ? siblings[0] : undefined;
  };

  const hostOf = ({ source }: Item) => (source.connection ? `${source.connection}.` : "");
  const nameOf = (item: Item): string => {
    const app = appOfItem(item);
    const image = item.image?.name;
    if (app || !image) return app?.name ?? readable(item.name);
    return names[item.lookup?.from === "image" ? item.lookup.image : ""] || readable(wordOf(image));
  };
  const groupOf = (item: Item): Group =>
    appOfItem(item)?.group ??
    (familyOf(item.image?.name ?? "") === "ghcr.io/motom001" ? "own" : "other");
  const single = (item: Item): Place => ({
    id: toSlug(`c.${hostOf(item)}${item.name}`),
    name: nameOf(item),
    group: groupOf(item),
  });
  /** One installation of an app, with all its containers. */
  const installation = (app: string, container: Item): Place => ({
    id: toSlug(`c.${hostOf(container)}${projectOf(container) ?? container.name}.${app}`),
    name: nameOf(container),
    group: groupOf(container),
  });
  /** For a container the catalogue does not know: with what it belongs to in its project. */
  const unknown = (item: Item): Place => {
    const project = projectOf(item);
    const all = projects.get(projectKey(item));
    if (!project || !all) return single(item);
    const id = `c.${hostOf(item)}${project}`;
    // Of several apps nobody knows whose database it is.
    const isOnly = all.apps.size === 0 && all.families.size <= 1;
    const companion = all.companions.includes(item);
    const together = isOnly
      ? ([...all.families.values()][0] ?? all.companions)
      : companion
        ? [item]
        : (all.families.get(family(item)) ?? [item]);
    const [first = item] = together;
    const images = new Set(together.map((one) => one.image?.name));
    const isOne = images.size === 1 && (companion || family(first) !== "");
    const part = companion ? item.id.slice(item.id.indexOf("/") + 1) : family(item);
    return {
      id: toSlug(isOnly || !part ? id : `${id}.${part.replaceAll("/", ".")}`),
      name: isOne ? nameOf(first) : readable(project),
      group: groupOf(first),
    };
  };

  const plain = (item: Item): Place => {
    if (item.kind !== "container") return ofSource(item.source);
    const app = appOf(item);
    if (app) return ofApp(...app) ?? (isSeparate(...app) ? installation(...app) : single(item));
    return unknown(item);
  };
  const sameName = new Map<string, Set<string>>();
  for (const { item } of members) {
    const { id, name } = plain(item);
    sameName.set(name, (sameName.get(name) ?? new Set()).add(id));
  }
  /** Two services of one name: a container tells its own. */
  const distinct = (place: Place, item: Item): Place => {
    const isShared = [...(sameName.get(place.name) ?? [])].some((id) => id !== place.id);
    if (!isShared || !place.id.startsWith("c.")) return place;
    const project = place.id === single(item).id ? null : projectOf(item);
    return { ...place, name: `${place.name} (${project ?? item.name})` };
  };
  return {
    of: (item) => distinct(plain(item), item),
    alone: (item) => distinct(single(item), item),
    maybe(item) {
      const app = item.kind === "container" ? appIdOf(item) : null;
      if (!app || ofApp(app, item)) return [];
      return fitting(app, item).map((c) => ofSource(c.source));
    },
  };
}
