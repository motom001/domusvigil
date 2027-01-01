/**
 * The work area: where people look every day whether all is well at home ("app.work" in `texts.ts`), next
 * to the Workbench where the app is run. `/status` is the dashboard, `/status/<view>` a filter or a service
 * with its parts in the middle, `/status/<view>/<part>` one part on the right.
 */
export const WORK = "/status";

/** What is up, over all services. A service id never starts with "is-". */
export const FILTERS = ["is-broken", "is-noticeable", "is-new"] as const;
export type Filter = (typeof FILTERS)[number];
export const isFilter = (view: string | undefined): view is Filter =>
  FILTERS.some((filter) => filter === view);

/** What was up and is over, or accepted by a person, beside the filters it belongs to. */
const SETTLED = "-settled";
export const settledView = (filter: Filter) => filter + SETTLED;
/** The filter whose settled faults this view shows. */
export function settledOf(view: string | undefined): Filter | undefined {
  const filter = view?.endsWith(SETTLED) ? view.slice(0, -SETTLED.length) : undefined;
  return isFilter(filter) && filter !== "is-new" ? filter : undefined;
}

/** On a phone: the navigation by itself, the dashboard's way back. */
export const ALL = "is-all";

const PAGE = /^\/status(?:\/[^/]+){0,2}$/u;
export const isWorkPage = (pathname: string) => PAGE.test(pathname);

export const workHref = (view?: string, part?: string) =>
  [WORK, view, part].filter((step) => step !== undefined).join("/");

/** What is open, from the address. */
export function workPlace(pathname: string): { readonly view?: string; readonly part?: string } {
  if (!isWorkPage(pathname)) return {};
  const [, , view, part] = pathname.split("/");
  return { ...(view ? { view } : {}), ...(part ? { part } : {}) };
}
