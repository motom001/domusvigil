import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setPasswordTestParameters } from "@basis-app/server";

describe("what the log says about signing in", () => {
  const folder = mkdtempSync(join(tmpdir(), "domusvigil-start-"));
  beforeAll(() => {
    setPasswordTestParameters({ m: 64, t: 1, p: 1 });
    vi.stubEnv("DOMUSVIGIL_DATA_DIR", folder);
    vi.stubEnv("DOMUSVIGIL_ADMIN_EMAIL", "admin@example.org");
  });
  afterAll(() => {
    setPasswordTestParameters(null);
    vi.unstubAllEnvs();
    rmSync(folder, { recursive: true, force: true });
  });

  it("names the first account once, and later none, since it may have changed", async () => {
    const { startApp } = await import("./start.ts");
    const start = async () => {
      const { app, signIn } = await startApp({ demo: true });
      app.monitor.stop();
      return signIn;
    };
    expect(await start()).toMatch(/^admin@example\.org \/ \S+ \(shown only now\)$/u);
    expect(await start()).toBe("with your account");
  });
});
