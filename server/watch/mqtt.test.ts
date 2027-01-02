import { randomBytes } from "node:crypto";
import { memoryStore } from "@basis-app/server";
import { createLog } from "@basis-app/workbench/server";
import { CONFIG_TOPIC, announce } from "./home-assistant.ts";
import { type Idents, identify } from "./idents.ts";
import { createMonitor } from "./monitor.ts";
import type { Message, Report } from "./report.ts";

const DOCKER = { package: "docker", connection: null, name: "Docker" };
const MINUTE = 60_000;
const START = Date.parse("2026-01-10T12:00:00Z");
const thing = (name: string, more: object = {}) => ({
  id: `docker:${name}/app`,
  name,
  kind: "container",
  status: "ok",
  reasons: [] as object[],
  version: null,
  source: DOCKER,
  ...more,
});
const broken = (name: string) =>
  thing(name, { status: "down", reasons: [{ id: "stopped", detail: "stopped an hour ago" }] });
const PUBLISH = "/mqtt/@broker/messages/publish";
const tool = (more: object = {}) => ({
  post: { "x-tool": "mqtt.messages.publish", "x-instance": { id: "broker" }, ...more },
});

/** A made-up CustosHome with the package MQTT and a broker behind it that keeps what is retained. */
function home() {
  const state = {
    items: [thing("garden"), thing("pond")] as object[],
    paths: { [PUBLISH]: tool() } as Record<string, object>,
    answers: true,
    status: 200,
    forbidden: "",
    calls: [] as Message[][],
    retained: new Map<string, string>(),
  };
  const fetcher: typeof fetch = async (input, init) => {
    const { pathname } = new URL(String(input));
    const path = pathname.replace("/rest/v1", "");
    if (!state.answers) throw new Error("no way");
    if (path === "/openapi.json") return Response.json({ paths: state.paths });
    if (path.endsWith("/messages/publish")) {
      if (state.status !== 200) return Response.json({ status: "waiting" }, { status: 202 });
      const { messages } = JSON.parse(String(init?.body)) as { messages: Message[] };
      const no = messages.some(({ topic }) => topic === state.forbidden);
      if (!no) {
        state.calls.push(messages);
        for (const m of messages) if (m.retain) state.retained.set(m.topic, m.payload);
      }
      const results = messages.map(({ topic }) =>
        !no
          ? { topic, ok: true, status: "confirmed" }
          : topic === state.forbidden
            ? { topic, ok: false, status: "refused", error: "not allowed" }
            : { topic, ok: false, status: "not_sent", error: "another one is not allowed" },
      );
      return Response.json({ text: "", data: { results }, ...(no ? { failed: true } : {}) });
    }
    if (path.includes("items"))
      return Response.json({ data: { items: state.items, sources: [DOCKER], failed: [] } });
    return Response.json({ data: {} }, { status: 404 });
  };
  return { state, fetcher };
}

