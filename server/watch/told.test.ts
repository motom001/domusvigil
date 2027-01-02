import { randomBytes } from "node:crypto";
import { memoryStore } from "@basis-app/server";
import { createLog } from "@basis-app/workbench/server";
import { createMonitor } from "./monitor.ts";

const DOCKER = { package: "docker", connection: null, name: "Docker" };
const BOX = { package: "box", connection: null, name: "Box" };
const MINUTE = 60_000;
const ACCESS = "made-up-access-4711";

describe("the log", () => {
  const app = {
    id: "docker:app",
    name: "app",
    kind: "container",
    status: "ok",
    reasons: [] as object[],
    version: "1.2.0",
    lookup: { from: "image", image: "ghcr.io/example/app", tag: "1.2.0" },
    image: { name: "ghcr.io/example/app", tag: "1.2.0", digest: "sha256:0a" },
    source: DOCKER,
  };
  const start = async () => {
    let now = Date.parse("2026-01-10T12:00:00Z");
    const home = { item: app, failed: [] as object[], answers: true, registry: true };
    const log = createLog({ out: () => {}, clock: () => now });
    const monitor = createMonitor({
      store: memoryStore().settings,
      key: randomBytes(32),
      logger: log.module("watch"),
      clock: () => now,
      sleep: async () => {},
      fetch: async (input) => {
        const url = new URL(String(input));
        if (url.host !== "home.example.org") {
          if (!home.registry) throw new Error("no way out");
          return Response.json({ tags: ["1.3.0"] });
        }
        if (!home.answers) return new Response(null, { status: 500 });
        return Response.json({
          data: { items: [home.item], sources: [DOCKER], failed: home.failed },
        });
      },
    });
    await monitor.connect("https://home.example.org", ACCESS);
    let seen = 0;
    return {
      monitor,
      log,
      home,
      pass: (minutes: number) => (now += minutes * MINUTE),
      /** What was written since the last look, oldest first. */
      news: () => {
        const entries = log.entries({ since: seen }).reverse();
        seen = log.last;
        return entries.map((e) => e.text);
      },
    };
  };
  const SLUG = "docker~7C~7Cdocker~3Aapp";

  it("tells of a check by hand, its result and who asked, even when nothing changed", async () => {
    const { monitor, log, news } = await start();
    news();
    await log.withContext({ account: "Sam" }, () => monitor.check("person"));
    expect(news()).toEqual([
      "Status check by hand started",
      "Status check by hand done: 1 entry and 0 values read, no change",
    ]);
    expect(log.entries({ max: 2 }).map((e) => e.account)).toEqual(["Sam", "Sam"]);
  });

  it("tells of regular checks without news once an hour only", async () => {
    const { monitor, news, pass } = await start();
    news();
    for (let i = 0; i < 11; i += 1) {
      pass(5);
      await monitor.check();
    }
    expect(news()).toEqual([]);
    pass(5);
    await monitor.check();
    expect(news()).toEqual(["Status check by the plan done: 1 entry and 0 values read, no change"]);
  });

  it("tells of every change of an entry, and of systems without an answer", async () => {
    const { monitor, news, home } = await start();
    news();
    home.item = { ...app, status: "down", reasons: [{ id: "stopped" }] };
    await monitor.check();
    expect(news()[0]).toBe("app (Docker): seems down, counts when seen 3 times in a row");
    await monitor.check();
    await monitor.check();
    expect(news()[0]).toBe("app (Docker): now down");
    home.item = { ...app, version: "1.2.1" };
    home.failed = [{ ...BOX, reason: "slow" }];
    await monitor.check();
    const lines = news();
    expect(lines).toContain("app (Docker): in order again");
    expect(lines).toContain("app (Docker): runs version 1.2.1 now, before 1.2.0");
    expect(lines).toContain("Box: gives CustosHome no answer");
    home.failed = [];
    await monitor.check();
    expect(news()).toContain("Box: no longer without an answer");
  });

  it("tells once that CustosHome is silent, every time by hand, and when it is back", async () => {
    const { monitor, news, home } = await start();
    news();
    home.answers = false;
    await monitor.check();
    await monitor.check();
    expect(news()).toEqual([
      "Status check by the plan failed: CustosHome gives no usable answer (unreachable)",
    ]);
    await monitor.check("person");
    expect(news()).toHaveLength(2);
    home.answers = true;
    await monitor.check();
    expect(news()[0]).toBe("CustosHome answers again");
  });

  it("tells of a version search, but not every hour of one that fails again", async () => {
    const { monitor, news, home, pass } = await start();
    expect(news()).toContain("app (Docker): newer version 1.3.0");
    home.registry = false;
    await monitor.lookUpNow();
    await vi.waitFor(async () => expect((await monitor.lookups()).busy).toBe(false));
    expect(news()).toEqual([
      "Version search by hand started: 1 question",
      "app (Docker): newer versions could not be looked up",
      "Version search by hand done: 1 question, 0 with a newer version, 1 without an answer",
    ]);
    pass(61);
    await monitor.check();
    expect(news()).toEqual([expect.stringMatching(/^Status check/u)]);
  });

  it("tells what people change, without the words of a note and without the access", async () => {
    const { monitor, news, log } = await start();
    news();
    await monitor.setNote(SLUG, "the spare one is in the cellar");
    await monitor.setQuiet(SLUG, 4);
    await monitor.setSkipped(SLUG, "Sam", "1.3.0");
    await monitor.setOptions({ minutes: 10 });
    await monitor.setOptions({ minutes: 10 });
    await monitor.choose("docker~7C", { watch: false, address: "", items: [], values: [] });
    await monitor.disconnect();
    expect(news().slice(0, 6)).toEqual([
      "app (Docker): note saved",
      "app (Docker): muted for 4 hours",
      "app (Docker): version 1.3.0 skipped",
      "Settings changed: minutes 5 → 10",
      "Monitoring of Docker changed",
      "Connection to CustosHome removed, with everything remembered about it",
    ]);
    const all = JSON.stringify(log.entries());
    expect(all).not.toContain("cellar");
    expect(all).not.toContain(ACCESS);
  });

  it("gives what runs later by itself to nobody, also when a person set the timer", async () => {
    vi.useFakeTimers();
    try {
      const { monitor, log, pass } = await start();
      monitor.start();
      await vi.advanceTimersByTimeAsync(0);
      await log.withContext({ account: "Sam" }, () => monitor.setOptions({ minutes: 1 }));
      const { last } = log;
      pass(61);
      await vi.advanceTimersByTimeAsync(MINUTE);
      const entries = log.entries({ since: last });
      expect(entries.length).toBeGreaterThan(0);
      expect(entries.every((e) => e.account === undefined)).toBe(true);
      void monitor.stop();
    } finally {
      vi.useRealTimers();
    }
  });
});
