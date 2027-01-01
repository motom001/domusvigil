// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createTexts } from "@basis-app/workbench";
import { TEXTS } from "../shared/texts.ts";
import type { CheckRun } from "../shared/watch.ts";
import { ConnectionPage } from "./Connection.tsx";

const at = "2026-01-10T12:00:00Z";
const old: CheckRun = {
  from: at,
  to: at,
  steps: [{ at, what: "items", state: "done", count: 41 }],
};

describe("the connection to CustosHome", () => {
  let hasKey = true;
  let run: CheckRun = old;
  let finish = () => {};
  const open = async () => {
    vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
      if (path.endsWith("/state"))
        return Response.json({ from: "custoshome", at, services: [], settled: [] });
      if (path.endsWith("/connection"))
        return Response.json({ url: hasKey ? "https://home.example.org" : "", hasKey });
      if (init?.method === "POST") await new Promise<void>((done) => (finish = done));
      return Response.json(run);
    });
    render(<ConnectionPage texts={createTexts("de", TEXTS)} narrow={false} />);
    await screen.findByLabelText("Adresse von CustosHome");
  };
  const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
  beforeEach(() => {
    hasKey = true;
    run = old;
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows the steps of a check as they come, without saying that it saves", async () => {
    await open();
    await screen.findByText("Geräte und Dienste erhalten: 41");
    fireEvent.click(button("Jetzt prüfen"));
    await screen.findByText("Die Prüfung beginnt …");
    expect(screen.queryByText("Geräte und Dienste erhalten: 41")).toBeNull();
    expect(screen.queryByText("Speichere …")).toBeNull();
    run = { from: "2026-01-10T12:05:00Z", steps: [{ at, what: "items", state: "waiting" }] };
    await screen.findByText("Fragt CustosHome nach Geräten und Diensten …");
    run = { ...run, to: at, steps: [{ at, what: "items", state: "done", count: 42 }] };
    finish();
    await screen.findByText("Geräte und Dienste erhalten: 42");
  });

  it("explains the key at once only while there is none", async () => {
    await open();
    expect(button("So bekommst du den Schlüssel").getAttribute("aria-expanded")).toBe("false");
    cleanup();
    hasKey = false;
    await open();
    expect(button("So bekommst du den Schlüssel").getAttribute("aria-expanded")).toBe("true");
    expect(screen.queryByRole("button", { name: "Jetzt prüfen" })).toBeNull();
  });
});
