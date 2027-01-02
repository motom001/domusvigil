/**
 * Ways from an entry or a value straight into the system it comes from, to the list behind the number where
 * the system has an address for it. What a person enters in the Workbench counts first, then what CustosHome says.
 */
import type { Affected, Item, Sensor, Source } from "./home.ts";

/** Where a system is for everyone, so nobody has to enter it. */
const USUAL: Readonly<Record<string, string>> = { github: "https://github.com" };

/** Empty for a system that is somewhere else in every home. */
export const usualAddress = ({ package: id }: Pick<Source, "package">) => USUAL[id] ?? "";

/** An address a browser may open: without query, name and password; null when it is none. */
export function readAddress(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 500 || !URL.canParse(input.trim())) return null;
  const url = new URL(input.trim());
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
  return url.origin + url.pathname.replace(/\/+$/u, "");
}

/**
 * The pages of Home Assistant 2026.12. Its list of devices cannot be filtered by "not reachable", its list
 * of entities can; integrations have no filter, those that do not load are marked there.
 */
const HOME_ASSISTANT: Readonly<Record<string, string>> = {
  updates: "/config/updates",
  repairs: "/config/repairs",
  failed_integrations: "/config/integrations/dashboard",
  registry_devices: "/config/devices/dashboard",
  unreachable_devices: "/config/devices/dashboard",
  devices: "/config/entities",
  unreachable: "/config/entities?status=unavailable",
};

const GITHUB: Readonly<Record<string, string>> = {
  alerts: "/security/dependabot",
  code_scanning: "/security/code-scanning",
  secret_scanning: "/security/secret-scanning",
  reported_advisories: "/security/advisories",
  code_quality: "/security",
  pulls: "/pulls",
  old_pulls: `/pulls?q=${encodeURIComponent("is:pr is:open sort:created-asc")}`,
  issues: "/issues",
  new_issues_24h: `/issues?q=${encodeURIComponent("is:issue is:open sort:created-desc")}`,
  new_issues: `/issues?q=${encodeURIComponent("is:issue sort:created-desc")}`,
};

/** The value behind each reason CustosHome gives for a repository with something open. */
const OPEN: Readonly<Record<string, string>> = {
  dependabot_alerts: "alerts",
  code_scanning_alerts: "code_scanning",
  secret_scanning_alerts: "secret_scanning",
  reported_advisories: "reported_advisories",
};

const REPOSITORY = /^github:([\w.-]+\/[\w.-]+)(?:\/(\w+))?$/u;

const baseOf = (source: Source, address: string | undefined) =>
  address ?? source.address ?? usualAddress(source);

export function valueLink({ id, source }: Sensor, address?: string): string | undefined {
  const base = baseOf(source, address);
  if (!base) return undefined;
  if (source.package === "home_assistant") {
    // It always lives at the root, also when somebody copied the address of one of its pages.
    const { origin } = new URL(base);
    return origin + (HOME_ASSISTANT[id.replace(/^home_assistant:/u, "")] ?? "");
  }
  if (source.package === "github") {
    const [, repository, what = ""] = REPOSITORY.exec(id) ?? [];
    return repository ? `${base}/${repository}${GITHUB[what] ?? ""}` : base;
  }
  return base;
}

/** The page of one entry behind a number. */
export function affectedLink(
  { id, path, link }: Affected,
  source: Source,
  address?: string,
): string | undefined {
  const base = baseOf(source, address);
  if (link || !path || !base) return link;
  if (source.package !== "home_assistant") return base + path;
  // The list of updates is one page for all; with this it opens the one that is meant.
  const one = path === HOME_ASSISTANT.updates && /^update\.\w+$/u.test(id);
  // Home Assistant always lives at the root, see above.
  return new URL(base).origin + path + (one ? `?more-info-entity-id=${id}` : "");
}

/**
 * What stands beside the name. Zigbee devices count their firmware in one long number, such as 50331681 for
 * 3.0.21, and each maker in another way: that tells nobody anything.
 */
export const affectedDetail = ({ detail }: Affected, source: Source): string | undefined =>
  source.package === "home_assistant" && /^\d{5,}$/u.test(detail ?? "") ? undefined : detail;

/** A container is no page of Docker, so it has no way of its own. */
export function itemLink(item: Item, address?: string): string | undefined {
  const { id, kind, source, reasons } = item;
  const base = baseOf(source, address);
  if (!base || kind === "container") return undefined;
  if (source.package === "home_assistant") return new URL(base).origin;
  if (source.package === "github") {
    const [, repository] = REPOSITORY.exec(id) ?? [];
    const [open, ...more] = reasons.flatMap((r) => OPEN[r.id] ?? []);
    // Several kinds at once have one page in common.
    const page = more.length ? "/security" : open && GITHUB[open];
    return repository ? `${base}/${repository}${page ?? ""}` : base;
  }
  return base;
}
