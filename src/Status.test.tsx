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
  settled: [],
  ...home,
});
const show = (
  home: HomeState | null,
  props: { view?: string; part?: string; manages?: boolean } = {},
) => {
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

  it("names the connection when there are several of a kind", async () => {
    const more = {
      name: "Garden",
      kind: "app",
      source: "Alt",
      oneOfSeveral: true,
      atFirst: true,
    } as const;
    show(state(more));
    expect(await screen.findByText("Garden, Verbindung „Alt“: Container läuft nicht")).toBeTruthy();
    expect(screen.getByText(/^bemerkt am 01\.01\.2026/u)).toBeTruthy();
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

  it("keeps a fault in reach after it is over, beside the open ones", async () => {
    const over: HomeState["settled"] = [
      {
        id: "app-1",
        service: { id: "garden", name: "Garden" },
        part: { ...part, note: "Der Speicher war voll." },
        to: "2026-01-01T13:00:00Z",
        end: "good",
      },
    ];
    const fine = state({ light: "good", troubles: [] }, { settled: over });
    // The address of the open fault, still in the browser when it ends.
    show(fine, { view: "is-broken", part: "app", manages: false });
    expect(await screen.findByText(/wieder in Ordnung/u)).toBeTruthy();
    expect(screen.getByText("Er ist gestoppt.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Offen 0" }).getAttribute("aria-current")).toBe("page");
    const settled = screen.getByRole("link", { name: "Erledigt 1" });
    expect(settled.getAttribute("href")).toBe("/status/is-broken-settled");
    cleanup();
    // The same when the entry itself is gone.
    show({ ...fine, services: [] }, { view: "is-broken-settled", manages: false });
    expect(await screen.findByText("Der Speicher war voll.")).toBeTruthy();
    cleanup();
    show(fine, { view: "is-noticeable-settled" });
    expect((await screen.findAllByText("Noch ist nichts erledigt.")).length).toBeGreaterThan(0);
  });

  it("says how a newer version is known, and lets those who manage skip it", async () => {
    const row = {
      id: "app",
      name: "app",
      running: "1.0.0",
      newer: "",
      from: "internet",
      by: "image",
      tag: "latest",
    } as const;
    const versions = (more = {}): Partial<Part> => ({
      what: "versions",
      light: "good",
      troubles: [],
      versions: [{ ...row, ...more }],
    });
    show(state(versions()), { view: "is-new" });
    expect(await screen.findByText(/Hinter dem Tag „latest“/u)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Überspringen" })).toBeTruthy();
    cleanup();
    show(state(versions()), { view: "is-new", manages: false });
    expect(await screen.findByText(/Hinter dem Tag „latest“/u)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Überspringen" })).toBeNull();
    cleanup();
    const skipped = { by: "Sam", at: "2026-01-01T12:01:00Z" };
    show(state(versions({ newer: "1.1.0", skipped })), { view: "garden" });
    expect(await screen.findByText(/Übersprungen von Sam/u)).toBeTruthy();
    expect(screen.getByText("1.1.0 übersprungen")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Wieder anzeigen" })).toBeTruthy();
  });

  it("asks those who manage where a container belongs", async () => {
    const home = state();
    const maybe = { part: "app", services: [{ id: "new", name: "Neu" }] };
    const unclear = { ...home, services: home.services.map((s) => ({ ...s, maybe })) };
    show(unclear, { view: "garden" });
    expect(await screen.findByRole("button", { name: "Gehört zu Neu" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ist ein eigener Dienst" })).toBeTruthy();
    cleanup();
    show(unclear, { view: "garden", manages: false });
    expect(await screen.findByText("Er ist gestoppt.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Gehört zu Neu" })).toBeNull();
  });

  it("does not claim that all is well without an answer", async () => {
    show(state({}, { failure: { why: "unreachable", since: "2026-01-01T12:05:00Z" } }));
    expect(await screen.findByText(/CustosHome antwortet nicht/u)).toBeTruthy();
    cleanup();
    show(null);
    expect(await screen.findByText(/konnte nicht geladen werden/u)).toBeTruthy();
  });
});
