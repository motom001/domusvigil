// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createTexts } from "@basis-app/workbench";
import { TEXTS } from "../shared/texts.ts";
import type { HomeState } from "../shared/watch.ts";
import { Freshness } from "./Freshness.tsx";

const state: HomeState = {
  from: "custoshome",
  at: "2026-01-01T12:05:00Z",
  lookup: { at: "2026-01-01T04:00:00Z", failed: 0 },
  services: [],
  settled: [],
};
const show = (more: Partial<HomeState> = {}, manages = true) => {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
    asked.push(`${init?.method ?? "GET"} ${path}`);
    return Response.json({ from: "", to: "", steps: [], failure: "unreachable" });
  });
  render(
    <Freshness
      texts={createTexts("de", TEXTS)}
      state={{ ...state, ...more }}
      manages={manages}
      load={async () => {}}
    />,
  );
  return asked;
};

describe("how fresh the state is", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("says when the status and the versions were checked last", () => {
    show();
    const [status, versions] = screen.getAllByRole("status");
    expect(status?.textContent).toMatch(/^01\.01\.2026, \d\d:\d\d$/u);
    expect(versions?.textContent).toMatch(/^01\.01\.2026, \d\d:\d\d$/u);
  });

  it("starts each check on its own, and says when CustosHome gives no answer", async () => {
    const asked = show();
    fireEvent.click(screen.getByRole("button", { name: "Status jetzt abfragen" }));
    expect(await screen.findByText(TEXTS.de["failure.unreachable"] ?? "")).toBeTruthy();
    expect(asked).toEqual(["POST /api/watch/check"]);
    fireEvent.click(screen.getByRole("button", { name: "Versionen jetzt prüfen" }));
    await vi.waitFor(() => expect(asked).toContain("POST /api/watch/lookups"));
  });

  it("shows only the times to those who do not manage", () => {
    show({}, false);
    expect(screen.getAllByRole("status")).toHaveLength(2);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("names a search that is switched off, without a button for it", () => {
    show({ lookup: { at: null, failed: 0, off: true } });
    expect(screen.getByText("noch keine, ausgeschaltet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Versionen jetzt prüfen" })).toBeNull();
  });
});
