import { isIconName } from "@basis-app/ui";
import { areas, entryMovedTo } from "./areas.ts";

describe("the areas of the Workbench", () => {
  it("each show an icon the family has", () => {
    for (const { path, icon } of areas.all()) expect(isIconName(icon ?? ""), path).toBe(true);
    for (const group of areas.groups)
      expect(isIconName(areas.groupIcon(group) ?? ""), group).toBe(true);
  });

  it("keep old addresses working", () => {
    expect(entryMovedTo("monitoring", "options")).toBe("/workbench/checks");
    expect(entryMovedTo("monitoring", "docker~7C")).toBeNull();
    expect(entryMovedTo("monitoring", undefined)).toBeNull();
  });
});
