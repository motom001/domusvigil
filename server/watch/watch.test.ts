import type { HomeState } from "../../shared/watch.ts";
import { acceptance } from "./accepted.ts";
import { type Known, assess, selectionOf } from "./assess.ts";
import { type Cases, NO_CASES, follow, settledOf } from "./cases.ts";
import { HomeError, custosHome } from "./custoshome.ts";
import { DEMO_SETTINGS, demoHome, demoMemory, demoNewest } from "./demo.ts";
import {
  type Answer,
  type Item,
  type Sensor,
  type Source,
  fromSlug,
  keyOf,
  toSlug,
} from "./home.ts";
import { EMPTY, OWN, TIMES, type Memory, remember } from "./memory.ts";
import {
  askedHosts,
  findOnline,
  higherTag,
  isFixed,
  lookupKey,
  newerThan,
  newsLink,
  versionAmong,
} from "./newest.ts";
import { spelling } from "./names.ts";
import { USUAL, choose, readChoice } from "./settings.ts";

const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 12, minute)).toISOString();
const source = (id: string, connection: string | null = null): Source => ({
  package: id,
  connection,
  name: id,
});
const DOCKER = source("docker");
const thing = (from: Source, id: string, more: Partial<Item> = {}): Item => ({
  id: `${from.package}:${id}`,
  name: id.split("/").at(-1) ?? id,
  kind: from.package === "docker" && id !== "engine" ? "container" : "app",
  status: "ok",
  reasons: [],
  version: null,
  source: from,
  ...more,
});
const down = (reason: string): Partial<Item> => ({ status: "down", reasons: [{ id: reason }] });
const image = (name: string, tag = "latest"): Partial<Item> => ({
  image: { name, tag, digest: "sha256:0a" },
});
const answer = (items: Item[], more: Partial<Answer> = {}): Answer => ({
  items,
  sensors: [],
  sources: [...new Map(items.map((i) => [i.source.package, i.source])).values()],
  failed: [],
  ...more,
});
/** The same answer as often as it takes to count. */
const again = (memory: Memory, said: Answer, times = TIMES, from = 10) =>
  Array.from({ length: times }).reduce<Memory>(
    (m, _, i) => remember(m, said, at(from + i)),
    memory,
  );
const see = (memory: Memory, more: Partial<Known> = {}) =>
  assess({ memory, settings: USUAL, help: [], looked: {}, language: "en", now: at(59), ...more });
const parts = (state: Pick<HomeState, "services">) => state.services.flatMap((s) => s.parts);
const part = (state: Pick<HomeState, "services">, item: Item) =>
  parts(state).find((p) => p.id === toSlug(keyOf(item)));

describe("what is remembered", () => {
  const app = thing(DOCKER, "garden/app");
  const broken = { ...app, ...down("stopped") };
  const start = remember(EMPTY, answer([app]), at(0));

  it("counts a fault once it was seen three times in a row, from its first sight", () => {
    const twice = again(start, answer([broken]), TIMES - 1);
    expect(twice.items[keyOf(app)]).toMatchObject({ status: "ok", pending: { times: 2 } });
    const thrice = again(start, answer([broken]));
    expect(thrice.items[keyOf(app)]).toMatchObject({ status: "down", since: at(10) });
    expect(thrice.items[keyOf(app)]?.pending).toBeUndefined();
  });

  it("forgets a hiccup, and ends a fault at once with its history", () => {
    const hiccup = remember(again(start, answer([broken]), 2), answer([app]), at(20));
    expect(hiccup.items[keyOf(app)]).toMatchObject({ status: "ok", since: at(0), earlier: [] });
    const fixed = remember(again(start, answer([broken])), answer([app]), at(20));
    expect(fixed.items[keyOf(app)]).toMatchObject({
      status: "ok",
      earlier: [{ status: "down", from: at(10), to: at(20) }],
    });
  });

  it("tells a container that is gone from a source that does not answer", () => {
    const other = thing(DOCKER, "other");
    const both = remember(EMPTY, answer([app, other]), at(0));
    expect(again(both, answer([other])).items[keyOf(app)]).toMatchObject({
      status: "down",
      gone: true,
      reasons: [{ id: OWN.missing }],
    });
    const silent = again(both, answer([], { failed: [{ ...DOCKER, reason: "too slow" }] }));
    expect(silent.items[keyOf(app)]).toMatchObject({
      status: "unknown",
      reasons: [{ id: OWN.notAnswered, detail: "too slow" }],
    });
    // A source that never answered is shown too, until it does.
    const never = remember(EMPTY, answer([], { failed: [{ ...DOCKER, reason: "" }] }), at(0));
    expect(Object.values(never.items).map((k) => k.status)).toEqual(["unknown"]);
    expect(Object.keys(remember(never, answer([app]), at(1)).items)).toEqual([keyOf(app)]);
  });
});

