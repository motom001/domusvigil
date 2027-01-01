// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createTexts } from "@basis-app/workbench";
import { TEXTS } from "../shared/texts.ts";
import type { Selection } from "../shared/watch.ts";
import { MonitoringPage } from "./Monitoring.tsx";

const value = {
  watch: true,
  min: null,
  max: null,
  usualMin: null,
  usualMax: null,
  is: null,
  usualIs: null,
  odd: false,
  at: "app",
  of: "app",
};
const selection: Selection = {
  options: { minutes: 5, lookUp: true, every: 24, at: "03:00", weekday: 1, zone: "UTC" },
  services: [],
  systems: [
    {
      id: "box",
      name: "Box",
      package: "box",
      reports: [{ name: "Kein Signal", means: "Das Kabel ist lose." }],
      watch: true,
      address: "",
      usualAddress: "",
      knownAddress: "",
      items: [
        {
          key: "app",
          name: "app",
          kind: "container",
          usual: "Garden",
          watch: true,
          mayBeOff: false,
          service: "",
          light: "bad",
          trouble: "Container läuft nicht",
        },
      ],
      values: [
        { ...value, key: "down", name: "Download", value: 292, unit: "Mbit/s" },
        { ...value, key: "uptime", name: "Laufzeit", value: 72000, min: 7200, unit: "s" },
        { ...value, key: "phones", name: "Telefone", value: 3, unit: null },
        { ...value, key: "fallback", name: "Fallback", value: false, unit: null },
      ],
    },
  ],
};

describe("what is watched of a system", () => {
  beforeEach(async () => {
    vi.stubGlobal("fetch", async () => Response.json(selection));
    render(<MonitoringPage texts={createTexts("de", TEXTS)} id="box" narrow={false} />);
    await screen.findByRole("switch", { name: "Dieses System überwachen" });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("locks the switches of the entries while the system is off", () => {
    const entry = () => screen.getByRole<HTMLButtonElement>("switch", { name: "app: Überwachen" });
    expect(entry().disabled).toBe(false);
    fireEvent.click(screen.getByRole("switch", { name: "Dieses System überwachen" }));
    expect(entry().disabled).toBe(true);
  });

  it("names the unit at the limits, and nothing where there is none", () => {
    const names = screen
      .getAllByRole("spinbutton")
      .map((field) => field.getAttribute("aria-label"));
    expect(names).toEqual([
      "Download: Normal ab (Mbit/s)",
      "Download: Normal bis (Mbit/s)",
      "Laufzeit: Normal ab (Stunden)",
      "Laufzeit: Normal bis (Stunden)",
      "Telefone: Normal ab",
      "Telefone: Normal bis",
    ]);
  });

  it("takes the limits of a duration in hours", () => {
    const from = screen.getByLabelText<HTMLInputElement>("Laufzeit: Normal ab (Stunden)");
    expect(from.value).toBe("2");
    fireEvent.change(from, { target: { value: "0.333" } });
    expect(from.value).toBe("0.333");
  });

  it("shows the values with their entry and locks them with it", () => {
    const table = screen.getByRole("table", { name: "Messwerte von app" });
    const down = within(table).getByRole<HTMLButtonElement>("switch", {
      name: "Download: Überwachen",
    });
    expect(down.disabled).toBe(false);
    fireEvent.click(screen.getByRole("switch", { name: "app: Überwachen" }));
    expect(down.disabled).toBe(true);
  });

  it("lets a person say which state of a yes or no is normal", () => {
    const normal = screen.getByRole<HTMLSelectElement>("combobox", {
      name: "Fallback: Normal ist",
    });
    expect(normal.closest("label")?.textContent).toMatch(/^Normal ist/u);
    expect(normal.selectedOptions[0]?.text).toBe("egal (keine Meldung)");
    fireEvent.change(normal, { target: { value: "false" } });
    expect(normal.selectedOptions[0]?.text).toBe("Nein");
  });

  it("says what is checked, what can be reported and how each entry is now", () => {
    screen.getByText("Prüft, ob Box antwortet und was es über seinen eigenen Zustand sagt.");
    const report = screen.getByText("Das Kabel ist lose.", { exact: false });
    expect(report.closest("ul")?.hidden).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /^Was es melden kann/u }));
    expect(report.closest("ul")?.hidden).toBe(false);
    screen.getByText("Container läuft nicht");
  });
});
