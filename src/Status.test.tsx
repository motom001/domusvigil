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

  it("moves what somebody knows from the open to the settled ones, and lets it be taken back", async () => {
    const known = { by: "Sam", at: "2026-01-01T12:01:00Z" };
    const end = { to: "2026-01-01T12:01:00Z", end: "known" } as const;
    const given = state(
      { known },
      { settled: [{ id: "app-1", service: { id: "garden", name: "Garden" }, part, ...end }] },
    );
    const home = {
      ...given,
      services: given.services.map((s) => ({ ...s, light: "good" as const })),
    };
    show(home);
    expect(await screen.findByText("Zu Hause ist alles in Ordnung.")).toBeTruthy();
    cleanup();
    show(home, { view: "is-broken" });
    expect(await screen.findByRole("link", { name: "Offen 0" })).toBeTruthy();
    // Once, not again as a fault that is over.
    expect(screen.getByRole("link", { name: "Erledigt 1" })).toBeTruthy();
    cleanup();
    show(home, { view: "is-broken-settled" });
    expect(await screen.findByText(/Sam weiß Bescheid/u)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Nicht mehr bekannt" })).toBeTruthy();
    expect(screen.queryByText("gestört")).toBeNull();
  });

  it("leads from a step to just this entry under Monitoring, but only those who manage", async () => {
    const steps = ["Mit Absicht? Dann [nimm ihn heraus](monitoring)."];
    const id = "docker~7C~7Cdocker~3Aapp";
    const more = {
      id,
      troubles: [{ reason: "stopped", help: { name: "Aus", means: "Aus.", steps } }],
    };
    show(state(more), { view: "garden" });
    const link = await screen.findByRole("link", { name: "nimm ihn heraus" });
    expect(link.getAttribute("href")).toBe(`/workbench/monitoring/docker~7C#${id}`);
    cleanup();
    show(state(more), { view: "garden", manages: false });
    expect(await screen.findByText("Mit Absicht? Dann nimm ihn heraus.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "nimm ihn heraus" })).toBeNull();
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

  it("skips an app and its container at once, and says how to update a container", async () => {
    const row = {
      id: "app",
      name: "app",
      running: "v1.0.2",
      newer: "v1.0.3",
      from: "internet",
      by: "release",
      also: { id: "box", newer: "1.0.3" },
    } as const;
    show(state({ what: "versions", light: "good", troubles: [], versions: [row] }), {
      view: "garden",
    });
    expect(await screen.findByText(/^Wähle „Aktualisieren“/u)).toBeTruthy();
    const sent: unknown[] = [];
    vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
      if (init?.method === "PUT") sent.push([path, JSON.parse(String(init.body))]);
      return Response.json(state());
    });
    screen.getByRole("button", { name: "Überspringen" }).click();
    await vi.waitFor(() =>
      expect(sent).toEqual([
        ["/api/watch/versions/app", { skip: true, newer: "v1.0.3" }],
        ["/api/watch/versions/box", { skip: true, newer: "1.0.3" }],
      ]),
    );
  });

  it("names the version with its entry, and leads from an old address of a version to the service", async () => {
    const version = {
      id: "app",
      name: "app",
      running: "1.0.0",
      newer: null,
      from: "system",
    } as const;
    show(state({ light: "good", troubles: [], version }), { view: "garden", part: "v.garden" });
    expect(await screen.findByText("1.0.0, aktuell")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "1.0.0, aktuell" })).toBeNull();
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

  it("shows the values with their entry, and says when only one of them is noticeable", async () => {
    const values = [
      { id: "a", name: "Mobilteil Küche verbunden", value: false, unit: null, odd: true },
    ] as const;
    const entry = { kind: "other", name: "Telefonie", troubles: [], values } as const;
    show(state({ ...entry, light: "warn", byValue: true }), { view: "garden" });
    expect(await screen.findByText("Ein Messwert von Telefonie ist ungewöhnlich")).toBeTruthy();
    expect(screen.getByText("Mobilteil Küche verbunden nein")).toBeTruthy();
    // The only "known" is that of the value.
    expect(screen.getAllByRole("button", { name: "Ist bekannt" })).toHaveLength(1);
    expect(screen.queryByText("Hier ist nichts zu tun.")).toBeNull();
    cleanup();
    show(state({ ...entry, light: "good", values: [{ ...values[0], accepted: true }] }), {
      view: "garden",
    });
    expect(await screen.findByText("Telefonie: nichts zu tun")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Messwerte" })).toBeTruthy();
    expect(screen.getByText("Mobilteil Küche verbunden")).toBeTruthy();
  });

  it("does not claim that all is well without an answer", async () => {
    show(state({}, { failure: { why: "unreachable", since: "2026-01-01T12:05:00Z" } }));
    expect(await screen.findByText(/CustosHome antwortet nicht/u)).toBeTruthy();
    cleanup();
    show(null);
    expect(await screen.findByText(/konnte nicht geladen werden/u)).toBeTruthy();
  });
});
