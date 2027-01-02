import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { memoryStore, setPasswordTestParameters } from "@basis-app/server";
import { areas } from "../shared/areas.ts";
import { createApp } from "./app.ts";

const ORIGIN = "https://vigil.example.org";
const PASSWORD = "a made-up password 42";
const ADMIN = "admin@example.org";
const REQUIREMENTS = {
  passkey: "/api/passkeys/requirement",
  "second-factor": "/api/account/second-factor/requirement",
};

describe("sign-in protection", () => {
  const folder = mkdtempSync(join(tmpdir(), "domusvigil-rescue-"));
  const rescueFile = join(folder, "RESCUE");
  let app: ReturnType<typeof createApp>;
  let cookie = "";

  const call = async (path: string, method = "GET", body?: unknown, form = false) => {
    const response = await app.handler(
      new Request(`${ORIGIN}${path}`, {
        method,
        headers: {
          cookie,
          origin: ORIGIN,
          ...(body === undefined
            ? {}
            : { "content-type": form ? "application/x-www-form-urlencoded" : "application/json" }),
        },
        ...(body === undefined
          ? {}
          : {
              body: form
                ? new URLSearchParams(body as Record<string, string>).toString()
                : JSON.stringify(body),
            }),
      }),
      { address: "127.0.0.1", origin: ORIGIN, https: true },
    );
    return response;
  };
  const status = async (...args: Parameters<typeof call>) => (await call(...args))?.status;
  const json = async (path: string) => (await call(path))?.json();
  const signIn = async (email = ADMIN, password = PASSWORD) => {
    cookie = "";
    // Before or after the requirement is told by the millisecond, so leave some around a sign-in.
    const moment = () => new Promise((done) => setTimeout(done, 5));
    await moment();
    const response = await call("/signin", "POST", { email, password }, true);
    cookie = response?.headers.get("set-cookie")?.split(";")[0] ?? "";
    await moment();
  };
  const invite = async (email: string, admin?: readonly string[]) => {
    const made = (await (await call("/api/accounts", "POST", { email, name: "Lea" }))?.json()) as {
      account: { id: string };
      link: { link: string };
    };
    if (admin)
      expect(
        await status(`/api/accounts/${made.account.id}`, "PATCH", {
          role: "admin",
          adminAreas: admin,
        }),
      ).toBe(200);
    cookie = "";
    await call(
      new URL(made.link.link).pathname,
      "POST",
      { password: PASSWORD, repeat: PASSWORD },
      true,
    );
  };

  beforeAll(() => setPasswordTestParameters({ m: 64, t: 1, p: 1 }));
  afterAll(() => {
    setPasswordTestParameters(null);
    rmSync(folder, { recursive: true, force: true });
  });
  beforeEach(async () => {
    app = createApp({
      store: memoryStore(),
      key: randomBytes(32),
      publicUrl: ORIGIN,
      dataDir: folder,
      rescueFile,
      demo: true,
      out: () => {},
    });
    await call("/api/setup", "POST", { name: "Admin", email: ADMIN, password: PASSWORD });
    await signIn();
  });

  it.each(["passkey", "second-factor"] as const)(
    "opens nothing after the next sign-in until the %s is there",
    async (needs) => {
      expect(await json("/api/account")).toMatchObject({ setUp: null });
      expect(await status(REQUIREMENTS[needs], "PUT", { admin: true })).toBe(200);
      // Who was signed in before goes on, with a notice.
      expect(await json("/api/account")).toMatchObject({ setUp: needs });
      expect(await status("/api/watch/state")).toBe(200);

      await signIn();
      for (const path of [
        "/api/watch/state",
        "/api/workbench/frame",
        "/api/accounts",
        "/api/account",
        "/api/oidc",
      ])
        expect(await status(path), path).toBe(401);
      const where = async (path: string) => (await call(path))?.headers.get("location");
      expect(await where("/status")).toMatch(/^\/signin\?next=/u);
      expect(await where("/signin")).toMatch(/^\/signin\/required/u);
      expect(await status("/signin/required")).toBe(200);
      expect(await status("/signout", "POST", {}, true)).toBe(303);
    },
  );

  it("lets whoever manages it switch it off again, so nobody is shut out", async () => {
    await call(REQUIREMENTS.passkey, "PUT", { admin: true });
    await signIn();
    expect(await status("/api/watch/state")).toBe(401);
    expect(await status("/signin/required", "POST", { action: "release" }, true)).toBe(303);
    expect(await status("/api/watch/state")).toBe(200);
  });

  it("leaves the requirement to those who manage this area", async () => {
    await invite("lea@example.org", ["monitoring"]);
    await signIn("lea@example.org");
    for (const api of Object.values(REQUIREMENTS))
      expect(await status(api, "PUT", { person: true })).toBe(403);
  });

  it("stands under Settings, once", () => {
    const found = areas.all().filter((area) => area.path === "sign-in-protection");
    expect(found.map((area) => area.group)).toEqual(["settings"]);
  });

  it("shows who is locked out, and unlocks", async () => {
    const own = cookie;
    for (let i = 0; i < 5; i++) await signIn("lea@example.org", "wrong");
    cookie = own;
    const path = "/api/account/sign-in-protection";
    const block = { kind: "pair", email: "lea@example.org", address: "127.0.0.1" };
    expect(await json(path)).toMatchObject({ blocks: [block], address: "127.0.0.1" });
    const answer = await call(`${path}/unlock`, "POST", block);
    expect(await answer?.json()).toMatchObject({ blocks: [] });
  });

  it("offers a provider at sign-in once an admin has set it up", async () => {
    const page = async () => {
      const own = cookie;
      cookie = "";
      const text = await (await call("/signin"))?.text();
      cookie = own;
      return text;
    };
    expect(await page()).not.toContain("/signin/provider");
    const provider = { issuer: "https://login.example.org", clientId: "vigil", enabled: true };
    expect(await status("/api/oidc", "PUT", provider)).toBe(200);
    expect(await page()).toContain("/signin/provider");
  });

  it("asks everyone else only when it is required of them", async () => {
    await call(REQUIREMENTS["second-factor"], "PUT", { admin: true });
    await invite("lea@example.org");
    await signIn("lea@example.org");
    expect(await status("/api/watch/state")).toBe(200);
  });

  it("gives a link for a new password to whoever can write into the data folder", async () => {
    writeFileSync(rescueFile, `EMERGENCY_ACCESS ${ADMIN}\n`);
    expect(await app.rescue?.check()).toBe("created");
    const link = /https:\S+\/rescue\/\S+/u.exec(readFileSync(rescueFile, "utf8"))?.[0];
    const path = new URL(link ?? "").pathname;
    cookie = "";
    expect(await status(path)).toBe(200);
    const password = "another made-up one 43";
    await call(path, "POST", { password, repeat: password }, true);
    await signIn(ADMIN, password);
    expect(await status("/api/watch/state")).toBe(200);
  });
});
