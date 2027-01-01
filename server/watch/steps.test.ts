import { randomBytes } from "node:crypto";
import { memoryStore } from "@basis-app/server";
import { createMonitor } from "./monitor.ts";

const DOCKER = { package: "docker", connection: null, name: "Docker" };
const BOX = { package: "box", connection: null, name: "Box" };
const item = {
  id: "docker:app",
  name: "app",
  kind: "container",
  status: "ok",
  reasons: [],
  version: "1.2.0",
  lookup: { from: "image", image: "ghcr.io/example/app", tag: "1.2.0" },
  source: DOCKER,
};

describe("the steps of a check", () => {
  const start = (answer: (tool: string) => Response | Promise<Response>) =>
    createMonitor({
      store: memoryStore().settings,
      key: randomBytes(32),
      logger: { debug() {}, info() {}, warn() {}, error() {} } as never,
      fetch: async (input) => {
        const url = new URL(String(input));
        return url.host === "home.example.org"
          ? answer(url.pathname.replace("/rest/v1/service/", ""))
          : Response.json({ tags: ["1.3.0"] });
      },
    });
  const data = (body: object) => Response.json({ data: body });

  it("can be read while it runs, and name what came back and who is silent", async () => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    const monitor = start(async (tool) => {
      if (tool === "help/list") return data({ help: [] });
      if (tool === "sensors/list") return new Response(null, { status: 404 });
      await held;
      return data({ items: [item], sources: [DOCKER], failed: [{ ...BOX, reason: "slow" }] });
    });
    const connected = monitor.connect("https://home.example.org", "made-up");
    await vi.waitFor(() =>
      expect(monitor.lastCheck()?.steps).toMatchObject([
        { what: "values", state: "none" },
        { what: "items", state: "waiting" },
      ]),
    );
    expect(monitor.lastCheck()?.to).toBeUndefined();
    release();
    await connected;
    const run = monitor.lastCheck();
    expect(run?.to).toBeDefined();
    expect(run?.failure).toBeUndefined();
    expect(run?.steps).toMatchObject([
      { what: "values", state: "none" },
      { what: "items", state: "done", count: 1 },
      { what: "silent", name: "Box" },
      { what: "help", state: "done", count: 0 },
      { what: "versions", state: "done", count: 1, total: 1 },
    ]);
  });

  it("end with the reason when CustosHome refuses, and leave nothing waiting", async () => {
    const monitor = start(() => new Response(null, { status: 401 }));
    await monitor.connect("https://home.example.org", "made-up");
    const run = monitor.lastCheck();
    expect(run).toMatchObject({ failure: "refused" });
    expect(run?.steps.map((step) => step.state)).toEqual(["none", "none"]);
  });
});
