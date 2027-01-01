// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createTexts } from "@basis-app/workbench";
import { TEXTS } from "../shared/texts.ts";
import { LIMIT, type Lookups } from "../shared/watch.ts";
import { ChecksPage } from "./Checks.tsx";
import { VersionCheckPage } from "./Lookups.tsx";

const at = "2026-01-10T12:00:00Z";
const image = (name: string) =>
  ({
    id: name,
    hosts: ["ghcr.io", "api.github.com"],
    about: `ghcr.io/example/${name}:1.2.0`,
    question: "higher",
    for: [{ name, kind: "container" }],
    asked: [{ address: `ghcr.io/v2/example/${name}/tags/list`, answer: 200 }],
    at,
    result: "same",
  }) as const;
const lookups: Lookups = {
  choice: { lookUp: true, every: 24, at: "04:00", weekday: 1, zone: "UTC" },
  demo: false,
  next: null,
  busy: false,
  run: null,
  sources: [
    {
      id: "github:example/core",
      hosts: ["api.github.com"],
      about: "example/core",
      question: "release",
      for: [{ name: "Core", kind: "app" }],
      asked: [{ address: "api.github.com/repos/example/core/releases/latest", answer: 403 }],
      at,
      result: "failed",
      failed: LIMIT,
    },
    image("garden"),
    image("pond"),
  ],
};
const texts = createTexts("de", TEXTS);

describe("the settings of the checks", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows one line for each address, which says already when something failed", async () => {
    vi.stubGlobal("fetch", async () => Response.json(lookups));
    render(<VersionCheckPage texts={texts} narrow={false} />);
    const github = await screen.findByRole("button", {
      name: /^api\.github\.com.*1 fehlgeschlagen/u,
    });
    const ghcr = screen.getByRole("button", { name: /^ghcr\.io.*2 Einträge/u });
    expect(screen.queryByText("example/core")?.closest("[hidden]")).not.toBeNull();
    fireEvent.click(github);
    expect(screen.getByText("example/core").closest("[hidden]")).toBeNull();
    expect(screen.getByText("ghcr.io/example/pond:1.2.0").closest("[hidden]")).not.toBeNull();
    fireEvent.click(ghcr);
    const url = screen.getByText("https://ghcr.io/v2/example/pond/tags/list");
    expect(url.closest("[hidden]")).not.toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: /^1 Adresse abgefragt/u })[2]!);
    expect(url.closest("[hidden]")).toBeNull();
  });

  it("offers once a day, keeps an odd number, and says how late a fault may show", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ minutes: 7 }));
    render(<ChecksPage texts={texts} narrow={false} />);
    const often = await screen.findByLabelText<HTMLSelectElement>("Wie oft");
    expect(often.value).toBe("7");
    fireEvent.change(often, { target: { value: "1440" } });
    expect(screen.getByText("Eine Störung kann bis zu 24 Stunden unbemerkt bleiben.")).toBeTruthy();
  });
});
