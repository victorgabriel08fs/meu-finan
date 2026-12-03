import { describe, expect, it } from "vitest";
import { AREA_ICONS } from "@/components/assistant/personal-goal-areas-ui";
import {
  HABIT_COLOR_TOKENS,
  PERSONAL_GOAL_AREAS as SCHEMA_AREAS,
} from "@/server/db/schema/enums";
import {
  AREA_META,
  goalStatus,
  normalizeGoalText,
  PERSONAL_GOAL_AREAS,
} from "./rules";

describe("personal goal rules", () => {
  it("lists the same areas as the schema", () => {
    expect(PERSONAL_GOAL_AREAS).toEqual(SCHEMA_AREAS);
  });

  it("gives every area a label, an icon of the UI map and a habit colour", () => {
    for (const area of PERSONAL_GOAL_AREAS) {
      const meta = AREA_META[area];
      expect(meta.label).not.toBe("");
      expect(AREA_ICONS[area]).toBeDefined();
      expect(HABIT_COLOR_TOKENS).toContain(meta.color);
    }
  });

  it("reads archived over done over active", () => {
    expect(goalStatus({ completedOn: null, archivedAt: null })).toBe("active");
    expect(goalStatus({ completedOn: "2026-12-01", archivedAt: null })).toBe(
      "done",
    );
    expect(
      goalStatus({ completedOn: "2026-12-01", archivedAt: new Date() }),
    ).toBe("archived");
  });

  it("trims and collapses spaces", () => {
    expect(normalizeGoalText("  Ler   o\tlivro ")).toBe("Ler o livro");
  });
});
