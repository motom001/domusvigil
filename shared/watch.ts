/** What the server tells the page about the home; browser and server read the same types. */

/** The traffic light: broken, noticeable, in order, cannot be checked. A newer version never changes it. */
export type Light = "bad" | "warn" | "good" | "muted";

export const GROUPS = [
  "network",
  "smart_home",
  "server",
  "media",
  "own",
  "development",
  "other",
] as const;
export type Group = (typeof GROUPS)[number];

/** Why something is not in order, and the way out. */
export interface Trouble {
  readonly reason: string;
  /** From the system itself, such as "2 of 5". */
  readonly detail?: string;
  /** Missing when neither the package nor DomusVigil knows help for this reason. */
  readonly help?: {
    readonly name: string;
    readonly means: string;
    readonly steps: readonly string[];
    readonly link?: string;
  };
}

/** One thing of a service that has a version. */
export interface VersionRow {
  readonly id: string;
  readonly name: string;
  readonly running: string | null;
  /** The newer one: its number, "" when only known that there is one, null for none. */
  readonly newer: string | null;
  /** Who says so: the system itself, DomusVigil on the internet, or nobody (yet). */
  readonly from: "system" | "internet" | "nobody";
  /**
   * Why nobody says: CustosHome does not, the search is switched off, it did not work, or it is still to come.
   */
  readonly why?: "silent" | "off" | "failed" | "waiting";
  /** The container of this app, when it has the same newer version: one line, one decision. */
  readonly also?: { readonly id: string; readonly newer: string };
  /** How it is known that there is a newer one: another image behind the tag, a higher tag, a release. */
  readonly by?: "system" | "image" | "tag" | "release";
  /** The tag of the image that runs. */
  readonly tag?: string;
  /** What is new, or where the image comes from. */
  readonly link?: string;
  /** Somebody does not want the newer one; the next one counts again. */
  readonly skipped?: { readonly by: string; readonly at: string };
  /** The container DomusVigil can move to the newer one. */
  readonly container?: string;
}

/** One value a system offers. */
export interface ValueRow {
  readonly id: string;
  readonly name: string;
  readonly value: number | string | boolean | null;
  readonly unit: string | null;
  readonly min?: number;
  readonly max?: number;
  /** The one state that is normal, for a value that is yes or no. */
  readonly is?: boolean;
  /** Out of its limits. */
  readonly odd: boolean;
  /** The page of the system that shows what is behind it. */
  readonly link?: string;
  /** The entries the number is about, as far as CustosHome names them. */
  readonly affected?: readonly {
    readonly id: string;
    readonly name: string;
    readonly detail?: string;
    readonly link?: string;
  }[];
  /** So many more than those named. */
  readonly more?: number;
  /** Out of its limits, but a person knows about just that or has muted it: it changes no light. */
  readonly accepted?: true;
  /** Somebody accepted this value; it holds until taken back, also when all was well in between. */
  readonly known?: {
    readonly by: string;
    readonly at: string;
    readonly value: number | string | boolean;
  };
  readonly quietUntil?: string;
  readonly note?: string;
  /** It counts images no container uses, and DomusVigil can remove them. */
  readonly cleanable?: true;
  /** The last removal of such images. */
  readonly cleanup?: CleanupRun;
}

