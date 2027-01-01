/**
 * What CustosHome says about a home, in its shared language `service` 1
 * (https://github.com/motom001/custoshome-registry/blob/main/schema/service/README.md), and the port the
 * monitor asks: CustosHome itself or a made-up home.
 */
export { toSlug } from "../../shared/watch.ts";

export type Status = "ok" | "degraded" | "down" | "unknown";
export type Kind = "container" | "device" | "app" | "repository" | "other";

export interface Source {
  readonly package: string;
  /** null for a package with one connection. */
  readonly connection: string | null;
  readonly name: string;
  /** Where a browser finds it; missing when CustosHome does not know. */
  readonly address?: string;
}

export interface Reason {
  readonly id: string;
  readonly detail?: string;
}

export type Lookup =
  | { readonly from: "image"; readonly image: string; readonly tag: string | null }
  | { readonly from: "github"; readonly repo: string };

export interface Item {
  readonly id: string;
  readonly name: string;
  readonly kind: Kind;
  readonly status: Status;
  readonly reasons: readonly Reason[];
  readonly version: string | null;
  readonly reported?: { readonly update: boolean; readonly version: string | null };
  readonly lookup?: Lookup;
  readonly image?: {
    readonly name: string | null;
    readonly tag: string | null;
    readonly digest: string | null;
  };
  readonly app?: OwnApp;
  readonly source: Source;
}

/**
 * Who an app of the family says it is, in the labels of its container
 * (https://github.com/motom001/basis-app/blob/main/docs/guides/container-labels.md). Anybody can write those, so
 * they are only for showing and sorting.
 */
export interface OwnApp {
  readonly id: string;
  readonly name?: string;
  /** `owner/name` on GitHub. */
  readonly repo?: string;
}

/** One entry behind a number, such as a device that does not answer. */
export interface Affected {
  readonly id: string;
  readonly name: string;
  readonly detail?: string;
  /** Its page, from the address of the system on. */
  readonly path?: string;
  /** Its page, when that is elsewhere. */
  readonly link?: string;
}

export interface Sensor {
  readonly id: string;
  readonly item: string;
  readonly name: string;
  readonly name_de: string;
  readonly value: number | string | boolean | null;
  readonly unit: string | null;
  readonly normal?: {
    readonly min?: number;
    readonly max?: number;
    readonly is?: number | string | boolean;
  };
  /** Missing when the package does not know them. */
  readonly affected?: readonly Affected[];
  readonly source: Source;
}

interface HelpText {
  readonly name: string;
  readonly means: string;
  readonly steps: readonly string[];
}
export interface Help extends HelpText {
  readonly package: string;
  readonly reason: string;
  readonly link: string | null;
  readonly de: HelpText;
}

export interface Answer {
  readonly items: readonly Item[];
  readonly sensors: readonly Sensor[];
  /** Who answered. */
  readonly sources: readonly Source[];
  readonly failed: readonly (Source & { readonly reason: string })[];
}

/** The port: one question for the state, one for the help. Both throw `HomeError`. */
export interface Home {
  /** `tell` hears of each list as it arrives; null stands for none. */
  ask(tell?: (what: "items" | "values", count: number | null) => void): Promise<Answer>;
  help(): Promise<readonly Help[]>;
}

export const sourceKey = (s: Pick<Source, "package" | "connection">) =>
  `${s.package}|${s.connection ?? ""}`;
/** Ids are unique only within a connection. */
export const keyOf = (x: { readonly id: string; readonly source: Source }) =>
  `${sourceKey(x.source)}|${x.id}`;

export function fromSlug(slug: string): string {
  try {
    return decodeURIComponent(slug.replaceAll("~", "%"));
  } catch {
    return "";
  }
}