describe("the services", () => {
  it("bring an app, its container and the rest of its compose project together", () => {
    const state = see(
      remember(
        EMPTY,
        answer([
          thing(source("home_assistant"), "core"),
          thing(DOCKER, "smart/ha", image("ghcr.io/home-assistant/home-assistant")),
          thing(DOCKER, "smart/db", image("postgres")),
          thing(DOCKER, "garden/app", image("ghcr.io/example/garden")),
          thing(DOCKER, "garden/db", image("postgres")),
          thing(DOCKER, "alone", image("ghcr.io/example/alone")),
        ]),
        at(0),
      ),
    );
    const count = Object.fromEntries(
      state.services.map((s) => [s.name, s.parts.filter((p) => p.what === "item").length]),
    );
    expect(count).toEqual({ "Home Assistant": 3, Garden: 2, Alone: 1 });
  });

  it("keep two connections of one package apart", () => {
    const [a, b] = [source("omada", "a"), source("omada", "b")];
    const items = [thing(a, "controller"), thing(b, "controller")];
    expect(see(remember(EMPTY, answer(items), at(0))).services).toHaveLength(2);
  });

  it("tell which of two connections a fault is about, and that it was there at the first look", () => {
    const named = (id: string, name: string) => ({ ...source("home_assistant", id), name });
    const old = thing(named("a", "Old"), "core", down("not_reachable"));
    const memory = remember(EMPTY, answer([old, thing(named("b", "New"), "core")]), at(0));
    expect(part(see(memory), old)).toMatchObject({
      source: "Old",
      oneOfSeveral: true,
      atFirst: true,
    });
    const alone = remember(EMPTY, answer([thing(DOCKER, "app")]), at(0));
    const later = part(
      see(again(alone, answer([thing(DOCKER, "app", down("stopped"))]))),
      thing(DOCKER, "app"),
    );
    expect(later?.light).toBe("bad");
    expect(later).not.toHaveProperty("oneOfSeveral");
    expect(later).not.toHaveProperty("atFirst");
  });

  describe("with two connections of one app and a container", () => {
    const named = (id: string, name: string) => ({ ...source("home_assistant", id), name });
    const old = thing(named("default", "Old"), "core", down("not_reachable"));
    const fresh = thing(named("new", "New"), "core", { version: "2026.12.2" });
    const box = (id: string, version: string | null = "2026.12.2") =>
      thing(DOCKER, id, { ...image("ghcr.io/home-assistant/home-assistant"), version });
    const ha = box("ha/ha");
    const memory = remember(EMPTY, answer([old, fresh, ha]), at(0));
    const off = { ...USUAL, sources: { "home_assistant|default": { ignore: true as const } } };
    const names = (...given: Parameters<typeof see>) => see(...given).services.map((s) => s.name);
    const into = (service: string, settings = USUAL) => ({
      ...settings,
      items: { [keyOf(ha)]: { service } },
    });

    it("put the container to the only one that is watched, and keep its notes", () => {
      const kept = { ...memory.items[keyOf(ha)]!, note: "Runs on the NAS." };
      const noted = { ...memory, items: { ...memory.items, [keyOf(ha)]: kept } };
      const [service, ...others] = see(noted, { settings: off }).services;
      expect(others).toEqual([]);
      expect(service).toMatchObject({ id: "home_assistant.new", name: "New" });
      expect(service).not.toHaveProperty("maybe");
      expect(service?.parts.map((p) => p.what)).toEqual(["item", "item"]);
      expect(part({ services: [service!] }, ha)?.note).toBe("Runs on the NAS.");
    });

    it("do the same once CustosHome no longer names the old one", () => {
      expect(names(again(memory, answer([fresh, ha]), 1))).toContain("Home Assistant");
      const later = again(memory, answer([fresh, ha]));
      expect(
        part({ services: see(later).services.filter((s) => s.name === "New") }, ha),
      ).toBeTruthy();
    });

    it("no longer show a connection that CustosHome does not name, and keep what was said about it", () => {
      const kept = { ...memory.items[keyOf(old)]!, note: "Moved to the NAS." };
      const noted = { ...memory, items: { ...memory.items, [keyOf(old)]: kept } };
      const later = again(noted, answer([fresh, ha]));
      const { services } = see(later);
      expect(services.map((s) => [s.id, s.name])).toEqual([["home_assistant.new", "New"]]);
      expect(services[0]?.parts.some((p) => p.oneOfSeveral)).toBe(false);
      const choice = selectionOf({ memory: later, settings: USUAL, help: [], language: "en" });
      expect(choice.systems.map((s) => s.name)).toEqual(["docker", "New"]);
      expect(choice.services.map((s) => s.name)).toEqual(["New"]);
      const back = remember(later, answer([old, fresh, ha]), at(30));
      expect(part(see(back), old)?.note).toBe("Moved to the NAS.");
      // Nothing may be read any more: that must not look like a quiet home.
      const nothing = again(memory, answer([]));
      expect(names(nothing).length).toBeGreaterThan(0);
    });

    it("ask instead of guessing while both are watched", () => {
      const alone = see(memory).services.find((s) => s.name === "Home Assistant");
      expect(alone?.maybe).toEqual({
        part: toSlug(keyOf(ha)),
        services: [
          { id: "home_assistant.default", name: "Old" },
          { id: "home_assistant.new", name: "New" },
        ],
      });
      expect(names(memory, { settings: into("home_assistant.new") })).toEqual(["New", "Old"]);
    });

    it("keep real second installations apart", () => {
      // Another version is another installation.
      const other = remember(EMPTY, answer([old, fresh, box("ha/ha", "2025.1.0")]), at(0));
      const state = see(other, { settings: off });
      expect(state.services.map((s) => s.name)).toEqual(["Home Assistant", "New"]);
      expect(state.services.some((s) => s.maybe)).toBe(false);
      // Two containers: which one is the watched connection?
      const two = remember(EMPTY, answer([old, fresh, ha, box("ha2/second")]), at(0));
      const asked = see(two, { settings: off }).services.filter((s) => s.maybe);
      expect(asked.map((s) => s.name)).toEqual(["Home Assistant (ha)", "Home Assistant (second)"]);
    });

    it("leave a container alone when a person says so, whatever happens to the connections", () => {
      const settings = into(toSlug("c.ha"), off);
      expect(see(memory, { settings }).services.map((s) => [s.name, s.maybe])).toEqual([
        ["Home Assistant", undefined],
        ["New", undefined],
      ]);
    });
  });

  describe("name a container the catalogue does not know", () => {
    const named = (items: Item[], names = {}) =>
      see({ ...remember(EMPTY, answer(items), at(0)), names }).services.map((s) => s.name);
    const mqtt = thing(DOCKER, "smart/mqtt", image("example/broker-pro"));
    const others = [
      thing(DOCKER, "smart/ha", image("ghcr.io/home-assistant/home-assistant")),
      thing(DOCKER, "smart/zigbee", image("koenkk/zigbee2mqtt")),
    ];

    it("by its image, not by the project it shares with other apps", () => {
      expect(named([mqtt, ...others])).toContain("Broker pro");
      expect(named([...others, thing(DOCKER, "smart/vault", image("vault/server"))])).toContain(
        "Vault",
      );
    });

    it("the way the registry writes it, where that is known", () => {
      const asked = {
        ...mqtt,
        lookup: { from: "image" as const, image: "docker.io/example/broker-pro", tag: "latest" },
      };
      expect(named([asked], { "docker.io/example/broker-pro": "Broker PRO" })).toEqual([
        "Broker PRO",
      ]);
      // Asked, but the registry did not say.
      expect(named([asked], { "docker.io/example/broker-pro": "" })).toEqual(["Broker pro"]);
      const memory = { ...EMPTY, names: { a: "A" } };
      expect(remember(memory, answer([mqtt]), at(1)).names).toEqual({ a: "A" });
    });

    it("each by itself, but with its database and the parts of its maker", () => {
      const db = thing(DOCKER, "tools/db", image("postgres"));
      const one = thing(DOCKER, "tools/one", image("example/one"));
      const two = thing(DOCKER, "tools/two", image("another/two"));
      expect(named([one, db])).toEqual(["One"]);
      // Whose database it is, nobody knows.
      expect(named([one, two, db])).toEqual(["One", "Postgres", "Two"]);
      const photos = ["server", "learning"].map((id) =>
        thing(DOCKER, `photos/${id}`, image(`ghcr.io/photos-app/photos-${id}`)),
      );
      expect(named([...photos, thing(DOCKER, "photos/db", image("redis"))])).toEqual(["Photos"]);
      // Built by Compose itself, and without any image.
      const built = thing(DOCKER, "site/web", image("site-web"));
      expect(named([built, thing(DOCKER, "site/job")])).toEqual(["Site"]);
    });

    it("with the container or the project where two would have one name", () => {
      const boxes = ["a", "b"].map((id) => thing(DOCKER, id, image("example/one")));
      const project = thing(DOCKER, "tools/x", image("example/one"));
      expect(named([...boxes, project])).toEqual(["One (a)", "One (b)", "One (tools)"]);
    });
  });

  describe("know an app of the family by the labels of its container", () => {
    const arca = (id: string, more: Partial<Item> = {}) =>
      thing(DOCKER, id, {
        ...image("ghcr.io/example/arca"),
        app: { id: "domusarca", name: "DomusArca", repo: "example/domusarca" },
        ...more,
      });
    const services = (items: Item[], settings = USUAL) =>
      see(remember(EMPTY, answer(items), at(0)), { settings }).services.map((s) => [
        s.id,
        s.name,
        s.group,
        s.parts.filter((p) => p.what === "item").length,
      ]);

    it("with its name, among the own apps, with its database and its connection", () => {
      const db = thing(DOCKER, "arca/db", image("postgres"));
      const all = [arca("arca/app"), db, thing(source("domusarca"), "server")];
      expect(services(all)).toEqual([["domusarca", "DomusArca", "own", 3]]);
      const called = arca("arca/app", { app: { id: "domusarca", name: "Our budget" } });
      expect(services([...all.slice(1), called])[0]?.[1]).toBe("Our budget");
      expect(services([called, ...all.slice(1)])[0]?.[1]).toBe("Our budget");
    });

    it("the same as before for images without labels", () => {
      const ablago = ["a/app", "b/app"].map((id) =>
        thing(DOCKER, id, image("ghcr.io/motom001/ablago")),
      );
      expect(services(ablago)).toEqual([["ablago", "Ablago", "own", 2]]);
      // One image says so now, the other one is older.
      const [first, second] = ablago;
      expect(services([{ ...first!, app: { id: "ablago" } }, second!])).toEqual([
        ["c.a.ablago", "Ablago (a)", "own", 1],
        ["c.b.ablago", "Ablago (b)", "own", 1],
      ]);
    });

    it("each installation by itself, and a connection until a person puts it to one", () => {
      const [real, test] = [arca("arca/app"), arca("arca-test/app")];
      const own = thing(source("domusarca"), "server");
      const db = thing(DOCKER, "arca-test/db", image("postgres"));
      expect(services([real, arca("arca/job"), test, db])).toEqual([
        ["c.arca-test.domusarca", "DomusArca (arca-test)", "own", 2],
        ["c.arca.domusarca", "DomusArca (arca)", "own", 2],
      ]);
      const memory = remember(EMPTY, answer([real, test, own]), at(0));
      expect(see(memory).services.map((s) => [s.name, s.maybe?.services.length])).toEqual([
        ["DomusArca", undefined],
        ["DomusArca (arca-test)", 1],
        ["DomusArca (arca)", 1],
      ]);
      const settings = { ...USUAL, items: { [keyOf(real)]: { service: "domusarca" } } };
      expect(services([real, test, own], settings)).toEqual([
        ["domusarca", "DomusArca", "own", 2],
        ["c.arca-test.domusarca", "DomusArca (arca-test)", "own", 1],
      ]);
    });

    it("under the title somebody gave one of two installations", () => {
      const test = arca("arca-test/app", { app: { id: "domusarca", name: "Arca for trying" } });
      expect(services([arca("arca/app"), test]).map(([, name]) => name)).toEqual([
        "Arca for trying",
        "DomusArca",
      ]);
    });

    it("but not in the place of another maker's app", () => {
      const ha = thing(source("home_assistant"), "core", down("not_reachable"));
      const foreign = arca("x/app", { app: { id: "home_assistant" }, ...down("stopped") });
      const state = see(remember(EMPTY, answer([ha, foreign]), at(0)));
      expect(state.services).toHaveLength(2);
      expect(part(state, ha)).toMatchObject({ light: "bad" });
    });

    it("and lead to its releases", () => {
      expect(newsLink(arca("arca/app"))).toBe("https://github.com/example/domusarca/releases");
    });
  });

  it("name one cause instead of its effects", () => {
    const omada = thing(source("omada"), "controller", down("not_reachable"));
    const container = thing(DOCKER, "net/omada", {
      ...image("mbentley/omada-controller"),
      ...down("stopped"),
    });
    const state = see(remember(EMPTY, answer([omada, container]), at(0)));
    expect(part(state, container)?.light).toBe("bad");
    expect(part(state, omada)).toMatchObject({
      light: "muted",
      cause: { part: toSlug(keyOf(container)) },
    });
  });

  it("blame Docker for containers it cannot name", () => {
    const [engine, app] = [thing(DOCKER, "engine"), thing(DOCKER, "garden/app")];
    const before = remember(EMPTY, answer([engine, app]), at(0));
    const state = see(again(before, answer([{ ...engine, ...down("not_reachable") }])));
    expect(part(state, app)).toMatchObject({
      light: "muted",
      cause: { part: toSlug(keyOf(engine)) },
    });
  });

  it("do not worry about what may be off, is muted or not watched", () => {
    const app = thing(DOCKER, "garden/app", down("stopped"));
    const memory = remember(EMPTY, answer([app]), at(0));
    const set = (more: object) => ({ settings: { ...USUAL, items: { [keyOf(app)]: more } } });
    expect(part(see(memory), app)?.light).toBe("bad");
    expect(part(see(memory, set({ mayBeOff: true })), app)).toMatchObject({
      light: "good",
      off: true,
    });
    expect(see(memory, set({ ignore: true })).services).toEqual([]);
    const kept = memory.items[keyOf(app)];
    const quiet = { ...memory, items: { [keyOf(app)]: { ...kept!, quietUntil: at(99) } } };
    expect(part(see(quiet), app)?.light).toBe("muted");
  });

  it("claim nothing while CustosHome does not answer", () => {
    const memory = remember(EMPTY, answer([thing(DOCKER, "garden/app")]), at(0));
    const state = see(memory, { failure: { why: "unreachable", since: at(5) } });
    expect(state.services.map((s) => s.light)).toEqual(["muted"]);
  });

  it("mark a value outside its limits, a person's limits first", () => {
    const nas = source("ugreen");
    const sensor = {
      id: "ugreen:storage",
      item: "ugreen:system",
      name: "Storage",
      name_de: "Speicher",
      value: 91,
      unit: "%",
      normal: { max: 90 },
      source: nas,
    };
    const memory = remember(EMPTY, answer([thing(nas, "system")], { sensors: [sensor] }), at(0));
    expect(see(memory).services[0]?.light).toBe("warn");
    const settings = { ...USUAL, sensors: { [keyOf(sensor)]: { max: 95 } } };
    expect(see(memory, { settings }).services[0]?.light).toBe("good");
  });

  it("mark a yes or no only against what a person or the package calls normal", () => {
    const box = source("fritzbox");
    const wifi = (value: boolean, normal?: Sensor["normal"]): Sensor => ({
      id: "fritzbox:wifi/1/on",
      item: "fritzbox:box",
      name: "Fallback",
      name_de: "Fallback",
      value,
      unit: null,
      source: box,
      ...(normal ? { normal } : {}),
    });
    const light = (sensor: Sensor, is?: boolean) => {
      const memory = remember(EMPTY, answer([thing(box, "box")], { sensors: [sensor] }), at(0));
      const sensors = is === undefined ? {} : { [keyOf(sensor)]: { is } };
      return see(memory, { settings: { ...USUAL, sensors } }).services[0]?.light;
    };
    expect(light(wifi(true))).toBe("good");
    expect(light(wifi(true), false)).toBe("warn");
    expect(light(wifi(false), false)).toBe("good");
    expect(light(wifi(false, { is: true }))).toBe("warn");
    expect(light(wifi(false, { is: true }), false)).toBe("good");
  });

  it("keep the normal state of a yes or no, also from a page that does not send it", () => {
    const key = "fritzbox||fritzbox:wifi/1/on";
    const value = { key, watch: true, min: null, max: null };
    const choice = (more: object) =>
      readChoice({ watch: true, items: [], values: [{ ...value, ...more }] });
    expect(choose(USUAL, "fritzbox|", choice({ is: false })!).sensors).toEqual({
      [key]: { is: false },
    });
    expect(choose(USUAL, "fritzbox|", choice({})!).sensors).toEqual({});
    expect(choice({ is: "no" })).toBeNull();
  });
});