/** An entry below a service. */
export interface Part {
  /** Fit for an address. */
  readonly id: string;
  readonly what: "item" | "versions";
  readonly kind?: "container" | "device" | "app" | "repository" | "other";
  /** As the system calls it; empty for versions, the page names those. */
  readonly name: string;
  readonly light: Light;
  readonly troubles: readonly Trouble[];
  /** What "in order" means here, while it is. */
  readonly fine?: string;
  /** When the state began, as far as DomusVigil has seen it. */
  readonly since?: string;
  /** It was so at the first look, so nobody knows when it began. */
  readonly atFirst?: true;
  /** Off, and allowed to be. */
  readonly off?: true;
  /** A state that was seen, but not often enough yet to count. */
  readonly checking?: true;
  /** Something else is to blame, so this is no message of its own. */
  readonly cause?: { readonly service: string; readonly part: string; readonly name: string };
  /** Somebody accepted the fault it has now: it stays in sight, but counts nowhere until its state changes. */
  readonly known?: { readonly by: string; readonly at: string };
  readonly quietUntil?: string;
  /** Muted: the light it would have otherwise. */
  readonly behind?: Light;
  /** Not reported any more: it can be forgotten. */
  readonly gone?: true;
  /** The connection in CustosHome that says so. */
  readonly source: string;
  /** Its page in the system itself. */
  readonly link?: string;
  /** There are more connections of this kind, so the name of this one matters. */
  readonly oneOfSeveral?: true;
  readonly image?: string;
  readonly note?: string;
  readonly earlier?: readonly {
    readonly light: Light;
    readonly from: string;
    readonly to: string;
  }[];
  /** The version of this entry. */
  readonly version?: VersionRow;
  /** What has something newer, also when that is skipped; the rest stands only with its entry. */
  readonly versions?: readonly VersionRow[];
  /** Updates that run, wait for a person, or ended not long ago. */
  readonly updates?: readonly UpdateRun[];
  /** The values that belong to this entry. */
  readonly values?: readonly ValueRow[];
  /** Only a value is noticeable, the entry itself has no fault to report. */
  readonly byValue?: true;
}

/**
 * How a fault ended: in order again, only noticeable now, not named any more, not watched any more, off and
 * allowed to be, or accepted by somebody.
 */
export type Ending = "good" | "eased" | "gone" | "unwatched" | "allowed" | "known";

/** A fault that is over, as it was; its entry may be long gone. */
export interface Settled {
  readonly id: string;
  readonly service: Pick<Service, "id" | "name">;
  /** The entry in its last bad state; `since` is when it began, its id that of the entry today. */
  readonly part: Part;
  readonly to: string;
  readonly end: Ending;
}

export interface Service {
  readonly id: string;
  readonly name: string;
  readonly group: Group;
  readonly light: Light;
  /** At least one part has a newer version. */
  readonly newer: boolean;
  /** Its container runs an app that several connections are made for; a person says which one. */
  readonly maybe?: {
    readonly part: string;
    readonly services: readonly Pick<Service, "id" | "name">[];
  };
  readonly parts: readonly Part[];
}

export type Failure = "unreachable" | "refused" | "no-service" | "unusable";

export interface LookupState {
  /** Everything was asked at this time or later; null before the first search. */
  readonly at: string | null;
  /** So many gave no answer the last time. */
  readonly failed: number;
  /** The search is switched off. */
  readonly off?: true;
  /** A search a person started runs. */
  readonly busy?: true;
}

export interface HomeState {
  /** Where the data comes from: a made-up home, CustosHome, or nowhere yet. */
  readonly from: "demo" | "custoshome" | "nowhere";
  /** The last answer. */
  readonly at: string | null;
  /** CustosHome does not answer, so nothing here is current. */
  readonly failure?: { readonly why: Failure; readonly since: string };
  /** How fresh the versions are; missing when there is nothing to look up. */
  readonly lookup?: LookupState;
  readonly services: readonly Service[];
  /** What was up and is over, the last one first. */
  readonly settled: readonly Settled[];
}

/** Something waits for a person: broken or noticeable, by itself, and nobody knows about it yet. */
export const waits = (part: Part) =>
  (part.light === "bad" || part.light === "warn") && !part.known && !part.quietUntil;

/** A newer version nobody has skipped. */
export const isNewer = (row: VersionRow) => row.newer !== null && !row.skipped;
/** Until when an update that is over stays on the page, in hours; what a person has to do stays. */
export const UPDATE_SHOWN = 24;
export const asksPerson = (run: UpdateRun) => run.end === "open" || run.byHand !== undefined;
export const hasNewer = (part: Part) => part.versions?.some(isNewer) === true;

/** A way into the Workbench inside a step: `[words](monitoring)`. */
export const STEP_LINK = /\[([^\]]+)\]\(monitoring\)/u;
export const plainStep = (step: string) => step.replace(STEP_LINK, "$1");

/**
 * A key as one step of an address. "%2F" in an address does not survive every reverse proxy, so "~" takes
 * the place of "%".
 */
export const toSlug = (key: string) =>
  encodeURIComponent(key).replaceAll("~", "%7E").replaceAll("%", "~");

