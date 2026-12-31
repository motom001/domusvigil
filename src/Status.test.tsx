// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { createTexts } from "@basis-app/workbench";
import { TEXTS } from "../shared/texts.ts";
import type { HomeState, Part } from "../shared/watch.ts";
import { StatusPage } from "./Status.tsx";

const part: Part = {
  id: "app",
  what: "item",
  kind: "container",
  name: "app",
  light: "bad",
  since: "2026-01-01T12:00:00Z",
  source: "Docker",
  troubles: [
    {
      reason: "stopped",
      help: { name: "Container läuft nicht", means: "Er ist gestoppt.", steps: ["Ihn starten."] },
    },
  ],
};
const state = (more: Partial<Part> = {}, home: Partial<HomeState> = {}): HomeState => ({
  from: "custoshome",
  at: "2026-01-01T12:05:00Z",
  services: [
    {
      id: "garden",
      name: "Garden",
      group: "other",
      light: "bad",
      newer: false,
      parts: [{ ...part, ...more }],
    },
  ],
  ...home,
});
const show = (home: HomeState | null, props: { view?: string; manages?: boolean } = {}) => {
  vi.stubGlobal("fetch", async () =>
    home ? Response.json(home) : new Response("{}", { status: 500 }),
  );
  render(<StatusPage texts={createTexts("de", TEXTS)} person="sam" manages={true} {...props} />);
};

describe("the work area", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("says in one sentence how the home is, with the next step below", async () => {
    show(state());
    expect(await screen.findByText(/Zu Hause funktioniert etwas nicht: Garden/u)).toBeTruthy();
    expect(screen.getByText("Nächster Schritt: Ihn starten.")).toBeTruthy();
  });

  it("says that somebody knows", async () => {
    show(state({ known: { by: "Sam", at: "2026-01-01T12:01:00Z" } }));
    expect(await screen.findByText(/Sam weiß Bescheid/u)).toBeTruthy();
  });

  it("opens the way out of a service, and offers its buttons only to those who manage", async () => {
    show(state(), { view: "garden" });
    expect(await screen.findByText("Er ist gestoppt.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ist bekannt" })).toBeTruthy();
    cleanup();
    show(state(), { view: "garden", manages: false });
    expect(await screen.findByText("Er ist gestoppt.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ist bekannt" })).toBeNull();
  });

  it("does not claim that all is well without an answer", async () => {
    show(state({}, { failure: { why: "unreachable", since: "2026-01-01T12:05:00Z" } }));
    expect(await screen.findByText(/CustosHome antwortet nicht/u)).toBeTruthy();
    cleanup();
    show(null);
    expect(await screen.findByText(/konnte nicht geladen werden/u)).toBeTruthy();
  });
});
