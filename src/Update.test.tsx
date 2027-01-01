// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createTexts } from "@basis-app/workbench";
import { TEXTS } from "../shared/texts.ts";
import type { HomeState, UpdatePlan, UpdateRun, VersionRow } from "../shared/watch.ts";
import { StatusPage } from "./Status.tsx";

const row: VersionRow = {
  id: "box",
  name: "Web",
  running: "1.2.0",
  newer: "2.0.0",
  from: "internet",
  by: "tag",
  tag: "1.2.0",
  container: "box",
};
const home = (versions: readonly VersionRow[], updates: readonly UpdateRun[] = []): HomeState => ({
  from: "custoshome",
  at: "2026-01-01T12:05:00Z",
  services: [
    {
      id: "web",
      name: "Web",
      group: "other",
      light: "good",
      newer: versions.length > 0,
      parts: [
        {
          id: "v.web",
          what: "versions",
          name: "",
          light: "good",
          troubles: [],
          source: "Docker",
          versions,
          updates,
        },
      ],
    },
  ],
  settled: [],
});
const plan: UpdatePlan = {
  id: "box",
  name: "Web",
  image: "example/web:1.2.0",
  before: "1.2.0",
  moving: null,
  choices: [
    { tag: "2.0.0", name: "2.0.0" },
    { tag: "1.2.1", name: "1.2.1" },
  ],
  missing: [],
  siblings: [],
  compose: { how: "hand", file: null },
};
const run: UpdateRun = {
  id: "box",
  name: "Web",
  by: "Sam",
  from: "2026-01-01T12:00:00Z",
  image: "example/web:1.2.0",
  before: "1.2.0",
  after: "2.0.0",
  steps: [{ what: "pull", state: "done", at: "2026-01-01T12:00:00Z" }],
};

describe("updating a container", () => {
  let sent: unknown[] = [];
  const show = (state: HomeState, given: UpdatePlan = plan, manages = true) => {
    sent = [];
    vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
      if (init?.method === "POST" || init?.method === "PUT") {
        sent.push([init.method, path, JSON.parse(String(init.body))]);
        return new Response(null, { status: 204 });
      }
      return Response.json(path.includes("update-plans") ? given : state);
    });
    render(
      <StatusPage
        texts={createTexts("de", TEXTS)}
        person="sam"
        manages={manages}
        view="web"
        part="v.web"
      />,
    );
  };
  const open = async () =>
    fireEvent.click(await screen.findByRole("button", { name: "Aktualisieren" }));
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

  it("asks for the version and a word on the backup, then begins", async () => {
    show(home([row]));
    await open();
    const choice = await screen.findByLabelText("Aktualisieren auf");
    expect(screen.getByText(/^Die erste Zahl der Version ändert sich/u)).toBeTruthy();
    fireEvent.change(choice, { target: { value: "1.2.1" } });
    expect(screen.queryByText(/^Die erste Zahl der Version ändert sich/u)).toBeNull();
    const start = screen
      .getAllByRole<HTMLButtonElement>("button", { name: "Aktualisieren" })
      .at(-1);
    expect(start?.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(start?.disabled).toBe(false);
    if (start) fireEvent.click(start);
    await vi.waitFor(() =>
      expect(sent).toEqual([["POST", "/api/watch/updates/box", { tag: "1.2.1" }]]),
    );
  });

  it("explains a moving tag, and points out an old backup", async () => {
    const at = new Date(Date.now() - 12 * 24 * 3_600_000).toISOString();
    const choices = [{ tag: "latest", name: "2.0.0" }];
    show(home([row]), { ...plan, moving: "latest", choices, lastBackup: at });
    await open();
    expect(await screen.findByText(/^Dieser Container folgt dem Tag „latest“/u)).toBeTruthy();
    expect(screen.queryByLabelText("Aktualisieren auf")).toBeNull();
    expect(screen.getByText(/Sie ist 12 Tage alt/u)).toBeTruthy();
  });

  it("says which rights are missing instead of beginning", async () => {
    show(home([row]), { ...plan, block: "rights", missing: ["docker.images.pull"] });
    await open();
    expect(await screen.findByText("docker.images.pull")).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("names the tool CustosHome turned down, and how to open it", async () => {
    const failed = {
      what: "pull",
      state: "failed",
      at: run.from,
      why: "forbidden",
      tool: "docker.images.pull",
      says: "No such tool (404)",
    } as const;
    show(home([row], [{ ...run, steps: [failed], to: run.from, end: "unchanged" }]));
    expect(await screen.findByText("docker.images.pull")).toBeTruthy();
    expect(screen.getByText(/ist gesperrt, bis seine eigene Zeile/u)).toBeTruthy();
    expect(screen.getByText("CustosHome sagt: No such tool (404)")).toBeTruthy();
  });

  it("offers it only to those who manage", async () => {
    show(home([row]), plan, false);
    expect(await screen.findByText("2.0.0")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Aktualisieren" })).toBeNull();
  });

  it("shows what CustosHome asks, and the way to the answer", async () => {
    const asked = { what: "replace", state: "asked", at: run.from, url: "https://c.example.org/1" };
    show(home([row], [{ ...run, steps: [...run.steps, asked as never] }]));
    const link = await screen.findByRole("link", { name: /In CustosHome antworten/u });
    expect(link.getAttribute("href")).toBe("https://c.example.org/1");
    // No second one beside it.
    expect(screen.queryByRole("button", { name: "Aktualisieren" })).toBeNull();
  });

  it("leaves an unclear end to the person", async () => {
    const check = { what: "check", state: "failed", at: run.from, why: "unclear" } as const;
    show(home([], [{ ...run, steps: [...run.steps, check], to: run.from, end: "open" }]));
    fireEvent.click(await screen.findByRole("button", { name: "Alte zurückholen" }));
    await vi.waitFor(() =>
      expect(sent).toEqual([["PUT", "/api/watch/updates/box", { next: "restore" }]]),
    );
  });
});