/** The connection of an entry or a value, from its id: `package|connection|id`, fit for an address. */
export const systemOf = (id: string) => id.split("~7C").slice(0, 2).join("~7C");

/** The Workbench: what is watched, per connection of CustosHome. */
export interface SystemItem {
  readonly key: string;
  readonly name: string;
  readonly kind: string;
  readonly watch: boolean;
  readonly mayBeOff: boolean;
  /** Chosen by a person; "" leaves it to DomusVigil. */
  readonly service: string;
  /** Where DomusVigil would put it. */
  readonly usual: string;
  /** The service a container would be by itself, when DomusVigil puts it elsewhere. */
  readonly alone?: string;
  /** How it is now, watched or not. */
  readonly light: Light;
  /** What is wrong, in words. */
  readonly trouble?: string;
  /** Off, and allowed to be. */
  readonly off?: true;
  /** Somebody accepted what is wrong. */
  readonly known?: true;
}
export interface SystemValue {
  readonly key: string;
  readonly name: string;
  readonly link?: string;
  readonly value: number | string | boolean | null;
  readonly unit: string | null;
  readonly watch: boolean;
  /** Set by a person; null keeps what the package calls normal. */
  readonly min: number | null;
  readonly max: number | null;
  readonly usualMin: number | null;
  readonly usualMax: number | null;
  /** The normal state of a value that is yes or no. */
  readonly is: boolean | null;
  readonly usualIs: boolean | null;
  /** Noticeable right now. */
  readonly odd: boolean;
  /** The key of the entry it stands with. */
  readonly at: string;
  /** The key of the entry CustosHome takes it from; not watched, its values are not either. */
  readonly of: string;
  /** Counts waiting updates: those change no light, whatever the number. */
  readonly updates?: true;
}
export interface System {
  readonly id: string;
  readonly name: string;
  /** The package of CustosHome, which says what is checked. */
  readonly package: string;
  /** What this system can report, in the words of its package. */
  readonly reports: readonly { readonly name: string; readonly means: string }[];
  readonly watch: boolean;
  /** Where a browser finds it; "" when nobody has entered it. */
  readonly address: string;
  /** What holds without an entry; "" when DomusVigil does not know. */
  readonly usualAddress: string;
  /** What CustosHome says; "" when it does not know. */
  readonly knownAddress: string;
  readonly items: readonly SystemItem[];
  readonly values: readonly SystemValue[];
}
/** When newer versions are looked up. */
export interface LookupPlan {
  /** Hours from one lookup to the next; 0 leaves it to a person. */
  readonly every: (typeof EVERY)[number];
  /** Time of day, "04:00". */
  readonly at: string;
  /** 1 is Monday; counts only once a week. */
  readonly weekday: number;
  /** The time zone the time of day is meant in, "Europe/Berlin". */
  readonly zone: string;
}
export interface LookupChoice extends LookupPlan {
  /** Look up newer versions on the internet. */
  readonly lookUp: boolean;
}
export interface CheckChoice {
  /** Minutes between two status checks. */
  readonly minutes: number;
}
export interface Selection {
  readonly systems: readonly System[];
  /** Every service there is, to move an item to. */
  readonly services: readonly { readonly id: string; readonly name: string }[];
}
export type SystemChoice = Pick<System, "watch" | "address"> & {
  readonly items: readonly Pick<SystemItem, "key" | "watch" | "mayBeOff" | "service">[];
  readonly values: readonly Pick<SystemValue, "key" | "watch" | "min" | "max" | "is">[];
};

export interface Connection {
  readonly url: string;
  /** The key itself never leaves the server. */
  readonly hasKey: boolean;
}

/** One step of a check, in the order it happened. */
export interface CheckStep {
  readonly at: string;
  /** What is asked for, or a system that gave CustosHome no answer. */
  readonly what: "items" | "values" | "help" | "versions" | "silent";
  readonly state: "waiting" | "done" | "none";
  /** How many came back; for the versions, how many are looked up so far. */
  readonly count?: number;
  /** How many versions there are to look up. */
  readonly total?: number;
  /** The system that is silent. */
  readonly name?: string;
}

/** The last check since DomusVigil started, also while it runs. */
export interface CheckRun {
  readonly from: string;
  /** Missing while it runs. */
  readonly to?: string;
  /** CustosHome gave no usable answer. */
  readonly failure?: Failure;
  readonly steps: readonly CheckStep[];
}