describe("the list of faults", () => {
  const app = thing(DOCKER, "garden/app");
  const broken = { ...app, ...down("stopped") };
  const key = keyOf(app);
  const start = remember(EMPTY, answer([app]), at(0));
  const bad = again(start, answer([broken]));
  const open = follow(NO_CASES, bad, USUAL, at(12));
  const ends = (cases: Cases) => cases.settled.map((c) => [c.end, c.since, c.to]);

  it("settles a fault with its beginning, its end and its note", () => {
    expect(Object.keys(open.open)).toEqual([key]);
    const noted = { ...bad, items: { [key]: { ...bad.items[key]!, note: "Disk was full." } } };
    const fine = remember(noted, answer([app]), at(20));
    const after = follow(open, fine, USUAL, at(20));
    expect(after.open).toEqual({});
    expect(ends(after)).toEqual([["good", at(10), at(20)]]);
    const [settled] = settledOf(after, { memory: fine, help: [], language: "en" });
    expect(settled).toMatchObject({
      service: { name: "Garden" },
      part: { id: toSlug(key), light: "bad", note: "Disk was full." },
    });
    // Nothing is settled twice, and it outlives the entry.
    expect(ends(follow(after, EMPTY, USUAL, at(30)))).toHaveLength(1);
  });

  it("does not call a fault settled while nobody can look", () => {
    const failed = answer([], { failed: [{ ...DOCKER, reason: "too slow" }] });
    const blind = again(bad, failed, TIMES, 20);
    const waiting = follow(open, blind, USUAL, at(22));
    expect(ends(waiting)).toEqual([]);
    const back = again(blind, answer([broken]), TIMES, 30);
    expect(follow(waiting, back, USUAL, at(32)).open[key]?.since).toBe(at(10));
  });

  it("says when the connection is gone, the entry is not watched, or may be off", () => {
    const other = thing(source("omada"), "controller");
    const gone = again(bad, answer([other]), TIMES, 20);
    expect(ends(follow(open, gone, USUAL, at(22)))).toEqual([["gone", at(10), at(22)]]);
    const set = (more: object) => ({ ...USUAL, items: { [key]: more } });
    expect(ends(follow(open, bad, set({ ignore: true }), at(22)))[0]?.[0]).toBe("unwatched");
    expect(ends(follow(open, bad, set({ mayBeOff: true }), at(22)))[0]?.[0]).toBe("allowed");
  });

  it("counts no effect of another fault, and a value around its limit once", () => {
    const nas = source("ugreen");
    const value = (now: number) => ({
      ...start,
      items: remember(EMPTY, answer([thing(nas, "system")]), at(0)).items,
      sensors: [
        {
          id: "ugreen:storage",
          item: "ugreen:system",
          name: "Storage",
          name_de: "Speicher",
          value: now,
          unit: "%",
          normal: { max: 90 },
          source: nas,
        },
      ],
    });
    let cases = NO_CASES;
    [91, 89, 92, 88].forEach((now, i) => {
      cases = follow(cases, value(now), USUAL, at(i * 5));
    });
    expect(ends(cases)).toEqual([["good", at(0), at(15)]]);

    const omada = thing(source("omada"), "controller", down("not_reachable"));
    const container = thing(DOCKER, "net/omada", {
      ...image("mbentley/omada-controller"),
      ...down("stopped"),
    });
    const both = remember(EMPTY, answer([omada, container]), at(0));
    expect(Object.keys(follow(NO_CASES, both, USUAL, at(0)).open)).toEqual([keyOf(container)]);
  });
});

