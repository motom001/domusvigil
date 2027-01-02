import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setPasswordTestParameters } from "@basis-app/server";

const ORIGIN = "http://localhost:3000";

describe("the start", () => {
  const folder = mkdtempSync(join(tmpdir(), "domusvigil-start-"));
  beforeAll(() => {
    setPasswordTestParameters({ m: 64, t: 1, p: 1 });
    vi.stubEnv("DOMUSVIGIL_DATA_DIR", folder);
  });
  afterAll(() => {
    setPasswordTestParameters(null);
    vi.unstubAllEnvs();
    rmSync(folder, { recursive: true, force: true });
  });

  it("asks to set it up as long as nobody has, and keeps the account over a restart", async () => {
    const { startApp } = await import("./start.ts");
    const first = await startApp({ demo: true });
    expect(first.hint).toContain("set it up");
    await first.app.handler(
      new Request(`${ORIGIN}/api/setup`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN },
        body: JSON.stringify({
          name: "Sam",
          email: "sam@example.org",
          password: "a made-up password 42",
        }),
      }),
      { address: "127.0.0.1", origin: ORIGIN, https: false },
    );
    await first.stop();
    const second = await startApp({ demo: true });
    await second.stop();
    expect(second.hint).toBe("Set up already.");
  });
});