/** One address that was asked; without an answer it is the one that will be asked first. */
export interface AskedAddress {
  /** Without what follows the "?". */
  readonly address: string;
  /** The status of HTTP, or none (yet). */
  readonly answer?: number | "waiting" | "none";
}

/** Why a lookup failed, when GitHub answers no more questions for now; otherwise it is in plain words. */
export const LIMIT = "limit";

/** One question for the internet: what the next lookup asks, and what came out last time. */
export interface LookupSource {
  readonly id: string;
  /** Who is asked; the first one always, the others when there is more to learn. */
  readonly hosts: readonly string[];
  /** The image with its tag, or the repository. */
  readonly about: string;
  /** Another image behind the tag, a higher tag, or the newest release? */
  readonly question: "behind" | "higher" | "release";
  /** The entries it is asked for. */
  readonly for: readonly { readonly name: string; readonly kind: string }[];
  /** Every address of the last time. */
  readonly asked: readonly AskedAddress[];
  readonly at?: string;
  readonly result: "never" | "failed" | "newer" | "same";
  /** The newer version, where its number is known. */
  readonly newer?: string;
  /** Why it failed: `LIMIT`, or in the words of the program. */
  readonly failed?: string;
}

/** One line of the protocol. */
export type LookupLine = { readonly at: string; readonly about: string } & (
  | {
      readonly what: "ask";
      readonly address: string;
      /** The status of HTTP, or none (yet). */
      readonly answer: number | "waiting" | "none";
    }
  | { readonly what: "result"; readonly newer: string | null }
  | { readonly what: "result"; readonly failed: string }
);

export interface LookupRun {
  readonly by: "person" | "plan";
  readonly from: string;
  /** Missing while it runs. */
  readonly to?: string;
  readonly total: number;
  readonly done: number;
  readonly lines: readonly LookupLine[];
}

export interface Lookups {
  readonly choice: LookupChoice;
  /** A made-up home asks nobody. */
  readonly demo: boolean;
  /** The next time by the plan; null without one. */
  readonly next: string | null;
  readonly busy: boolean;
  /** The last one since DomusVigil started. */
  readonly run: LookupRun | null;
  readonly sources: readonly LookupSource[];
}

/**
 * The steps of an update in the order they happen; going back takes the place of the last two. `plan` is the
 * one yes for all of them, where CustosHome takes plans.
 */
export const UPDATE_STEPS = [
  "plan",
  "pull",
  "replace",
  "check",
  "compose",
  "forget",
  "restore",
] as const;

/** One step of an update. */
export interface UpdateStep {
  readonly what: (typeof UPDATE_STEPS)[number];
  /** `asked`: CustosHome asks the person first. */
  readonly state: "asked" | "running" | "done" | "failed";
  readonly at: string;
  /** Where the person answers CustosHome. */
  readonly url?: string;
  /** Layers of the image that are here. */
  readonly count?: number;
  readonly total?: number;
  /**
   * Why it failed: the person said no or nothing, the key may not do it, CustosHome does not answer, the
   * container does not stay up, nobody knows whether it works, or CustosHome says it in its own words.
   */
  readonly why?:
    "denied" | "unanswered" | "forbidden" | "unreachable" | "down" | "unclear" | "said";
  readonly says?: string;
  /** The tool of CustosHome the key may not use. */
  readonly tool?: string;
}

/** Moving one container to another version, as it stands. */
export interface UpdateRun {
  /** The container, fit for an address. */
  readonly id: string;
  readonly name: string;
  readonly by: string;
  readonly from: string;
  /** Missing while it runs. */
  readonly to?: string;
  readonly image: string;
  /** What ran before and what comes, as people call it; "" when nobody knows the number. */
  readonly before: string;
  readonly after: string;
  readonly steps: readonly UpdateStep[];
  /** The line of the compose file a person has to change, because DomusVigil cannot. */
  readonly byHand?: { readonly file: string | null; readonly old: string; readonly new: string };
  /**
   * How it ended: done, nothing changed, the old container is back, or open: both containers are there and
   * a person decides.
   */
  readonly end?: "done" | "unchanged" | "back" | "open";
}