describe("a fault somebody accepted", () => {
  const app = thing(DOCKER, "garden/app");
  const key = keyOf(app);
  const sick = (...reasons: Item["reasons"]): Item => ({ ...app, status: "degraded", reasons });
  const unhealthy = sick({ id: "unhealthy" });
  const accept = (memory: Memory, name = key): Memory => {
    const kept = memory.items[name]!;
    const known = acceptance(kept, memory.sensors, { by: "Sam", at: at(5) });
    return { ...memory, items: { ...memory.items, [name]: { ...kept, known } } };
  };
  const light = (memory: Memory) => see(memory).services[0]?.light;
  const before = remember(EMPTY, answer([unhealthy]), at(0));
  const accepted = accept(before);

  it("no longer makes its service noticeable, and stays in sight", () => {
    expect(light(before)).toBe("warn");
    expect(light(accepted)).toBe("good");
    expect(light(again(accepted, answer([unhealthy])))).toBe("good");
    expect(part(see(accepted), app)).toMatchObject({ light: "warn", known: { by: "Sam" } });
  });

  it("is reported again once its state has changed", () => {
    const stopped = { ...app, ...down("stopped") };
    expect(light(again(accepted, answer([stopped])))).toBe("bad");
    const back = again(again(accepted, answer([app]), 1), answer([unhealthy]), TIMES, 20);
    expect(light(back)).toBe("warn");
    expect(back.items[key]?.known).toBeUndefined();
  });

  it("waits while nobody can look, which is no change of its state", () => {
    const failed = answer([], { failed: [{ ...DOCKER, reason: "too slow" }] });
    const blind = again(accepted, failed);
    expect(part(see(blind), app)).toMatchObject({ light: "muted" });
    expect(light(again(blind, answer([unhealthy]), TIMES, 20))).toBe("good");
  });

  it("is only about what was wrong then, not about more of it", () => {
    const on = (then: string, now: string, id = "number_not_registered") => {
      const was = accept(remember(EMPTY, answer([sick({ id, detail: then })]), at(0)));
      return light(again(was, answer([sick({ id, detail: now })]), 1));
    };
    expect(on("2 of 10", "1 of 10")).toBe("good");
    expect(on("1 of 10", "2 of 10")).toBe("warn");
    expect(on("3 open, 0 critical, 1 high", "3 open, 1 critical, 0 high")).toBe("warn");
    expect(on("zha, hue", "hue", "integration_failed")).toBe("good");
    expect(on("zha", "zha, hue", "integration_failed")).toBe("warn");
    expect(on("Exited (1) 2 hours ago", "Exited (1) 3 hours ago", "other")).toBe("good");
    const two = sick({ id: "unhealthy" }, { id: "other" });
    expect(light(again(accepted, answer([two]), 1))).toBe("warn");
  });

  it("takes the values along that say the same, but no others", () => {
    const value = (id: string, now: boolean): Sensor => ({
      id: `homey:${id}`,
      item: "homey:core",
      name: id,
      name_de: id,
      value: now,
      unit: null,
      normal: { is: true },
      source: source("homey"),
    });
    const core = { ...thing(source("homey"), "core"), ...sick({ id: "x" }), id: "homey:core" };
    const item: Item = { ...core, source: source("homey") };
    const said = (b: boolean) => answer([item], { sensors: [value("a", false), value("b", b)] });
    const memory = accept(remember(EMPTY, said(true), at(0)), keyOf(item));
    expect(light(memory)).toBe("good");
    expect(light(again(memory, said(false), 1))).toBe("warn");
  });

  it("keeps the mark of an older version, for the fault it has now", () => {
    const kept = { ...before.items[key]!, known: { by: "Sam", at: at(1) } };
    const old = { ...before, items: { [key]: kept } };
    expect(light(old)).toBe("good");
    expect(light(again(old, answer([unhealthy]), 1))).toBe("good");
    expect(light(again(old, answer([{ ...app, ...down("stopped") }])))).toBe("bad");
  });

  it("is settled, and open again when taken back", () => {
    const open = follow(NO_CASES, before, USUAL, at(0));
    const closed = follow(open, accepted, USUAL, at(5));
    expect(closed.open).toEqual({});
    expect(closed.settled.map((c) => c.end)).toEqual(["known"]);
    const back = follow(closed, before, USUAL, at(6));
    expect(Object.keys(back.open)).toEqual([key]);
    expect(back.settled).toEqual([]);
  });
});

