/**
 * Suggestions for the next focus, taken from the week: they only fill the
 * field, the person writes the focus. Deterministic.
 */
import type { BudgetStatus } from "@/lib/finance/budget";
import {
  normalizeWeeklyFocus,
  WEEK_MOOD_MIN_DAYS,
  WEEKLY_FOCUS_MAX,
} from "./week";

export const FOCUS_SUGGESTIONS_MAX = 3;
/** Below this average mood (with enough days) rest is suggested. */
const LOW_MOOD = 3;

export type FocusSuggestionsInput = {
  budgetItems: readonly {
    name: string;
    spentCents: number;
    budgetCents: number;
    pace: { status: BudgetStatus };
  }[];
  habits: readonly { name: string; ratio: number }[];
  /** Active personal goals in the person's order. */
  goals: readonly {
    name: string;
    deadline: string | null;
    next: { title: string } | null;
  }[];
  mood: { average: number | null; recorded: number };
};

export function focusSuggestions(input: FocusSuggestionsInput): string[] {
  const out: string[] = [];
  const add = (text: string) => {
    const clean = normalizeWeeklyFocus(text)?.slice(0, WEEKLY_FOCUS_MAX);
    if (clean && !out.includes(clean)) out.push(clean);
  };

  const over = input.budgetItems
    .filter(
      (item) => item.pace.status === "over" || item.pace.status === "ahead",
    )
    .sort(
      (a, b) => b.spentCents / b.budgetCents - a.spentCents / a.budgetCents,
    )[0];
  if (over) add(`Gastar menos com ${over.name}`);

  const behind = input.habits
    .filter((habit) => habit.ratio < 1)
    .reduce<{ name: string; ratio: number } | null>(
      (lowest, habit) =>
        lowest === null || habit.ratio < lowest.ratio ? habit : lowest,
      null,
    );
  if (behind) add(`Manter “${behind.name}” em dia`);

  const dated = input.goals
    .filter((goal) => goal.deadline !== null)
    .sort((a, b) => ((a.deadline ?? "") < (b.deadline ?? "") ? -1 : 1));
  const goal = dated[0] ?? input.goals[0];
  if (goal) add(goal.next ? goal.next.title : `Avançar na meta “${goal.name}”`);

  if (
    input.mood.average !== null &&
    input.mood.recorded >= WEEK_MOOD_MIN_DAYS &&
    input.mood.average < LOW_MOOD
  ) {
    add("Reservar um tempo para descansar");
  }
  return out.slice(0, FOCUS_SUGGESTIONS_MAX);
}
