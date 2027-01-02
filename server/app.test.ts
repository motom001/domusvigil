import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { memoryStore, setPasswordTestParameters } from "@basis-app/server";
import { unboundRoutes, unknownAreasInRules } from "@basis-app/workbench/server";
import { APP } from "../shared/app.ts";
import { areas } from "../shared/areas.ts";
import { MANUAL, SITE } from "../shared/manual.ts";
import type { HomeState, UpdatePlan } from "../shared/watch.ts";
import { WORK } from "../shared/work.ts";
import { createApp } from "./app.ts";

const ORIGIN = "http://app.invalid";
const PASSWORD = "a made-up password 42";

describe("the server", () => {
  let app: ReturnType<typeof createApp>;
  let cookie = "";
  let asked: string[] = [];
  let store: ReturnType<typeof memoryStore>;
  const settings = () => store.settings.get("watch.connection");

  const call = (path: string, init: RequestInit = {}) =>
    app.handler(
      new Request(`${ORIGIN}${path}`, {
        ...init,
        headers: { cookie, origin: ORIGIN, ...init.headers },
      }),
      { address: "127.0.0.1", origin: ORIGIN, https: false },
    );
  const send = (path: string, method: string, body: unknown) =>
    call(path, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const json = async <T>(answer: ReturnType<typeof call>) => (await answer)?.json() as Promise<T>;
  const setUp = () =>
    send("/api/setup", "POST", { name: "Admin", email: "admin@example.org", password: PASSWORD });
  const signIn = async (email = "admin@example.org") => {
    const response = await call("/signin", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ email, password: PASSWORD }).toString(),
    });
    cookie = response?.headers.get("set-cookie")?.split(";")[0] ?? "";
    return response;
  };

  // Cheap password hashes, so the tests are fast.
  beforeAll(() => setPasswordTestParameters({ m: 64, t: 1, p: 1 }));
  afterAll(() => setPasswordTestParameters(null));
  beforeEach(async () => {
    cookie = "";
    asked = [];
    store = memoryStore();
    app = createApp({
      store,
      key: randomBytes(32),
      publicUrl: ORIGIN,
      dataDir: ".",
      demo: true,
      version: "0.2.1-next.202701010055",
      fetch: async (input) => {
        asked.push(String(input));
        return Response.json({ data: { items: [], sources: [], failed: [] } });
      },
      out: () => {},
    });
    await setUp();
  });

  it("leads every area to a page of the manual that exists, in the language of the page", async () => {
    const to = async (path: string) => (await call(path))?.headers.get("location");
    expect(await to("/manual/de/")).toBe(`${SITE}handbuch/`);
    expect(await to("/manual/en/mqtt")).toBe(`${SITE}en/manual/mqtt.html`);
    expect(await to("/manual/de/accounts")).toBe(`${SITE}handbuch/konten.html`);
    const pages = new Set(MANUAL.map(({ id }) => id));
    for (const { path, help } of areas.all()) {
      // An area without a page of its own leads to the start of the manual.
      if (["region", "languages", "designs"].includes(path))
        expect(await to(`/manual/en/${help}`), path).toBe(`${SITE}en/manual/`);
      else expect(pages.has(help ?? ""), path).toBe(true);
    }
  });

  it("shows nothing before sign-in", async () => {
    const page = await call("/workbench/log");
    expect(page?.status).toBe(303);
    expect(page?.headers.get("location")).toBe("/signin?next=%2Fworkbench%2Flog");
    expect((await call("/api/watch/state"))?.status).toBe(401);
    expect(await (await call("/signin"))?.text()).toContain(APP.name);
  });

  it("leads to the setup until there is an account, and closes it then", async () => {
    store = memoryStore();
    app = createApp({
      store,
      key: randomBytes(32),
      publicUrl: ORIGIN,
      dataDir: ".",
      demo: true,
      out: () => {},
    });
    const open = (path: string) => call(path, { headers: { accept: "text/html" } });
    expect(await app.waiting()).toBe(true);
    expect((await open("/status"))?.headers.get("location")).toBe("/setup");
    const made = await setUp();
    expect(made?.status).toBe(201);
    expect(made?.headers.get("set-cookie")).toBeTruthy();
    expect(await app.waiting()).toBe(false);
    expect((await open("/setup"))?.headers.get("location")).toBe(WORK);
    expect((await setUp())?.status).not.toBe(201);
  });

  it("binds every route of its own to an area", () => {
    const source = readFileSync(new URL("./watch/routes.ts", import.meta.url), "utf8");
    const own = new Set([...source.matchAll(/area === "([a-z-]+)"/gu)].map(([, name]) => name));
    expect(own.size).toBeGreaterThan(10);
    const single = ["connection", "mqtt", "interface", "check", "checks", "lookups"];
    const routes = [...own].flatMap((name = "") =>
      ["GET", "PUT", "POST", "DELETE"].map((method) => ({
        method,
        path: `/api/watch/${name}${single.includes(name) ? "" : "/x"}`,
      })),
    );
    // Plans are only read, and a version is only skipped.
    const never = /^(?:PUT|POST|DELETE) .*-plans|^(?:GET|POST|DELETE) .*\/versions\//u;
    expect(unboundRoutes(app.rules, routes).filter((one) => !never.test(one))).toEqual([]);
    expect(unknownAreasInRules(areas, app.rules)).toEqual([]);
  });

  it("signs in and shows the Workbench with every area", async () => {
    const response = await signIn();
    expect(response?.status).toBe(303);
    expect(response?.headers.get("location")).toBe(WORK);
    expect((await call("/"))?.headers.get("location")).toBe(WORK);
    for (const path of ["frame", "overview", "designs", "region", "languages", "log", "errors"])
      expect((await call(`/api/workbench/${path}`))?.status, path).toBe(200);
    expect((await call("/api/workbench/versions"))?.status).toBe(200);
    expect((await call("/api/accounts"))?.status).toBe(200);
  });

  it("takes changes only from its own pages", async () => {
    await signIn();
    const { key } = await json<{ key: string }>(send("/api/watch/interface", "POST", {}));
    const made = await store.settings.get("watch.interface-key");
    const from = (headers: Record<string, string>, path: string, method: string) =>
      call(path, { method, headers, body: method === "DELETE" ? null : "{}" });
    for (const headers of [
      { origin: "http://app.invalid:8080" },
      { origin: "http://other.app.invalid" },
      { origin: "null" },
      { "sec-fetch-site": "same-site" },
      { "sec-fetch-site": "cross-site" },
    ] as Record<string, string>[])
      for (const [method, path] of [
        ["POST", "/api/watch/interface"],
        ["DELETE", "/api/watch/interface"],
        ["POST", "/api/watch/check"],
        ["PUT", "/api/watch/connection"],
        ["POST", "/api/watch/updates/x"],
        ["POST", "/api/watch/cleanups/x"],
        ["POST", "/api/accounts"],
        ["POST", "/signout"],
      ] as const)
        expect((await from(headers, path, method))?.status, `${method} ${path}`).toBe(403);
    expect(await store.settings.get("watch.interface-key")).toEqual(made);
    // Its own pages, reading, and other programs with their key go on as before.
    const own = { "sec-fetch-site": "same-origin" };
    expect((await from(own, "/api/watch/check", "POST"))?.status).toBe(200);
    const read = await call("/api/watch/state", { headers: { "sec-fetch-site": "cross-site" } });
    expect(read?.status).toBe(200);
    const program = await call("/rest/v1/services", {
      headers: { authorization: `Bearer ${key}`, origin: "http://other.invalid" },
    });
    expect(program?.status).toBe(200);
  });

  it("writes down who asked for a check, and shows who signed in", async () => {
    await signIn();
    expect((await send("/api/watch/check", "POST", {}))?.status).toBe(200);
    const { entries } = await json<{ entries: { text: string; account?: string }[] }>(
      call("/api/workbench/log?module=watch"),
    );
    const done = entries.find((e) => e.text.startsWith("Status check by hand done"));
    expect(done?.account).toBe("Admin");
    const lines = await json<{ actor: string; action: string }[]>(call("/api/workbench/log/audit"));
    expect(lines).toContainEqual(
      expect.objectContaining({ actor: "Admin", action: expect.stringMatching(/^signin/u) }),
    );
  });

  it("leaves My account to the page in the browser, after sign-in", async () => {
    const closed = await call("/account/security/devices");
    expect(closed?.status).toBe(303);
    expect(closed?.headers.get("location")).toBe("/signin?next=%2Faccount%2Fsecurity%2Fdevices");
    await signIn();
    for (const path of ["/account", "/account/security", "/account/security/devices"])
      expect(await call(path), path).toBeNull();
    // The server's own pages below it stay.
    expect((await call("/account/second-factor"))?.status).toBe(200);
  });

  it("offers passkeys at sign-in and under My account", async () => {
    expect(await (await call("/signin"))?.text()).toContain("/signin/passkey");
    expect((await call("/signin/passkey"))?.status).toBe(200);
    await signIn();
    expect((await call("/api/passkeys"))?.status).toBe(200);
    expect((await call("/api/passkeys/requirement"))?.status).toBe(200);
  });

  it("carries the app's own logo and colour", async () => {
    const look = (await (await call("/_basis/brand.css"))?.text()) ?? "";
    expect(look).toContain(APP.colour);
    expect(await (await call("/_basis/logo.svg"))?.text()).toContain("<svg");
    await signIn();
    const { brand } = await json<{ brand: { logo: string } }>(call("/api/look"));
    expect(await (await call(brand.logo))?.text()).toContain("<svg");
  });

  it("shows the made-up home, and takes what a person says about it", async () => {
    await signIn();
    await app.monitor.check();
    const parts = async () =>
      (await json<HomeState>(call("/api/watch/state"))).services.flatMap((s) => s.parts);
    const broken = (await parts()).find((p) => p.light === "bad");
    expect(broken).toBeDefined();
    const path = `/api/watch/parts/${broken?.id ?? ""}`;
    expect((await send(path, "PUT", { known: true }))?.status).toBe(204);
    expect((await send(path, "PUT", { note: "Restart helped." }))?.status).toBe(204);
    expect((await send(path, "PUT", { quietHours: 5 }))?.status).toBe(422);
    expect((await parts()).find((p) => p.id === broken?.id)).toMatchObject({
      known: { by: "Admin" },
      note: "Restart helped.",
    });
    expect((await send("/api/watch/parts/nothing", "PUT", { known: true }))?.status).toBe(404);
  });

  it("takes what a person says about a single value, and takes it back", async () => {
    await signIn();
    await app.monitor.check();
    const nas = async () =>
      (await json<HomeState>(call("/api/watch/state"))).services.find((s) => s.light === "warn");
    const row = (await nas())?.parts.flatMap((p) => p.values ?? []).find((v) => v.odd);
    const path = `/api/watch/values/${row?.id ?? ""}`;
    expect((await send(path, "PUT", { known: true }))?.status).toBe(204);
    expect((await send(path, "PUT", { note: "New disks are ordered." }))?.status).toBe(204);
    expect(await nas()).toBeUndefined();
    expect((await send(path, "PUT", { known: false }))?.status).toBe(204);
    expect((await nas())?.parts.flatMap((p) => p.values ?? [])).toContainEqual(
      expect.objectContaining({ id: row?.id, note: "New disks are ordered." }),
    );
    expect((await send(path, "DELETE", {}))?.status).toBe(405);
    expect((await send("/api/watch/values/nothing", "PUT", { known: true }))?.status).toBe(404);
  });

  it("shows the plain number on the version card, and the whole build under Versions", async () => {
    await signIn();
    const { cards } = await json<{ cards: { id: string; value: unknown }[] }>(
      call("/api/workbench/overview"),
    );
    expect(cards.find((card) => card.id === "version")?.value).toBe("0.2.1");
    const { build } = await json<{ build: { version: string } }>(call("/api/workbench/versions"));
    expect(build.version).toBe("0.2.1-next.202701010055");
  });

  it("skips just the newer version a person saw, and shows it again", async () => {
    await signIn();
    await app.monitor.check();
    const jellyfin = async () =>
      (await json<HomeState>(call("/api/watch/state"))).services.find((s) => s.id === "jellyfin");
    const row = (await jellyfin())?.parts
      .flatMap((p) => p.versions ?? [])
      .find((v) => v.newer !== null);
    expect(row?.link).toContain("/releases/tag/");
    const path = `/api/watch/versions/${row?.id ?? ""}`;
    expect((await send(path, "PUT", { skip: true, newer: "1.0.0" }))?.status).toBe(404);
    expect((await send(path, "PUT", { skip: true }))?.status).toBe(422);
    expect((await send(path, "PUT", { skip: true, newer: row?.newer }))?.status).toBe(204);
    expect((await jellyfin())?.newer).toBe(false);
    expect((await send(path, "PUT", { skip: false, newer: row?.newer }))?.status).toBe(204);
    expect((await jellyfin())?.newer).toBe(true);
  });

  it("says what there is to know before an update, and begins only with an offered version", async () => {
    await signIn();
    await send("/api/watch/check", "POST", {});
    const state = await json<HomeState>(call("/api/watch/state"));
    const rows = state.services.flatMap((s) => s.parts.flatMap((p) => p.versions ?? []));
    const id = rows.find((row) => row.name === "Home Assistant")?.container ?? "";
    const plan = await json<UpdatePlan>(call(`/api/watch/update-plans/${id}`));
    expect(plan).toMatchObject({ before: "2026.12.2", moving: null, missing: [] });
    expect(plan.choices.map((one) => one.tag)).toEqual(["2026.12.4", "2026.12.3"]);
    const path = `/api/watch/updates/${id}`;
    expect((await send(path, "POST", { tag: "1.0.0" }))?.status).toBe(409);
    expect((await send(path, "POST", {}))?.status).toBe(422);
    expect((await send(path, "PUT", { next: "restore" }))?.status).toBe(404);
    expect((await call("/api/watch/update-plans/nothing"))?.status).toBe(404);
    cookie = "";
    expect((await send(path, "POST", { tag: "2026.12.4" }))?.status).not.toBe(204);
  });

  it("puts a container into another service, or makes one of its own of it", async () => {
    await signIn();
    await app.monitor.check();
    const where = async (part: string) =>
      (await json<HomeState>(call("/api/watch/state"))).services.find((s) =>
        s.parts.some((p) => p.id === part),
      )?.name;
    const box = "docker~7C~7Cdocker~3Asmarthome~2Fhomeassistant";
    expect(await where(box)).toBe("Home Assistant");
    expect((await send(`/api/watch/parts/${box}`, "PUT", { service: "" }))?.status).toBe(204);
    expect(await where(box)).toBe("Home Assistant (homeassistant)");
    const back = { service: "home_assistant" };
    expect((await send(`/api/watch/parts/${box}`, "PUT", back))?.status).toBe(204);
    expect(await where(box)).toBe("Home Assistant");
    for (const [id, service] of [
      [box, "nowhere"],
      ["home_assistant~7C~7Chome_assistant~3Acore", "garden"],
    ])
      expect((await send(`/api/watch/parts/${id ?? ""}`, "PUT", { service }))?.status).toBe(404);
  });

  it("moves a fault to the settled ones when its entry is not watched any more", async () => {
    await signIn();
    await app.monitor.check();
    const state = () => json<HomeState>(call("/api/watch/state"));
    const before = await state();
    const broken = before.services.flatMap((s) => s.parts).find((p) => p.light === "bad");
    expect(before.settled.map((s) => s.part.id)).not.toContain(broken?.id);
    const off = { watch: false, address: "", items: [], values: [] };
    expect((await send("/api/watch/systems/docker~7C", "PUT", off))?.status).toBe(204);
    expect((await state()).settled[0]).toMatchObject({
      end: "unwatched",
      part: { id: broken?.id },
    });
  });

  it("never gives the API key back, and asks for it again when the address changes", async () => {
    await signIn();
    const connect = (body: unknown) => send("/api/watch/connection", "PUT", body);
    expect((await connect({ url: "nowhere", key: "made-up" }))?.status).toBe(422);
    // Where a cloud server hands out its own keys; an address on the same machine is fine.
    for (const url of ["http://169.254.169.254", "http://2852039166/", "http://[fe80::1]:3000"])
      expect((await connect({ url, key: "made-up" }))?.status, url).toBe(422);
    expect((await connect({ url: "http://127.0.0.1:8080", key: "made-up" }))?.status).toBe(200);
    asked = [];
    const kept = await connect({ url: "https://home.example.org/", key: "made-up-key" });
    expect(await kept?.json()).toEqual({ url: "https://home.example.org", hasKey: true });
    expect(asked).toContain("https://home.example.org/rest/v1/service/items/list");
    expect(JSON.stringify(await settings())).not.toContain("made-up-key");
    expect((await connect({ url: "https://other.example.org", key: "" }))?.status).toBe(422);
    expect((await connect({ url: "https://home.example.org/base", key: "" }))?.status).toBe(200);
  });

  it("lets another program read with its key, and nothing else", async () => {
    await signIn();
    const mine = cookie;
    await send("/api/watch/check", "POST", {});
    const { key, made } = await json<{ key: string; made: string }>(
      send("/api/watch/interface", "POST", {}),
    );
    expect(made).toBeTruthy();
    expect(await json(call("/api/watch/interface"))).toEqual({ made });
    expect(JSON.stringify(await store.settings.get("watch.interface-key"))).not.toContain(key);
    cookie = "";
    const read = (path: string, with_ = key, init: RequestInit = {}) =>
      call(path, {
        ...init,
        headers: {
          authorization: `Bearer ${with_}`,
          accept: "application/json, text/event-stream",
          "content-type": "application/json",
        },
      });
    for (const path of ["faults", "services", "updates", "history?days=3650"]) {
      const said = await json<{ pruefung: object; liste: object[]; weitere: number }>(
        read(`/rest/v1/${path}`),
      );
      expect(said.pruefung, path).toMatchObject({ veraltet: false });
      expect(said.liste.length, path).toBeGreaterThan(0);
      expect(JSON.stringify(said).length, path).toBeLessThan(20_000);
    }
    expect((await read("/rest/v1/faults?service=nobody"))?.status).toBe(404);
    expect((await read("/rest/v1/history?days=x"))?.status).toBe(422);
    expect((await read("/rest/v1/faults", key, { method: "POST", body: "{}" }))?.status).toBe(405);
    expect((await read("/rest/v1/faults", "dvk_wrong"))?.status).toBe(401);
    expect((await call("/mcp"))?.status).toBe(401);
    // The key opens nothing of the page.
    expect((await read("/api/watch/state"))?.status).toBe(401);

    const mcp = (method: string, params: object) =>
      json<{ result: { tools: object[]; content: { text: string }[]; isError?: boolean } }>(
        read("/mcp", key, {
          method: "POST",
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        }),
      );
    const { result } = await mcp("tools/list", {});
    expect(result.tools).toHaveLength(4);
    expect(result.tools).toContainEqual(
      expect.objectContaining({
        name: "list_open_faults",
        annotations: expect.objectContaining({ readOnlyHint: true }),
      }),
    );
    const faults = (await mcp("tools/call", { name: "list_open_faults", arguments: {} })).result;
    expect(JSON.parse(faults.content[0]?.text ?? "")).toEqual(await json(read("/rest/v1/faults")));
    const none = { name: "list_updates", arguments: { service: "nobody" } };
    expect((await mcp("tools/call", none)).result.isError).toBe(true);

    cookie = mine;
    await call("/api/watch/interface", { method: "DELETE" });
    expect((await read("/rest/v1/faults"))?.status).toBe(401);
  });

  it("keeps how often to check and when to look up versions apart", async () => {
    await signIn();
    const { choice } = await json<{ choice: object }>(call("/api/watch/lookups"));
    expect((await send("/api/watch/checks", "PUT", { minutes: 7 }))?.status).toBe(200);
    expect((await send("/api/watch/checks", "PUT", { minutes: 0 }))?.status).toBe(422);
    const weekly = { ...choice, every: 168, weekday: 3 };
    expect((await send("/api/watch/lookups", "PUT", weekly))?.status).toBe(200);
    expect(await json(call("/api/watch/checks"))).toEqual({ minutes: 7 });
    expect(await json(call("/api/watch/lookups"))).toMatchObject({ choice: weekly });
  });

  it("gives everyone the work area, and the Workbench only to those who manage something", async () => {
    await signIn();
    const made = await json<{ link: { link: string } }>(
      send("/api/accounts", "POST", { email: "lea@example.org", name: "Lea" }),
    );
    const { pathname } = new URL(made.link.link);
    cookie = "";
    await call(pathname, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ password: PASSWORD, repeat: PASSWORD }).toString(),
    });
    await signIn("lea@example.org");
    expect((await call("/api/watch/state"))?.status).toBe(200);
    expect(await json(call("/api/workbench/frame"))).toMatchObject({ managed: [] });
    for (const path of ["connection", "systems", "checks", "lookups"])
      expect((await call(`/api/watch/${path}`))?.status, path).toBe(403);
    for (const path of [
      "check",
      "parts/x",
      "values/x",
      "versions/x",
      "checks",
      "lookups",
      "systems/x",
    ])
      expect(
        (await send(`/api/watch/${path}`, path === "check" ? "POST" : "PUT", {}))?.status,
      ).toBe(403);
    for (const path of ["overview", "log", "logging", "errors", "health", "versions", "designs"])
      expect((await call(`/api/workbench/${path}`))?.status, path).toBe(403);
    expect((await call("/api/maintenance"))?.status).toBe(403);
    for (const path of ["/workbench", "/workbench/log"])
      expect((await call(path))?.headers.get("location"), path).toBe(WORK);
    // Everyone may say what went wrong.
    expect((await send("/api/reports", "POST", { text: "The page stays empty" }))?.status).toBe(
      201,
    );
  });

  it("removes unused images only for those who manage, and only images", async () => {
    const path = "docker~7C~7Cdocker~3Aimages_unused";
    cookie = "";
    expect((await call(`/api/watch/cleanup-plans/${path}`))?.status).not.toBe(200);
    expect((await send(`/api/watch/cleanups/${path}`, "POST", {}))?.status).not.toBe(204);
    await signIn();
    expect((await send(`/api/watch/cleanups/${path}`, "POST", { images: ["x"] }))?.status).toBe(
      422,
    );
  });
});