describe("a value somebody accepted", () => {
  const box = source("fritzbox");
  const handset = (id: number, value: boolean, name = `Handset ${String(id)}`): Sensor => ({
    id: `fritzbox:handset/${String(id)}`,
    item: "fritzbox:box",
    name,
    name_de: name,
    value,
    unit: null,
    normal: { is: true },
    source: box,
  });
  const known = (value: number | boolean) => ({ known: { by: "Sam", at: at(1), value } });
  const home = (sensors: Sensor[], marks: Memory["marks"] = {}) => ({
    ...remember({ ...EMPTY, marks }, answer([thing(box, "box")], { sensors }), at(0)),
  });
  const light = (memory: Memory) => see(memory).services[0]?.light;
  const spare = keyOf(handset(2, false));

  it("no longer makes its service noticeable, while the others still do", () => {
    expect(light(home([handset(1, true), handset(2, false)]))).toBe("warn");
    const marks = { [spare]: known(false) };
    const fine = home([handset(1, true), handset(2, false, "Renamed")], marks);
    expect(light(fine)).toBe("good");
    expect(see(fine).services[0]?.parts.at(-1)?.values?.[1]).toMatchObject({
      odd: true,
      accepted: true,
      known: { by: "Sam" },
    });
    expect(light(home([handset(1, false), handset(2, false)], marks))).toBe("warn");
  });

  it("stands with its entry, the handsets beside the phone numbers", () => {
    const number = { ...handset(7, true), id: "fritzbox:number/7", item: "fritzbox:telephony" };
    const uptime = { ...handset(8, true), id: "fritzbox:uptime", value: 5, normal: {} };
    const said = answer([thing(box, "box"), thing(box, "telephony")], {
      sensors: [uptime, number, handset(2, false)],
    });
    const memory = remember(EMPTY, said, at(0));
    const shown = see(memory, { language: "de" }).services[0]?.parts ?? [];
    expect(shown.map((p) => [p.name, p.light, p.values?.length])).toEqual([
      ["box", "good", 1],
      ["Telefonie", "warn", 2],
    ]);
    expect(shown[1]).toMatchObject({ byValue: true });
    expect(shown[1]?.since).toBeUndefined();

    // Once over, it is found at the same entry.
    const open = follow(NO_CASES, memory, USUAL, at(0));
    const fine = { ...memory, sensors: [handset(2, true)] };
    const over = follow(open, fine, USUAL, at(5));
    const [settled] = settledOf(over, { memory: fine, help: [], language: "de" });
    expect(settled?.part).toMatchObject({ id: shown[1]?.id, name: "Telefonie", byValue: true });

    // Without telephony among the watched entries they stay at the box.
    const settings = {
      ...USUAL,
      items: { [keyOf(thing(box, "telephony"))]: { ignore: true as const } },
    };
    expect(see(memory, { settings }).services[0]?.parts[0]).toMatchObject({ byValue: true });
  });

  it("comes with what in order means, as long as that is known", () => {
    const omada = source("omada");
    const ap = { ...thing(omada, "A8-42"), kind: "device" as const };
    const wan = { ...thing(omada, "wan/24-2F/1"), kind: "other" as const };
    const other = thing(source("homey"), "core");
    const fine = (items: Item[], more = {}) =>
      parts(see(remember(EMPTY, answer(items), at(0)), more)).map((p) => p.fine);
    expect(fine([ap, wan]).join(" ")).toMatch(/internet port.*manages the device/u);
    expect(fine([other], { language: "de" })).toEqual(["CustosHome meldet dafür keine Störung."]);
    expect(fine([{ ...ap, ...down("disconnected") }])).toEqual([undefined]);
  });

  it("does not hide behind a muted entry, and leaves a fault of the entry in front", () => {
    const memory = home([handset(2, false)]);
    const key = keyOf(thing(box, "box"));
    const quiet = { ...memory.items[key]!, quietUntil: at(99) };
    const [muted] = see({ ...memory, items: { [key]: quiet } }).services[0]?.parts ?? [];
    expect(muted).toMatchObject({ light: "warn", byValue: true });
    expect(muted?.quietUntil).toBeUndefined();
    const broken = { ...memory.items[key]!, status: "down" as const };
    const [bad] = see({ ...memory, items: { [key]: broken } }).services[0]?.parts ?? [];
    expect(bad?.light).toBe("bad");
    expect(bad?.byValue).toBeUndefined();
  });

  it("stays accepted after it was fine in between", () => {
    const marks = { [spare]: known(false) };
    const between = remember(
      home([handset(2, false)], marks),
      answer([thing(box, "box")], { sensors: [handset(2, true)] }),
      at(5),
    );
    const back = remember(
      between,
      answer([thing(box, "box")], { sensors: [handset(2, false)] }),
      at(10),
    );
    expect(light(back)).toBe("good");
  });

  it("is reported again when a number gets clearly worse", () => {
    const disk = (value: number): Sensor => ({
      ...handset(3, true),
      value,
      unit: "%",
      normal: { max: 90 },
    });
    const marks = { [keyOf(disk(0))]: known(91) };
    expect([91, 94, 97].map((value) => light(home([disk(value)], marks)))).toEqual([
      "good",
      "good",
      "warn",
    ]);
  });

  it("moves from the open faults to the settled ones, and mutes for a while", () => {
    const open = follow(NO_CASES, home([handset(2, false)]), USUAL, at(0));
    expect(Object.keys(open.open)).toEqual([spare]);
    const accepted = home([handset(2, false)], { [spare]: known(false) });
    expect(follow(open, accepted, USUAL, at(5)).settled[0]?.end).toBe("known");
    const muted = home([handset(2, false)], { [spare]: { quietUntil: at(99) } });
    expect(light(muted)).toBe("good");
    expect(Object.keys(follow(open, muted, USUAL, at(5)).open)).toEqual([spare]);
  });
});

