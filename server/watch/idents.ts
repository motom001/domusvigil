/**
 * The lasting id of each service, for everybody outside. The address of a service on the page changes when a
 * second connection of its kind comes along or a container is put into another service; its entries keep the ids
 * CustosHome gives them. So the id goes with the entries. Pure.
 */
import { fromSlug } from "./home.ts";

export interface Ident {
  /** The address on the page, the last time. */
  readonly page: string;
  /** The keys of its entries, the last time it was there. */
  readonly keys: readonly string[];
}
/** By the lasting id, the oldest first. */
export type Idents = Readonly<Record<string, Ident>>;

export interface Named {
  readonly page: string;
  readonly keys: readonly string[];
}

/** So many services that are gone are remembered, in case they come back. */
const GONE_MAX = 200;
const LENGTH_MAX = 60;

/** Fit for a topic and for an entity id: small letters, digits and "_". */
export const plainId = (page: string) =>
  fromSlug(page)
    .normalize("NFKD")
    .toLowerCase()
    .replace(/^c\./u, "")
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .slice(0, LENGTH_MAX) || "dienst";

/** Gives every service its id: the one its entries had before, otherwise a new one. */
export function identify(
  before: Idents,
  services: readonly Named[],
): { readonly idents: Idents; readonly of: ReadonlyMap<string, string> } {
  const pairs = services.flatMap(({ page, keys }) =>
    Object.entries(before).flatMap(([id, old], age) => {
      const shared = old.keys.filter((key) => keys.includes(key)).length;
      const same = old.page === page;
      return shared || same ? [{ page, id, age, shared, same }] : [];
    }),
  );
  // Entries count before the address: that one may belong to another service by now.
  pairs.sort(
    (a, b) =>
      Number(b.shared > 0) - Number(a.shared > 0) ||
      Number(b.same) - Number(a.same) ||
      b.shared - a.shared ||
      a.age - b.age,
  );
  const of = new Map<string, string>();
  const taken = new Set<string>();
  for (const { page, id } of pairs) {
    if (of.has(page) || taken.has(id)) continue;
    of.set(page, id);
    taken.add(id);
  }
  const all = new Set(Object.keys(before));
  for (const { page } of services) {
    if (of.has(page)) continue;
    const wish = plainId(page);
    let id = wish;
    for (let n = 2; all.has(id); n += 1) id = `${wish}_${String(n)}`;
    all.add(id);
    of.set(page, id);
  }
  const now = new Map(
    services.map(({ page, keys }) => [of.get(page) ?? "", { page, keys: [...keys].sort() }]),
  );
  const gone = Object.keys(before).filter((id) => !now.has(id));
  const forgotten = new Set(gone.slice(0, Math.max(0, gone.length - GONE_MAX)));
  const idents: Record<string, Ident> = {};
  for (const id of all) {
    const one = now.get(id) ?? before[id];
    if (one && !forgotten.has(id)) idents[id] = one;
  }
  return { idents, of };
}
