import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { Agent, get } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadServerKey } from "@basis-app/server";
import { createMonitor } from "./watch/monitor.ts";

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const address = probe.address();
  probe.close();
  return typeof address === "object" && address ? address.port : 0;
}

describe("the end of the app", () => {
  const folder = mkdtempSync(join(tmpdir(), "domusvigil-stop-"));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it("ends at SIGTERM although a browser is connected, and closes the database", async () => {
    const port = await freePort();
    const child = spawn(process.execPath, [fileURLToPath(new URL("./main.ts", import.meta.url))], {
      env: {
        ...process.env,
        DOMUSVIGIL_DATA_DIR: folder,
        DOMUSVIGIL_PORT: String(port),
        DOMUSVIGIL_DEMO: "1",
      },
    });
    const agent = new Agent({ keepAlive: true });
    try {
      let said = "";
      child.stderr.on("data", (text) => (said += String(text)));
      await new Promise<void>((ready, failed) => {
        child.once("exit", () => failed(new Error(said)));
        child.stdout.on("data", (text) => {
          said += String(text);
          if (said.includes("is ready after")) ready();
        });
      });
      await new Promise((done) =>
        get({ host: "127.0.0.1", port, path: "/api/status", agent }, (answer) =>
          answer.resume().once("end", done),
        ),
      );
      expect(existsSync(join(folder, "app.db-wal"))).toBe(true);

      const ended = once(child, "close");
      child.kill("SIGTERM");
      expect(await ended).toEqual([0, null]);
      expect(said).toMatch(/is starting[^]*is stopping \(SIGTERM\)[^]*has stopped after \d\.\d s/u);
      // SQLite clears its journal away only when the database is closed properly.
      expect(existsSync(join(folder, "app.db-wal"))).toBe(false);
    } finally {
      agent.destroy();
      child.kill("SIGKILL");
    }
  }, 20_000);

  it("completes the change being written and begins no other", async () => {
    const written: string[] = [];
    const held: (() => void)[] = [];
    const monitor = createMonitor({
      demo: true,
      key: loadServerKey(join(folder, "test.key")),
      logger: { debug() {}, info() {}, warn() {}, error() {} },
      store: {
        get: async () => null,
        set: async (name: string) => {
          await new Promise<void>((go) => held.push(go));
          written.push(name);
        },
      } as unknown as Parameters<typeof createMonitor>[0]["store"],
    });
    void monitor.setOptions({ minutes: 10 });
    await vi.waitFor(() => expect(held).toHaveLength(1));
    let stopped = false;
    const stop = monitor.stop().then(() => (stopped = true));
    void monitor.setOptions({ minutes: 15 });
    held[0]?.();
    await vi.waitFor(() => expect(held).toHaveLength(2));
    expect(stopped).toBe(false);
    held[1]?.();
    await stop;
    await new Promise((later) => setTimeout(later, 20));
    expect(written).toEqual(["watch.demo.settings", "watch.demo.cases"]);
  });
});
