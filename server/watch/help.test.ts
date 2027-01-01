import { plainStep, systemOf } from "../../shared/watch.ts";
import { troubleOf } from "./help.ts";
import { toSlug } from "./home.ts";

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
