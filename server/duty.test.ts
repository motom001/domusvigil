import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { memoryStore, setPasswordTestParameters } from "@basis-app/server";
import { DUTY, REQUIREMENTS } from "../shared/duty.ts";
import { createApp } from "./app.ts";

const ORIGIN = "https://vigil.example.org";
const PASSWORD = "a made-up password 42";
const ADMIN = "admin@example.org";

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
      rescueFile,
      demo: true,
      out: () => {},
    });
    await app.firstAccount(ADMIN, PASSWORD);
    await signIn();
  });

  it("asks for nothing as long as nothing is required", async () => {
    expect(await json(DUTY)).toEqual({
      state: "ok",
      needs: null,
      passkey: false,
      secondFactor: false,
      passkeyCounts: true,
      manages: true,
    });
  });

  it.each(["passkey", "second-factor"] as const)(
    "keeps everything closed after the next sign-in until the %s is there",
    async (needs) => {
      expect(await status(REQUIREMENTS[needs], "PUT", { admin: true })).toBe(200);
      // Who was signed in before goes on, with a notice.
      expect(await json(DUTY)).toMatchObject({ state: "pending", needs });
      expect(await status("/api/watch/state")).toBe(200);

      await signIn();
      expect(await json(DUTY)).toMatchObject({ state: "missing", needs });
      for (const path of [
        "/api/watch/state",
        "/api/workbench/frame",
        "/api/accounts",
        "/api/account/sessions",
        "/api/passkeys/accounts/x",
        "/api/not-known",
      ])
        expect(await status(path), path).toBe(403);
      expect(await status("/api/watch/check", "POST", {})).toBe(403);
      // The page with every account is the package's own; here only the empty page is left.
      expect(await call("/admin/accounts")).toBeNull();
      // What is needed to set it up, and out again.
      for (const path of ["/api/account", "/api/passkeys", "/account/passkeys"])
        expect(await status(path), path).toBe(200);
      expect(await status("/account/second-factor")).toBe(200);
      expect(await status("/signout", "POST", {}, true)).toBe(303);
    },
  );

  it("lets whoever manages it switch it off again, so nobody is shut out", async () => {
    await call(REQUIREMENTS.passkey, "PUT", { admin: true });
    await signIn();
    expect(await status("/api/watch/state")).toBe(403);
    expect(await status(REQUIREMENTS.passkey, "PUT", { admin: false })).toBe(200);
    expect(await status("/api/watch/state")).toBe(200);
  });

  it("leaves the requirement to those who manage this area", async () => {
    await invite("lea@example.org", ["monitoring"]);
    await signIn("lea@example.org");
    for (const api of Object.values(REQUIREMENTS)) {
      expect(await status(api, "PUT", { person: true })).toBe(403);
      expect(await status(`${api}/`, "PUT", { person: true })).not.toBe(200);
    }
    expect(await json(DUTY)).toMatchObject({ manages: false });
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
