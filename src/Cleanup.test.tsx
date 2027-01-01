// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createTexts } from "@basis-app/workbench";
import { TEXTS } from "../shared/texts.ts";
import type { CleanupPlan, CleanupRun, UnusedImage } from "../shared/watch.ts";
import { CleanupDialog, CleanupProgress } from "./Cleanup.tsx";
import { useTimes } from "./home.ts";

const image = (id: string, tags: string[] = [], more: Partial<UnusedImage> = {}): UnusedImage => ({
  id,
  tags,
  name: tags.join(", ") || "ghcr.io/example/web",
  size: 200e6,
  created: "2026-12-20T09:00:00Z",
  ...more,
});
const plan: CleanupPlan = {
  missing: [],
  images: [
    image("a1"),
    image("a2"),
    image("b1", ["example/tool:latest"]),
    image("c1", ["example/two:1", "example/two:latest"], { stays: true }),
  ],
};
const texts = createTexts("de", TEXTS);

describe("removing unused images", () => {
  let sent: unknown[] = [];
  const show = (given: CleanupPlan) => {
    sent = [];
    vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
      if (init?.method !== "POST") return Response.json(given);
      sent.push([path, JSON.parse(String(init.body))]);
      return new Response(null, { status: 204 });
    });
    render(<CleanupDialog id="unused" texts={texts} onClose={() => {}} />);
  };
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const box = (name: RegExp) => screen.getByRole<HTMLInputElement>("checkbox", { name });
  const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

  it("chooses what has no tag, and leaves the rest to the person", async () => {
    show(plan);
    await screen.findByText(/^2 Images ausgewählt, zusammen 400 MB/u);
    expect(box(/^ghcr\.io\/example\/web/u).checked).toBe(true);
    expect(box(/^example\/tool:latest/u).checked).toBe(false);
    expect(box(/^example\/two:1/u).disabled).toBe(true);
    expect(button("2 Images löschen").disabled).toBe(true);
  });

  it("sends exactly the choice, once it is confirmed", async () => {
    show(plan);
    await screen.findByText(/^2 Images ausgewählt/u);
    fireEvent.click(box(/^Ich brauche/u));
    // Another choice needs another word.
    fireEvent.click(box(/^a1/u));
    fireEvent.click(box(/^example\/tool:latest/u));
    expect(box(/^ghcr\.io\/example\/web/u).indeterminate).toBe(true);
    expect(button("2 Images löschen").disabled).toBe(true);
    fireEvent.click(box(/^Ich brauche/u));
    fireEvent.click(button("2 Images löschen"));
    const images = [
      { id: "a2", tags: [] },
      { id: "b1", tags: ["example/tool:latest"] },
    ];
    await vi.waitFor(() => expect(sent).toEqual([["/api/watch/cleanups/unused", { images }]]));
  });

  it("names the missing right instead", async () => {
    show({ block: "rights", missing: ["docker.images.remove"], images: [] });
    expect(await screen.findByText("docker.images.remove")).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("shows the way to the answer, and how it ended", () => {
    const run: CleanupRun = {
      id: "unused",
      by: "Sam",
      from: "2027-01-01T12:00:00Z",
      chosen: 3,
      removed: 0,
      size: 0,
      kept: [],
    };
    const Shown = ({ given }: { readonly given: CleanupRun }) => (
      <CleanupProgress run={given} texts={texts} times={useTimes("de")} manages />
    );
    render(<Shown given={{ ...run, asked: true, url: "https://c.example.org/1" }} />);
    const link = screen.getByRole("link", { name: /In CustosHome antworten/u });
    expect(link.getAttribute("href")).toBe("https://c.example.org/1");
    cleanup();
    const kept = [{ name: "web a1", why: "used", says: "web" }] as const;
    render(<Shown given={{ ...run, to: run.from, removed: 2, size: 2.5e9, kept }} />);
    expect(screen.getByText(/^2 Images gelöscht, zusammen 2,5 GB/u)).toBeTruthy();
    expect(screen.getByText("wird jetzt von web genutzt")).toBeTruthy();
  });
});