describe("the made-up home", () => {
  it("shows one broken container, its effect, a full disk and new versions", async () => {
    const said = await demoHome.ask();
    const looked = Object.fromEntries(
      await Promise.all(
        said.items.flatMap((item) =>
          item.lookup
            ? [
                demoNewest(item).then((found) => [
                  lookupKey(item.lookup!),
                  { at: at(0), digests: ["sha256:0a"], found },
                ]),
              ]
            : [],
        ),
      ),
    );
    const memory = remember(demoMemory(Date.parse(at(0))), said, at(0));
    const state = see(memory, {
      settings: DEMO_SETTINGS,
      help: await demoHome.help(),
      looked,
      language: "de",
    });
    expect(parts(state).filter((p) => p.light === "bad")).toHaveLength(1);
    expect(parts(state).filter((p) => p.light === "warn")).toHaveLength(1);
    expect(parts(state).filter((p) => p.cause)).toHaveLength(1);
    expect(state.services.filter((s) => s.newer).map((s) => s.name)).toEqual([
      "Home Assistant",
      "Jellyfin",
    ]);
    // Every trouble there comes with a way out.
    for (const { light, troubles } of parts(state))
      if (light === "bad") expect(troubles.every((t) => t.help?.steps.length)).toBe(true);
  });
});

describe("the choice in the Workbench", () => {
  it("keeps what differs from the usual, only for its own connection", () => {
    const app = thing(DOCKER, "garden/app");
    const memory = remember(EMPTY, answer([app]), at(0));
    const [system] = selectionOf({ memory, settings: USUAL, language: "en", help: [] }).systems;
    expect(system).toMatchObject({ watch: true, items: [{ usual: "Garden", watch: true }] });
    const key = keyOf(app);
    const choice = readChoice({
      watch: true,
      address: "",
      items: [
        { key, watch: true, mayBeOff: true, service: "" },
        { key: "omada||omada:x", watch: false, mayBeOff: false, service: "" },
      ],
      values: [],
    });
    const settings = choose(USUAL, "docker|", choice!);
    expect(settings.items).toEqual({ [key]: { mayBeOff: true } });
    expect(readChoice({ watch: true, address: "", items: [{ key }], values: [] })).toBeNull();
  });

  it("says how each entry is now and what its system can report", async () => {
    const memory = demoMemory(Date.parse(at(0)));
    const known = { memory, settings: DEMO_SETTINGS, language: "de", help: await demoHome.help() };
    const docker = selectionOf(known).systems.find((s) => s.package === "docker");
    expect(docker?.reports.map((r) => r.name)).toEqual(["Container läuft nicht"]);
    const item = (name: string) => docker?.items.find((i) => i.name === name);
    expect(item("omada")).toMatchObject({ light: "bad", trouble: "Container läuft nicht" });
    expect(item("import")).toMatchObject({ light: "good", off: true });
    expect(item("db")?.trouble).toBeUndefined();
  });
});

