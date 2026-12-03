import { describe, expect, it } from "vitest";
import {
  PERSONAL_GOAL_AREAS,
  PERSONAL_GOAL_NAME_MAX,
  PERSONAL_GOAL_STEP_MAX,
  PERSONAL_GOAL_STEPS_MAX,
} from "./rules";
import { PERSONAL_GOAL_TEMPLATES } from "./templates";

describe("personal goal templates", () => {
  it("fit the limits", () => {
    expect(PERSONAL_GOAL_TEMPLATES).toHaveLength(5);
    for (const template of PERSONAL_GOAL_TEMPLATES) {
      expect(template.name.length).toBeLessThanOrEqual(PERSONAL_GOAL_NAME_MAX);
      expect(PERSONAL_GOAL_AREAS).toContain(template.area);
      expect(template.steps.length).toBeLessThanOrEqual(
        PERSONAL_GOAL_STEPS_MAX,
      );
      for (const step of template.steps) {
        expect(step.length).toBeLessThanOrEqual(PERSONAL_GOAL_STEP_MAX);
      }
    }
  });
});
