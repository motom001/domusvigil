import { plainStep, systemOf } from "../../shared/watch.ts";
import { assess } from "./assess.ts";
import { troubleOf } from "./help.ts";
import { type Item, type Sensor, type Source, toSlug } from "./home.ts";
import { EMPTY, remember } from "./memory.ts";
import { USUAL } from "./settings.ts";

describe("the steps", () => {
  const theirs = {
    package: "docker",
    reason: "stopped",
    name: "Theirs",
    means: "Theirs",
    steps: ["Theirs"],
    link: null,
    de: { name: "Ihres", means: "Ihres", steps: ["Ihres"] },
  };

  it("lead a stopped container to the monitoring, whatever its package says", () => {
    const steps = (language: string, from = "docker") =>
      troubleOf({ id: "stopped" }, from, [theirs], language).help?.steps ?? [];
    expect(steps("de")[0]).toContain("](monitoring)");
    expect(steps("en")[0]).toContain("](monitoring)");
    expect(steps("de", "other")).toEqual([]);
    expect(plainStep("Then [allow it](monitoring).")).toBe("Then allow it.");
    expect(plainStep("See [this](https://example.org).")).toBe("See [this](https://example.org).");
  });

  it("know the connection of an entry by its id", () => {
    expect(systemOf(toSlug("docker|new|docker:garden/app"))).toBe(toSlug("docker|new"));
    expect(systemOf(toSlug("docker||docker:a|b"))).toBe(toSlug("docker|"));
  });
});

describe("a repository", () => {
  const source: Source = { package: "github", connection: null, name: "GitHub" };
  const id = "github:dana/garden";
  const AT = "2026-01-01T12:00:00.000Z";
  const see = (
    values: Readonly<Record<string, number | null>>,
    more: Partial<Item> = {},
    language = "en",
    affected?: Sensor["affected"],
  ) => {
    const item: Item = {
      id,
      name: "dana/garden",
      kind: "repository",
      status: "ok",
      reasons: [],
      version: null,
      source,
      ...more,
    };
    const sensors = Object.entries(values).map(([key, value]): Sensor => {
      const name = `dana/garden: ${key}`;
      return {
        id: `${id}/${key}`,
        item: id,
        name,
        name_de: name,
        value,
        unit: null,
        normal: { max: 0 },
        ...(affected ? { affected } : {}),
        source,
      };
    });
    const memory = remember(EMPTY, { items: [item], sensors, sources: [source], failed: [] }, AT);
    const seen = assess({ memory, settings: USUAL, help: [], looked: {}, language, now: AT });
    return seen.services[0]!.parts[0]!;
  };

  it("says what nobody looked at, and never that it is free of it", () => {
    expect(see({ alerts: 0 }).fine).toBe(
      "GitHub answers and reports no open Dependabot alerts. It is not known whether there are code scanning findings or secret scanning alerts.",
    );
    expect(see({ alerts: 0, code_scanning: 0, secret_scanning: null }, {}, "de").fine).toBe(
      "GitHub antwortet und meldet keine offenen Dependabot-Warnungen oder Code-Scanning-Funde. Nicht bekannt ist, ob es Secret-Scanning-Warnungen gibt.",
    );
    expect(see({ alerts: 0, code_scanning: 0, secret_scanning: 0 }).fine).toBe(
      "GitHub answers and reports no open Dependabot alerts, code scanning findings, or secret scanning alerts.",
    );
  });

  it("names the findings in the order of the package, the most severe first", () => {
    const affected = [
      { id: "2", name: "Zip", detail: "high" },
      { id: "1", name: "Archive", detail: "medium" },
    ];
    const names = see({ code_scanning: 2 }, {}, "en", affected).values?.[0]?.affected;
    expect(names?.map(({ name }) => name)).toEqual(["Zip", "Archive"]);
  });

  it("is not in order with open findings, by its state or by the number alone", () => {
    const reasons = [{ id: "code_scanning_alerts", detail: "12 open, 1 critical, 4 high" }];
    expect(see({ code_scanning: 12 }, { status: "degraded", reasons })).toMatchObject({
      light: "warn",
      link: "https://github.com/dana/garden/security/code-scanning",
    });
    const byNumber = see({ alerts: 0, code_scanning: 12 });
    expect(byNumber).toMatchObject({ light: "warn", byValue: true });
    expect(byNumber.fine).not.toContain("code scanning");
  });
});