describe("newer versions", () => {
  it("tell a fixed version from a tag that moves", () => {
    expect(["2026.12.2", "v4.8.3", "1.2.3-alpine"].every(isFixed)).toBe(true);
    expect(["latest", "next", "17", "4.8", null].some(isFixed)).toBe(false);
  });

  it("find the highest tag of the same shape", () => {
    const tags = ["2026.12.10", "2026.12.4", "2027.1.0b1", "latest", "2026.12", "v2028.1.1"];
    expect(higherTag("2026.12.2", tags)).toBe("2026.12.10");
    expect(higherTag("2026.12.10", tags)).toBeNull();
  });

  it("compare the image behind a tag that moves, and believe what a system says itself", () => {
    const app = thing(DOCKER, "app", {
      ...image("ghcr.io/example/app", "next"),
      lookup: { from: "image", image: "ghcr.io/example/app", tag: "next" },
    });
    expect(newerThan(app, { digest: "sha256:0a" })).toBeNull();
    expect(newerThan(app, { digest: "sha256:0b", version: "2.0.0" })).toBe("2.0.0");
    expect(newerThan(app, { digest: "sha256:0b" })).toBe("");
    expect(newerThan({ ...app, reported: { update: true, version: "3" } }, undefined)).toBe("3");
  });

  it("ask a registry with the free token it hands out, page by page", async () => {
    const asked: string[] = [];
    const find = findOnline(async (input, init) => {
      const url = String(input);
      asked.push(url);
      if (url.startsWith("https://auth.example.org/")) return Response.json({ token: "free" });
      if (new Headers(init?.headers).get("authorization") !== "Bearer free")
        return new Response(null, {
          status: 401,
          headers: { "www-authenticate": 'Bearer realm="https://auth.example.org/token"' },
        });
      return url.includes("last=")
        ? Response.json({ tags: ["1.10.0"] })
        : Response.json(
            { tags: ["1.2.0"] },
            { headers: { link: '</v2/example/app/tags/list?last=1.2.0&n=1000>; rel="next"' } },
          );
    });
    const item = thing(DOCKER, "app", {
      lookup: { from: "image", image: "ghcr.io/example/app", tag: "1.2.0" },
    });
    expect(await find(item)).toEqual({ version: "1.10.0", higher: ["1.10.0"] });
    expect(asked).toContain("https://ghcr.io/v2/example/app/tags/list?last=1.2.0&n=1000");
  });

  it("find how people write the name of an image, and nothing else", async () => {
    const pro = "docker.io/example/broker-pro";
    expect(spelling(pro, "The image for Broker PRO, see https://x.org/Broker-Pro")).toBe(
      "Broker PRO",
    );
    expect(spelling("docker.io/zwavejs/zwave-js-ui", "# Z-Wave JS UI")).toBe("Z-Wave JS UI");
    for (const text of ["docker pull example/Broker-Pro", "broker-pro", "Debian", null])
      expect(spelling(pro, text)).toBeNull();

    const item = thing(DOCKER, "app", {
      lookup: { from: "image", image: pro, tag: "1.2.0" },
    });
    const asked: string[] = [];
    const find = findOnline(async (input) => {
      asked.push(String(input));
      return Response.json(
        String(input).endsWith("/tags/list?n=1000")
          ? { tags: ["1.2.0"] }
          : { description: "Broker Pro for everyone" },
      );
    });
    expect(await find(item, [], true)).toEqual({ version: null, name: "Broker Pro" });
    expect(asked).toContain("https://hub.docker.com/v2/repositories/example/broker-pro/");
    asked.length = 0;
    expect(await find(item)).toEqual({ version: null });
    expect(asked).toHaveLength(1);
  });

  it("name the version among the tags of one image", () => {
    expect(versionAmong(["latest", "2", "2.17", "2.17.1", "sha-1a2b3c4"])).toBe("2.17.1");
    expect(versionAmong(["v1.0.3", "latest"])).toBe("v1.0.3");
    expect(versionAmong(["latest", "2", "3-nightly"])).toBeNull();
  });

  /** A registry, Docker Hub and GitHub, answering by the end of the address. */
  const online = (answers: Record<string, unknown>, digest = "sha256:0b") =>
    findOnline(async (input, init) => {
      if (init?.method === "HEAD")
        return new Response(null, { headers: { "docker-content-digest": digest } });
      const found = Object.entries(answers).find(([end]) => String(input).endsWith(end));
      return found ? Response.json(found[1]) : new Response(null, { status: 404 });
    });
  const moving = (name: string, version: string | null) =>
    thing(DOCKER, "app", {
      ...image(name),
      version,
      lookup: { from: "image", image: name, tag: "latest" },
    });
  const labelled = (labels: Record<string, string>) => ({
    "manifests/sha256:0b": {
      manifests: [{ digest: "sha256:0c", platform: { os: "linux", architecture: "amd64" } }],
    },
    "manifests/sha256:0c": { config: { digest: "sha256:0d" } },
    "blobs/sha256:0d": { config: { Labels: labels } },
  });

  it("read number and release of the new image from its labels", async () => {
    const app = moving("lscr.io/example/app", "v1.0.2");
    const labels = {
      "org.opencontainers.image.version": "v1.0.4",
      "org.opencontainers.image.source": "https://github.com/example/docker-app.git",
    };
    const release = { "example/docker-app/releases/tags/v1.0.4": {} };
    const found = await online({ ...labelled(labels), ...release })(app, ["sha256:0a"]);
    expect(newerThan(app, found)).toBe("v1.0.4");
    expect(found.link).toBe("https://github.com/example/docker-app/releases/tag/v1.0.4");
    // Without that release: all of them. Foreign text never becomes an address.
    const all = await online(labelled(labels))(app, ["sha256:0a"]);
    expect(all.link).toBe("https://github.com/example/docker-app/releases");
    const bad = { ...labels, "org.opencontainers.image.source": "https://evil.example.org/a/b" };
    expect((await online(labelled(bad))(app, ["sha256:0a"])).link).toBeUndefined();
    // What Ubuntu says about itself is not the version of an app built on it.
    const ubuntu = { ...labels, "org.opencontainers.image.ref.name": "ubuntu" };
    expect((await online(labelled(ubuntu))(app, ["sha256:0a"])).version).toBeNull();
  });

  it("learn from Docker Hub which version runs and which is newer", async () => {
    const app = moving("docker.io/example/app", null);
    const hub = {
      next: null,
      results: [
        { name: "latest", digest: "sha256:0b" },
        { name: "2.17.1", digest: "sha256:0b" },
        { name: "2.16.0", digest: "sha256:0a" },
      ],
    };
    const answers = { "tags?page_size=100&page=1": hub, "example/app/releases/tags/v2.17.1": {} };
    const found = await online(answers)(app, ["sha256:0a"]);
    const memory = remember(EMPTY, answer([app]), at(0));
    const looked = { [lookupKey(app.lookup!)]: { at: at(0), digests: ["sha256:0a"], found } };
    const row = (more: Partial<Memory> = {}, seen = looked) => {
      const state = see({ ...memory, ...more }, { looked: seen });
      return { ...parts(state).flatMap((p) => p.versions ?? [])[0], up: state.services[0]?.newer };
    };
    expect(row()).toMatchObject({
      running: "2.16.0",
      newer: "2.17.1",
      by: "image",
      tag: "latest",
      link: "https://github.com/example/app/releases/tag/v2.17.1",
      up: true,
    });
    const skipped = { [keyOf(app)]: { by: "Sam", at: at(1), version: "2.17.1" } };
    expect(row({ skipped })).toMatchObject({ skipped: { by: "Sam" }, up: false });
    expect(remember({ ...memory, skipped }, answer([app]), at(2)).skipped).toEqual(skipped);
  });

  it("stand with their entry, and on a page of their own only when there is something newer", () => {
    const omada = source("omada");
    const device = (id: string, newer: string | null) =>
      thing(omada, id, { version: "1.0", reported: { update: newer !== null, version: newer } });
    const seen = (items: Item[], more: Partial<Memory> = {}) =>
      parts(see({ ...remember(EMPTY, answer(items), at(0)), ...more }));
    const ap = device("ap", null);
    const sw = device("switch", "1.1");
    expect(seen([ap]).map((p) => [p.what, p.version?.running])).toEqual([["item", "1.0"]]);
    expect(
      seen([ap, sw])
        .at(-1)
        ?.versions?.map((v) => v.name),
    ).toEqual(["switch"]);
    // Skipped it stays there, or nobody could take that back.
    const skipped = { [keyOf(sw)]: { by: "Sam", at: at(1), version: "1.1" } };
    expect(seen([ap, sw], { skipped }).at(-1)?.versions).toHaveLength(1);
  });

  it("join an app and its container, with exactly what runs beside what is newer", () => {
    const app = thing(source("omada"), "controller", { version: "6.3.0.45" });
    const container = thing(DOCKER, "net/omada", {
      ...image("mbentley/omada-controller", "6.3"),
      version: "6.3",
      lookup: { from: "image", image: "docker.io/mbentley/omada-controller", tag: "6.3" },
    });
    const looked = {
      [lookupKey(container.lookup!)]: {
        at: at(0),
        digests: ["sha256:0a"],
        found: { digest: "sha256:0b", version: "6.3.0.112" },
      },
    };
    const seen = (first: Item, more: Parameters<typeof see>[1] = { looked }) =>
      parts(see(remember(EMPTY, answer([first, container]), at(0)), more));
    const joined = { name: "controller", running: "6.3.0.45", newer: "6.3.0.112", by: "image" };
    const [mine, its, page] = seen(app);
    expect(page?.versions).toEqual([expect.objectContaining(joined)]);
    expect([mine?.version, its?.version]).toEqual([page?.versions?.[0], page?.versions?.[0]]);
    // Both say the same: one line for two entries.
    const reported = { ...app, reported: { update: true, version: "6.3.0.112" } };
    expect(seen(reported).at(-1)?.versions).toMatchObject([
      { also: { id: toSlug(keyOf(container)), newer: "6.3.0.112" } },
    ]);
    // Another version is another program.
    expect(seen({ ...app, version: "5.9.1" }).at(-1)?.versions?.[0]?.running).toBe("6.3");
    // Why nothing is known about a newer one.
    expect(seen(app, {}).map((p) => p.version?.why)).toEqual(["waiting", "waiting"]);
    const settings = { ...USUAL, lookUp: false };
    expect(seen(app, { settings })[1]?.version?.why).toBe("off");
    expect(parts(see(remember(EMPTY, answer([app]), at(0)))).map((p) => p.version?.why)).toEqual([
      "silent",
    ]);
  });

  it("join what GitHub and the image say about one app, and skip both", () => {
    const app = thing(source("adguard_home"), "server", {
      version: "v1.0.2",
      lookup: { from: "github", repo: "AdguardTeam/AdGuardHome" },
    });
    const container = thing(DOCKER, "dns/adguard", {
      ...image("adguard/adguardhome"),
      version: "v1.0.2",
      lookup: { from: "image", image: "docker.io/adguard/adguardhome", tag: "latest" },
    });
    const memory = remember(EMPTY, answer([app, container]), at(0));
    const page = (named: string | null, skipped: Memory["skipped"] = {}) => {
      const looked = {
        [lookupKey(app.lookup!)]: { at: at(0), digests: [], found: { version: "v1.0.3" } },
        [lookupKey(container.lookup!)]: {
          at: at(0),
          digests: ["sha256:0a"],
          found: { digest: "sha256:0b", version: named },
        },
      };
      return parts(see({ ...memory, skipped }, { looked })).at(-1)?.versions;
    };
    // The image writes the number with or without "v", or not at all.
    for (const named of ["v1.0.3", "1.0.3", null])
      expect(page(named)).toMatchObject([
        { newer: "v1.0.3", by: "release", also: { newer: named ?? "" } },
      ]);
    expect(page("1.0.4")).toHaveLength(2);
    const mine = { [keyOf(app)]: { by: "Sam", at: at(1), version: "v1.0.3" } };
    const its = { [keyOf(container)]: { by: "Sam", at: at(1), version: "1.0.3" } };
    expect(page("1.0.3", mine)?.[0]?.skipped).toBeUndefined();
    expect(page("1.0.3", { ...mine, ...its })?.[0]?.skipped).toMatchObject({ by: "Sam" });
  });

  it("name whom they ask", () => {
    const hosts = ["api.github.com"];
    expect(askedHosts(moving("lscr.io/example/app", null))).toEqual(["ghcr.io", ...hosts]);
    expect(askedHosts(moving("docker.io/example/app", null))).toContain("hub.docker.com");
    expect(askedHosts(thing(DOCKER, "app"))).toEqual([]);
  });

  it("stay skipped until the next one, also without a number", () => {
    const app = moving("ghcr.io/example/app", null);
    const skip = { by: "Sam", at: at(1), version: "", digest: "sha256:0b" };
    const memory = { ...remember(EMPTY, answer([app]), at(0)), skipped: { [keyOf(app)]: skip } };
    const up = (digest: string) => {
      const looked = { at: at(0), digests: ["sha256:0a"], found: { digest } };
      return see(memory, { looked: { [lookupKey(app.lookup!)]: looked } }).services[0]?.newer;
    };
    expect(up("sha256:0b")).toBe(false);
    expect(up("sha256:0c")).toBe(true);
  });
});

