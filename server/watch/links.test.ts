import { selectionOf, assess } from "./assess.ts";
import type { Item, Sensor, Source } from "./home.ts";
import { affectedDetail, affectedLink, itemLink, readAddress, valueLink } from "./links.ts";
import { EMPTY, remember } from "./memory.ts";
import { USUAL, choose, readChoice } from "./settings.ts";

const HOME: Source = { package: "home_assistant", connection: "new", name: "Home Assistant" };
const GITHUB: Source = { package: "github", connection: null, name: "GitHub" };
const item = (source: Source, id: string, more: Partial<Item> = {}): Item => ({
  id,
  name: id,
  kind: "app",
  status: "ok",
  reasons: [],
  version: null,
  source,
  ...more,
});
const sensor = (source: Source, of: string, id: string): Sensor => ({
  id,
  item: of,
  name: id,
  name_de: id,
  value: 1,
  unit: null,
  source,
});
const AT = "2026-01-01T12:00:00.000Z";

describe("the way into the system", () => {
  it("leads to the list behind a value of Home Assistant, whichever of its pages was copied", () => {
    const link = (id: string, address?: string) =>
      valueLink(sensor(HOME, "home_assistant:core", `home_assistant:${id}`), address);
    expect(link("unreachable", "https://ha.example.org")).toBe(
      "https://ha.example.org/config/entities?status=unavailable",
    );
    expect(link("failed_integrations", "https://ha.example.org/lovelace/0")).toBe(
      "https://ha.example.org/config/integrations/dashboard",
    );
    expect(link("something_new", "https://ha.example.org")).toBe("https://ha.example.org");
    expect(link("unreachable")).toBeUndefined();
  });

  it("knows where GitHub is", () => {
    const repository = "github:dana/garden";
    expect(valueLink(sensor(GITHUB, repository, `${repository}/alerts`))).toBe(
      "https://github.com/dana/garden/security/dependabot",
    );
    expect(itemLink(item(GITHUB, repository))).toBe("https://github.com/dana/garden");
    expect(valueLink(sensor(GITHUB, repository, `${repository}/code_scanning`))).toBe(
      "https://github.com/dana/garden/security/code-scanning",
    );
    for (const [id, page] of [
      ["old_pulls", "pulls"],
      ["new_issues_24h", "issues"],
    ])
      expect(valueLink(sensor(GITHUB, repository, `${repository}/${id}`))).toContain(
        `https://github.com/dana/garden/${page}?q=`,
      );
    const open = (...ids: string[]) =>
      itemLink(
        item(GITHUB, repository, { status: "degraded", reasons: ids.map((id) => ({ id })) }),
      );
    expect(open("dependabot_alerts")).toBe("https://github.com/dana/garden/security/dependabot");
    expect(open("code_scanning_alerts")).toBe(
      "https://github.com/dana/garden/security/code-scanning",
    );
    expect(open("dependabot_alerts", "code_scanning_alerts")).toBe(
      "https://github.com/dana/garden/security",
    );
    expect(open("alerts_off")).toBe("https://github.com/dana/garden");
  });

  it("gives a container no way, because it has no page of its own", () => {
    const docker: Source = { package: "docker", connection: null, name: "Docker" };
    const address = "https://docker.example.org";
    expect(itemLink(item(docker, "docker:a/b", { kind: "container" }), address)).toBeUndefined();
    expect(itemLink(item(docker, "docker:engine"), address)).toBe(address);
  });

  it("takes web addresses only", () => {
    expect(readAddress(" https://ha.example.org/?a=1#b ")).toBe("https://ha.example.org");
    expect(readAddress("http://192.0.2.1:8123/x/")).toBe("http://192.0.2.1:8123/x");
    for (const wrong of ["javascript:alert(1)", "https://dana:secret@example.org", "ha", "", 1])
      expect(readAddress(wrong)).toBeNull();
    const choice = { watch: true, items: [], values: [] };
    expect(readChoice({ ...choice, address: "javascript:alert(1)" })).toBeNull();
    expect(readChoice({ ...choice, address: "" })).toMatchObject({ address: "" });
  });

  it("shows up at the value, the entry and in the Workbench once an address is saved", () => {
    const core = item(HOME, "home_assistant:core");
    const said = {
      items: [core],
      sensors: [sensor(HOME, core.id, "home_assistant:unreachable")],
      sources: [HOME],
      failed: [],
    };
    const memory = remember(EMPTY, said, AT);
    const choice = readChoice({
      watch: true,
      address: "https://ha.example.org/",
      items: [],
      values: [],
    });
    const settings = choose(USUAL, "home_assistant|new", choice!);
    const see = (from: typeof settings) =>
      assess({ memory, settings: from, help: [], looked: {}, language: "en", now: AT });
    const parts = see(settings).services.flatMap((s) => s.parts);
    const link = "https://ha.example.org/config/entities?status=unavailable";
    expect(parts.find((p) => p.what === "item")?.link).toBe("https://ha.example.org");
    expect(parts.find((p) => p.what === "item")?.values?.[0]?.link).toBe(link);
    expect(selectionOf({ memory, settings, help: [], language: "en" }).systems[0]).toMatchObject({
      address: "https://ha.example.org",
      values: [{ link }],
    });
    expect(JSON.stringify(see(USUAL))).not.toContain("link");
  });

  it("names the entries behind a value, each with the way to its page", () => {
    const told: Source = { ...HOME, address: "https://ha.example.org" };
    const core = item(told, "home_assistant:core");
    const affected = [
      { id: "b", name: "Valve", path: "/config/devices/device/b" },
      { id: "a", name: "Cellar door", detail: "Cellar", link: "https://elsewhere.example.org/a" },
      { id: "c", name: "Zone" },
    ];
    const row = (more: Partial<Sensor>, address?: string) => {
      const one = {
        ...sensor(told, core.id, "home_assistant:unreachable_devices"),
        affected,
        ...more,
      };
      const said = { items: [core], sensors: [one], sources: [told], failed: [] };
      const settings = address
        ? { ...USUAL, sources: { "home_assistant|new": { address } } }
        : USUAL;
      const memory = remember(EMPTY, said, AT);
      const seen = assess({ memory, settings, help: [], looked: {}, language: "en", now: AT });
      return seen.services[0]?.parts[0]?.values?.[0];
    };
    expect(row({ value: 5 })).toMatchObject({
      more: 2,
      affected: [
        { name: "Cellar door", detail: "Cellar", link: "https://elsewhere.example.org/a" },
        { name: "Valve", link: "https://ha.example.org/config/devices/device/b" },
        { id: "c", name: "Zone" },
      ],
    });
    expect(row({}, "https://own.example.org/lovelace/0")?.affected?.[1]?.link).toBe(
      "https://own.example.org/config/devices/device/b",
    );
    // Connected switches: the number counts those that are there.
    expect(row({ value: 40, normal: { min: 43 } })).not.toHaveProperty("more");
    expect(row({ affected: [] })).not.toHaveProperty("affected");
  });

  it("opens the very update, and leaves out firmware counted in one long number", () => {
    const told: Source = { ...HOME, address: "https://ha.example.org" };
    const update = { id: "update.lamp", name: "Lamp", path: "/config/updates" };
    expect(affectedLink(update, told)).toBe(
      "https://ha.example.org/config/updates?more-info-entity-id=update.lamp",
    );
    expect(affectedDetail({ ...update, detail: "50331681" }, told)).toBeUndefined();
    for (const detail of ["v3.0.0", "2026", "Cellar"])
      expect(affectedDetail({ ...update, detail }, told)).toBe(detail);
  });

  it("takes the address CustosHome says, unless a person entered another one", () => {
    const told: Source = { ...HOME, address: "https://told.example.org" };
    const core = item(told, "home_assistant:core");
    expect(itemLink(core)).toBe("https://told.example.org");
    expect(itemLink(core, "https://own.example.org")).toBe("https://own.example.org");
    const said = { items: [core], sensors: [], sources: [told], failed: [] };
    const memory = remember(EMPTY, said, AT);
    expect(
      selectionOf({ memory, settings: USUAL, help: [], language: "en" }).systems[0],
    ).toMatchObject({ address: "", knownAddress: "https://told.example.org" });
  });
});
