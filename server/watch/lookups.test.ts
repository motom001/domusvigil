import { randomBytes } from "node:crypto";
import { memoryStore } from "@basis-app/server";
import type { LookupChoice, LookupPlan } from "../../shared/watch.ts";
import { slotsOf } from "./lookups.ts";
import { createMonitor } from "./monitor.ts";
import { USUAL, readChecks, readLookups } from "./settings.ts";

const plan = (more: Partial<LookupPlan> = {}): LookupPlan => ({
  every: 24,
  at: "04:00",
  weekday: 1,
  zone: "Europe/Berlin",
  ...more,
});
const slots = (p: LookupPlan, now: string) => {
  const both = slotsOf(p, Date.parse(now));
  return both && [both.last, both.next].map((ms) => new Date(ms).toISOString().slice(0, 16));
};

describe("the plan of the lookups", () => {
  it("goes by the clock on the wall, once a day", () => {
    expect(slots(plan(), "2026-01-10T12:00:00Z")).toEqual(["2026-01-10T03:00", "2026-01-11T03:00"]);
    expect(slots(plan(), "2026-01-10T03:00:00Z")).toEqual(["2026-01-10T03:00", "2026-01-11T03:00"]);
    expect(slots(plan(), "2026-01-10T02:59:59Z")).toEqual(["2026-01-09T03:00", "2026-01-10T03:00"]);
  });

  it("keeps the time of day when summer time begins", () => {
    expect(slots(plan(), "2026-03-28T12:00:00Z")).toEqual(["2026-03-28T03:00", "2026-03-29T02:00"]);
  });

  it("knows several times a day, one day of the week, and only by hand", () => {
    expect(slots(plan({ every: 6 }), "2026-01-10T12:00:00Z")).toEqual([
      "2026-01-10T09:00",
      "2026-01-10T15:00",
    ]);
    // 10 January 2026 was a Saturday.
    expect(slots(plan({ every: 168, weekday: 7 }), "2026-01-10T12:00:00Z")).toEqual([
      "2026-01-04T03:00",
      "2026-01-11T03:00",
    ]);
    expect(slots(plan({ every: 0 }), "2026-01-10T12:00:00Z")).toBeNull();
  });

  it("is taken only when it makes sense", () => {
    const given = { lookUp: true, ...plan() };
    expect(readLookups(given)).toEqual(given);
    for (const wrong of [{ at: "24:00" }, { every: 5 }, { weekday: 0 }, { zone: "Nowhere/Here" }])
      expect(readLookups({ ...given, ...wrong })).toBeNull();
    expect(readChecks({ minutes: 5 })).toEqual({ minutes: 5 });
    for (const minutes of [0, 61, 1.5, "5"]) expect(readChecks({ minutes })).toBeNull();
  });
});

describe("a lookup", () => {
  const DOCKER = { package: "docker", connection: null, name: "Docker" };
  const item = {
    id: "docker:app",
    name: "app",
    kind: "container",
    status: "ok",
    reasons: [],
    version: "1.2.0",
    lookup: { from: "image", image: "ghcr.io/example/app", tag: "1.2.0" },
    image: { name: "ghcr.io/example/app", tag: "1.2.0", digest: "sha256:0a" },
    source: DOCKER,
  };
  const start = async (options: Partial<LookupChoice> = {}) => {
    let now = Date.parse("2026-01-10T12:00:00Z");
    let works = true;
    const asked: string[] = [];
    const monitor = createMonitor({
      store: memoryStore().settings,
      key: randomBytes(32),
      logger: { debug() {}, info() {}, warn() {}, error() {} } as never,
      clock: () => now,
      fetch: async (input) => {
        const url = new URL(String(input));
        if (url.host === "home.example.org")
          return Response.json({ data: { items: [item], sources: [DOCKER], failed: [] } });
        asked.push(url.host);
        if (!works) throw new Error("no way out");
        return url.host === "ghcr.io"
          ? Response.json({ tags: ["1.3.0"] })
          : new Response(null, { status: 404 });
      },
    });
    const { lookUp, every, at, weekday } = USUAL;
    await monitor.setOptions({
      ...{ lookUp, every, at, weekday, zone: "UTC" },
      ...options,
    });
    await monitor.connect("https://home.example.org", "made-up");
    return {
      monitor,
      asked,
      pass: (hours: number) => (now += hours * 3_600_000),
      breakDown: () => (works = false),
      finished: () => vi.waitFor(async () => expect((await monitor.lookups()).busy).toBe(false)),
    };
  };

  it("runs by the plan, and not in between", async () => {
    const { monitor, asked, pass } = await start();
    const first = asked.length;
    expect(first).toBeGreaterThan(0);
    pass(15);
    await monitor.check();
    expect(asked).toHaveLength(first);
    pass(1);
    await monitor.check();
    expect(asked.length).toBeGreaterThan(first);
    expect((await monitor.lookups()).next).toBe("2026-01-12T04:00:00.000Z");
  });

  it("waits for a person when that is the plan, and writes down every question", async () => {
    const { monitor, asked, finished } = await start({ every: 0 });
    expect(asked).toEqual([]);
    expect(await monitor.lookups()).toMatchObject({
      next: null,
      run: null,
      sources: [{ about: "ghcr.io/example/app:1.2.0", question: "higher", result: "never" }],
    });
    expect(await monitor.lookUpNow()).toBe(true);
    await finished();
    const { run, sources } = await monitor.lookups();
    expect(run).toMatchObject({ by: "person", total: 1, done: 1 });
    expect(run?.to).toBeDefined();
    expect(run?.lines.filter((l) => l.what === "ask")).toHaveLength(asked.length);
    expect(run?.lines[0]).toMatchObject({
      address: "ghcr.io/v2/example/app/tags/list",
      answer: 200,
    });
    expect(run?.lines.at(-1)).toMatchObject({ what: "result", newer: "1.3.0" });
    expect(sources[0]?.result).toBe("newer");
  });

  it("says when nobody answers, and ends all the same", async () => {
    const { monitor, breakDown, finished } = await start({ every: 0 });
    breakDown();
    await monitor.lookUpNow();
    await finished();
    const { run, sources } = await monitor.lookups();
    expect(run?.lines).toMatchObject([{ answer: "none" }, { failed: "no way out" }]);
    expect(sources[0]?.result).toBe("failed");
  });

  it("asks nobody when that is switched off", async () => {
    const { monitor, asked } = await start({ lookUp: false });
    expect(await monitor.lookUpNow()).toBe(false);
    expect((await monitor.lookups()).next).toBeNull();
    expect(asked).toEqual([]);
  });
});