/** Why DomusVigil does not update a container. */
export type UpdateBlock =
  | "self"
  | "custoshome"
  | "proxy"
  | "stopped"
  | "pinned"
  | "several"
  | "kept"
  | "busy"
  | "rights"
  | "old"
  | "unreachable";

/** What a person reads before an update. */
export interface UpdatePlan {
  readonly id: string;
  readonly name: string;
  readonly image: string;
  readonly before: string;
  /** The tag that moves and stays; null when a fixed version is set. */
  readonly moving: string | null;
  /** What it can move to, the newest first. With a moving tag just the newest. */
  readonly choices: readonly { readonly tag: string; readonly name: string }[];
  readonly link?: string;
  readonly block?: UpdateBlock;
  /** The tools of CustosHome the API key may not use yet. */
  readonly missing: readonly string[];
  /** A fixed version: does DomusVigil change it in the compose file, or a person? */
  readonly compose?: { readonly how: "edit" | "hand"; readonly file: string | null };
  /** It answers the names in the home: while it is away, CustosHome may be out of reach. */
  readonly dns?: true;
  /** CustosHome takes a plan, so it asks once for all steps. */
  readonly once?: true;
  /** Other containers of the same project with the same image and tag. */
  readonly siblings: readonly string[];
  /** The last backup the service itself reports; null when there was none. */
  readonly lastBackup?: string | null;
}
/** An image no container uses. */
export interface UnusedImage {
  readonly id: string;
  readonly tags: readonly string[];
  /** Its tags, or where it came from; "" when nobody knows. */
  readonly name: string;
  /** In bytes. */
  readonly size: number;
  readonly created: string | null;
  /** Docker removes an image with several tags only by force, and nobody does that here. */
  readonly stays?: true;
}
/** What a person chose: the image with the tags it had then. */
export type ChosenImage = Pick<UnusedImage, "id" | "tags">;

/** What a person reads before images are removed. */
export interface CleanupPlan {
  readonly block?: "busy" | "rights" | "unreachable";
  /** The tools of CustosHome the API key may not use yet. */
  readonly missing: readonly string[];
  readonly images: readonly UnusedImage[];
  /** CustosHome takes a plan, so it asks once, however many they are. */
  readonly once?: true;
}

/** The removal of unused images, as it stands. */
export interface CleanupRun {
  /** The value it was started at, fit for an address. */
  readonly id: string;
  readonly by: string;
  readonly from: string;
  /** Missing while it runs. */
  readonly to?: string;
  /** How many a person chose. */
  readonly chosen: number;
  readonly removed: number;
  /** The sizes of the removed ones together, in bytes; less than that gets free. */
  readonly size: number;
  /** What stayed: used or changed since it was chosen, gone already, or in the words of CustosHome. */
  readonly kept: readonly {
    readonly name: string;
    readonly why: "used" | "changed" | "gone" | "said";
    readonly says?: string;
  }[];
  /** CustosHome asks the person first. */
  readonly asked?: true;
  readonly url?: string;
  /** Why it ended before its time. */
  readonly failed?: Pick<UpdateStep, "why" | "says" | "tool">;
}
/** So many images CustosHome removes with one question. */
export const CLEANUP_MAX = 100;

/** A backup older than this is pointed out. */
export const BACKUP_DAYS = 7;

/** Hours between two lookups: only by hand, four times, twice and once a day, once a week. */
export const EVERY = [0, 6, 12, 24, 168] as const;
/** Minutes between two status checks, up to once a day; `offered` are those of the page. */
export const MINUTES = {
  min: 1,
  max: 1440,
  usual: 5,
  offered: [1, 5, 10, 15, 30, 60, 120, 240, 360, 720, 1440],
} as const;
export const QUIET_HOURS = [1, 8, 24, 168] as const;
export const NOTE_MAX = 2000;

/** 235600000 → "236 MB", as Docker counts: 1 GB are 1000 MB. */
export function sizeText(bytes: number, language: string): string {
  const [value, unit, digits] = bytes >= 1e9 ? [bytes / 1e9, "GB", 1] : [bytes / 1e6, "MB", 0];
  return `${value.toLocaleString(language, { maximumFractionDigits: digits })} ${unit}`;
}
