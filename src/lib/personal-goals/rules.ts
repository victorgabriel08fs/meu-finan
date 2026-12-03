/**
 * Personal and professional goals of the Assistente (flag
 * `assistente_pessoal`): goals without money (a course, a certification, a
 * book) split into ordered steps. The limits, the areas and the status.
 * Pure; dates come from the finance engine, never the other way round.
 */

export const PERSONAL_GOAL_NAME_MAX = 60;
/** Length of a step's title. */
export const PERSONAL_GOAL_STEP_MAX = 80;
/** Active goals a person may have at once (done and archived do not count). */
export const PERSONAL_GOALS_ACTIVE_MAX = 20;
export const PERSONAL_GOAL_STEPS_MAX = 30;
/** A deadline up to this many days away is "soon" (warning colour). */
export const PERSONAL_GOAL_SOON_DAYS = 14;
export const PERSONAL_GOAL_DEADLINE_MAX_YEARS = 10;
/** How far (in progress ratio) from the expected pace still counts as on track. */
export const PERSONAL_GOAL_PACE_MARGIN = 0.15;
/** Goals the hub's "Próximos passos" shows. */
export const PERSONAL_GOALS_HUB_MAX = 3;

/** The same list as PERSONAL_GOAL_AREAS in src/server/db/schema/enums.ts. */
export const PERSONAL_GOAL_AREAS = [
  "personal",
  "professional",
  "health",
  "studies",
  "relationships",
  "leisure",
  "other",
] as const;
export type PersonalGoalArea = (typeof PERSONAL_GOAL_AREAS)[number];

/** Each area's fixed label, Lucide icon (the UI maps it) and colour token. */
export const AREA_META: Record<
  PersonalGoalArea,
  { label: string; icon: string; color: string }
> = {
  personal: { label: "Pessoal", icon: "user-round", color: "cat-1" },
  professional: {
    label: "Profissional",
    icon: "briefcase-business",
    color: "cat-4",
  },
  health: { label: "Saúde", icon: "heart-pulse", color: "cat-6" },
  studies: { label: "Estudos", icon: "graduation-cap", color: "cat-7" },
  relationships: {
    label: "Relacionamentos",
    icon: "users-round",
    color: "cat-2",
  },
  leisure: { label: "Lazer", icon: "palette", color: "cat-5" },
  other: { label: "Outra", icon: "target", color: "cat-3" },
};

export function isPersonalGoalArea(value: string): value is PersonalGoalArea {
  return (PERSONAL_GOAL_AREAS as readonly string[]).includes(value);
}

export type PersonalGoalStatus = "active" | "done" | "archived";

/** Archived wins over done: an archived goal keeps its completion day. */
export function goalStatus(goal: {
  completedOn: string | null;
  archivedAt: Date | string | null;
}): PersonalGoalStatus {
  if (goal.archivedAt !== null) return "archived";
  if (goal.completedOn !== null) return "done";
  return "active";
}

/** Trims and collapses the spaces of a goal's name or a step's title. */
export function normalizeGoalText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