describe("the values for MQTT", () => {
  let end = () => {};
  const start = async (choice = { on: true, homeAssistant: false }) => {
    const { state, fetcher } = home();
    const lines: string[] = [];
    const log = createLog({ out: (line) => lines.push(line) });
    const monitor = createMonitor({
      store: memoryStore().settings,
      key: randomBytes(32),
      logger: log.module("watch"),
      version: "1.0.0",
      address: "https://vigil.example.org",
      fetch: fetcher,
    });
    end = monitor.stop;
    await monitor.connect("https://home.example.org", "made-up-access-4711");
    monitor.start();
    await monitor.setMqtt(choice, "de");
    const sent = () => new Map(state.calls.flat().map((m) => [m.topic, m.payload]));
    return {
      monitor,
      state,
      lines,
      sent,
      value: (topic: string) => JSON.parse(sent().get(`domusvigil/${topic}`) ?? "null") as never,
      /** Until the change counts. */
      see: async (...items: object[]) => {
        state.items = items;
        for (let i = 0; i < 3; i += 1) await monitor.check();
        await vi.advanceTimersByTimeAsync(1000);
      },
    };
  };
  beforeEach(() => {
    vi.useFakeTimers({ now: START });
  });
  afterEach(() => {
    end();
    vi.useRealTimers();
  });

  it("go out neutral, confirmed and not retained, without Home Assistant", async () => {
    const { state, sent, value, monitor } = await start();
    expect([...sent().keys()]).toEqual([
      "domusvigil/status",
      "domusvigil/pruefung",
      "domusvigil/auffaelligkeiten",
      "domusvigil/auffaelligkeiten/liste",
      "domusvigil/updates",
      "domusvigil/updates/liste",
      "domusvigil/verlauf",
      "domusvigil/dienste/garden",
      "domusvigil/dienste/pond",
    ]);
    expect(sent().get("domusvigil/status")).toBe("online");
    expect(value("dienste/garden")).toMatchObject({ zustand: "ok", auffaellig: false });
    expect(state.calls.flat().every((m) => m.qos === 1 && !m.retain)).toBe(true);
    expect(await monitor.mqtt()).toMatchObject({ on: true, count: 9, announced: false });
  });

  it("come again every five minutes, and at once when something changes", async () => {
    const { state, see, value } = await start();
    const before = state.calls.length;
    await vi.advanceTimersByTimeAsync(5 * MINUTE + 1000);
    expect(state.calls.length).toBe(before + 1);
    await see(broken("garden"), thing("pond"));
    expect(value("auffaelligkeiten")).toBe(1);
    expect(value("dienste/garden")).toMatchObject({
      zustand: "stoerung",
      auffaelligkeiten: 1,
      auffaellig: true,
    });
    const { liste } = value("auffaelligkeiten/liste") as Report & { liste: { kennung: string }[] };
    expect(liste).toEqual([
      expect.objectContaining({
        art: "stoerung",
        dienst: "garden",
        link: expect.stringMatching(/^https:\/\/vigil\.example\.org\//u),
      }),
    ]);
    await see(thing("garden"), thing("pond"));
    expect(value("auffaelligkeiten")).toBe(0);
    expect(value("verlauf")).toMatchObject({
      liste: [{ kennung: liste[0]?.kennung, ausgang: "behoben" }],
    });
  });

  it("say that they are old when CustosHome was away, and no fault of it", async () => {
    const { state, monitor, sent } = await start();
    state.answers = false;
    await monitor.check();
    await vi.advanceTimersByTimeAsync(20 * MINUTE);
    expect(await monitor.mqtt()).toMatchObject({ trouble: { why: "unreachable" } });
    const report = await monitor.report("de");
    expect(report.auffaelligkeiten).toEqual([]);
    expect(report.dienste.map((d) => [d.zustand, d.davor])).toEqual([
      ["veraltet", "ok"],
      ["veraltet", "ok"],
    ]);
    state.calls = [];
    state.answers = true;
    await monitor.check();
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(sent().get("domusvigil/dienste/pond")).toContain('"zustand":"ok"');
    expect((await monitor.mqtt()).trouble).toBeUndefined();
  });

  it("announce the device, name what is gone once, and sign off again", async () => {
    const { state, see, monitor } = await start({ on: true, homeAssistant: true });
    const config = () =>
      JSON.parse(state.retained.get(CONFIG_TOPIC) ?? "{}") as {
        cmps: Record<string, Record<string, unknown>>;
      };
    expect(config().cmps.dienst_pond).toMatchObject({
      p: "binary_sensor",
      unique_id: "domusvigil_dienst_pond",
      expire_after: 900,
    });
    // Home Assistant subscribes after the announcement: the values come once more.
    const before = state.calls.length;
    await vi.advanceTimersByTimeAsync(11_000);
    expect(state.calls.length).toBe(before + 1);

    await see(thing("garden"), thing("new"));
    expect(Object.keys(config().cmps)).toContain("dienst_new");
    const report = await monitor.report("de");
    const about = { version: "1.0.0", language: "de" };
    const { announced } = announce(report, null, about);
    const less = { ...report, dienste: report.dienste.filter((d) => d.kennung !== "pond") };
    const named = announce(less, announced, about);
    expect(JSON.parse(named.message.payload)).toMatchObject({
      cmps: { dienst_pond: { p: "binary_sensor" } },
    });
    expect(named.message.payload).not.toContain("domusvigil_dienst_pond");
    expect(named.isNew).toBe(true);
    const after = announce(less, named.announced, about);
    expect(after.message.payload).not.toContain("dienst_pond");

    await monitor.setMqtt({ on: true, homeAssistant: false }, "de");
    expect(state.retained.get(CONFIG_TOPIC)).toBe("");
    expect(state.calls.at(-2)?.[0]?.topic).toBe("domusvigil/status");
    expect(await monitor.mqtt()).toMatchObject({ on: true, announced: false });
  });

  it("arrive though the broker may not take the announcement", async () => {
    const { state, monitor, sent, lines } = await start();
    state.calls = [];
    state.forbidden = CONFIG_TOPIC;
    await monitor.setMqtt({ on: true, homeAssistant: true }, "de");
    expect(sent().get("domusvigil/status")).toBe("online");
    expect(await monitor.mqtt()).toMatchObject({
      announced: false,
      trouble: { why: "refused", says: `${CONFIG_TOPIC}: not allowed` },
    });
    expect(lines.join("\n")).not.toContain("4711");
  });

  it.each([
    ["missing", {}],
    ["asks", { [PUBLISH]: tool({ "x-decision": "confirm" }) }],
    ["several", { [PUBLISH]: tool(), "/mqtt/@other/messages/publish": tool() }],
  ])("are not sent at all when the tool is %s", async (why, paths) => {
    const { state, monitor } = await start({ on: false, homeAssistant: false });
    state.paths = paths;
    await monitor.setMqtt({ on: true, homeAssistant: true }, "de");
    expect(await monitor.mqtt()).toMatchObject({ trouble: { why } });
    expect(state.calls).toEqual([]);
  });

  it("stop for an hour when CustosHome asks a person", async () => {
    const { state, monitor } = await start({ on: false, homeAssistant: false });
    state.status = 202;
    await monitor.setMqtt({ on: true, homeAssistant: false }, "de");
    expect(await monitor.mqtt()).toMatchObject({ trouble: { why: "asks" } });
    state.status = 200;
    await monitor.check();
    await vi.advanceTimersByTimeAsync(30 * MINUTE);
    expect(state.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(31 * MINUTE);
    expect(state.calls.length).toBeGreaterThan(0);
  });
});

describe("the lasting ids of services", () => {
  const ids = (before: Idents, services: Record<string, string[]>) => {
    const named = Object.entries(services).map(([page, keys]) => ({ page, keys }));
    const { idents, of } = identify(before, named);
    return { idents, of: Object.fromEntries(of) };
  };

  it("go with the entries when the address changes, and are never given twice", () => {
    const first = ids({}, { adguard: ["a"], nas: ["n"] });
    expect(first.of).toEqual({ adguard: "adguard", nas: "nas" });
    // A second connection comes along: both addresses change.
    const second = ids(first.idents, { "adguard.one": ["a"], "adguard.two": ["b"], nas: ["n"] });
    expect(second.of).toEqual({
      "adguard.one": "adguard",
      "adguard.two": "adguard_two",
      nas: "nas",
    });
    // Gone for a while, a service gets its id back.
    const without = ids(second.idents, { nas: ["n"] });
    expect(ids(without.idents, { x: ["b"], nas: ["n"] }).of.x).toBe("adguard_two");
    // Another one with its address but other entries gets the id, which is the same place.
    expect(ids(first.idents, { adguard: ["z"], other: ["a"] }).of).toEqual({
      adguard: "adguard_2",
      other: "adguard",
    });
  });
});