describe("the answer of CustosHome", () => {
  const home = (fetcher: typeof fetch) =>
    custosHome({ url: "https://home.example.org", key: "made-up", fetch: fetcher });

  it("is read tolerantly: what does not fit is left out", async () => {
    const said = await home(async (input) =>
      String(input).endsWith("/sensors/list")
        ? new Response(null, { status: 404 })
        : Response.json({
            data: {
              items: [thing(DOCKER, "app"), { id: "docker:x" }, "nonsense"],
              sources: [DOCKER],
              failed: [{ ...source("omada"), reason: "no answer in time" }],
            },
          }),
    ).ask();
    expect(said.items.map((i) => i.id)).toEqual(["docker:app"]);
    expect(said.sensors).toEqual([]);
    expect(said.failed[0]).toMatchObject({ package: "omada", reason: "no answer in time" });
  });

  it("is read with the labels of an app, as text from a stranger", async () => {
    const said = async (labels: object, kind = "container") => {
      const items = [{ ...thing(DOCKER, "app"), kind, labels }];
      const data = { items, sources: [DOCKER], failed: [] };
      return (await home(async () => Response.json({ data })).ask()).items[0]?.app;
    };
    const mine = { "de.basis-app.schema": "1", "de.basis-app.id": "domusarca" };
    const title = "org.opencontainers.image.title";
    const from = "org.opencontainers.image.source";
    expect(
      await said({ ...mine, [title]: "DomusArca", [from]: "https://github.com/example/arca" }),
    ).toEqual({ id: "domusarca", name: "DomusArca", repo: "example/arca" });
    expect(
      await said({ ...mine, [title]: `A\n${"b".repeat(99)}`, [from]: "https://example.org/a/b" }),
    ).toEqual({ id: "domusarca", name: `A ${"b".repeat(58)}` });
    expect(await said({ [title]: "Ubuntu" })).toBeUndefined();
    expect(await said({ ...mine, "de.basis-app.schema": "2" })).toBeUndefined();
    expect(await said({ ...mine, "de.basis-app.id": "../Arca" })).toBeUndefined();
    expect(await said(mine, "device")).toBeUndefined();
  });

  it("is read with the address of a system, and calls entities what CustosHome calls devices", async () => {
    const { ask } = home(async (input) => {
      const from = {
        ...source("home_assistant"),
        address: "https://ha.example.org/?token=made-up",
      };
      const value = { item: "home_assistant:core", value: 78, source: from };
      return Response.json({
        data: String(input).endsWith("/sensors/list")
          ? {
              sensors: [
                { ...value, id: "home_assistant:unreachable", name: "Devices not reachable" },
                {
                  ...value,
                  id: "home_assistant:unreachable_devices",
                  name: "Devices not reachable",
                  affected: [
                    { id: "a", name: "Door", detail: "Cellar", path: "/config/devices/device/a" },
                    { id: "b", name: "Valve", path: "//evil.example.org" },
                    { id: "c", name: "Lamp", link: "javascript:alert(1)" },
                    { id: "d" },
                  ],
                },
                {
                  ...value,
                  id: "home_assistant:updates",
                  name: "Updates waiting",
                  source: { ...from, address: "javascript:alert(1)" },
                },
              ],
            }
          : { items: [], sources: [], failed: [] },
      });
    });
    const [unreachable, devices, updates] = (await ask()).sensors;
    expect(unreachable).toMatchObject({
      name: "Entities not reachable",
      name_de: "Nicht erreichbare Entitäten",
      source: { address: "https://ha.example.org" },
    });
    expect(devices?.name).toBe("Devices not reachable");
    expect(devices?.affected).toEqual([
      { id: "a", name: "Door", detail: "Cellar", path: "/config/devices/device/a" },
      { id: "b", name: "Valve" },
      { id: "c", name: "Lamp" },
    ]);
    expect(updates?.name).toBe("Updates waiting");
    expect(updates?.source).not.toHaveProperty("address");
  });

  it.each([
    [401, "refused"],
    [404, "no-service"],
    [502, "unreachable"],
    [200, "unusable"],
  ])("with status %i says why: %s", async (status, why) => {
    const failed = await home(async () => new Response("{}", { status }))
      .ask()
      .catch((e: unknown) => e);
    expect(failed).toBeInstanceOf(HomeError);
    expect((failed as HomeError).why).toBe(why);
  });
});

it("puts any key into an address and back", () => {
  const key = "docker|nas|docker:garden/app~1%2F ü";
  expect(toSlug(key)).toMatch(/^[\w.~!'()*-]+$/u);
  expect(fromSlug(toSlug(key))).toBe(key);
  expect(fromSlug("~zz")).toBe("");
});
