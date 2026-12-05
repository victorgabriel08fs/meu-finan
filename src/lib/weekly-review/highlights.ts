/**
 * Up to three sentences on how a week went, one per subject, deterministic.
 * Only percentages and counts (privacy mode), never a judgement.
 */
import { formatMoodAverage } from "@/lib/mood/levels";
import { formatSleepDelta } from "@/lib/sleep/rules";
import {
  WEEK_CHANGE_MIN,
  WEEK_LATE_NIGHTS_CHANGE,
  WEEK_LATE_NIGHTS_MIN,
  WEEK_MOOD_CHANGE_MIN,
  WEEK_MOOD_MIN_DAYS,
  WEEK_SLEEP_CHANGE_MIN,
  type WeekPhase,
} from "./week";

export const WEEK_HIGHLIGHTS_MAX = 3;

/** Stable ids: e2e tests and React keys use them. */
export type WeekHighlightId =
  | "goal_done"
  | "budget_over"
  | "budget_kept"
  | "budget_so_far"
  | "habits_all"
  | "mood_up"
  | "steps_done"
  | "habits_most"
  | "spending_down"
  | "mood_down"
  | "spending_up"
  | "sleep_more"
  | "sleep_less"
  | "late_nights_more"
  | "late_nights_less"
  | "journal_days";

export type WeekHighlight = {
  id: WeekHighlightId;
  tone: "good" | "neutral" | "attention";
  text: string;
};

export type WeekHighlightsInput = {
  phase: WeekPhase;
  /** The week's budget total; null without any budget. */
  budget: { budgetCents: number; spentCents: number } | null;
  spentCents: number;
  previousSpentCents: number;
  habits: { done: number; target: number };
  mood: { average: number | null; recorded: number };
  previousMood: { average: number | null; recorded: number };
  /** Average minutes slept per night and nights recorded. */
  sleep: { averageMinutes: number | null; recorded: number };
  previousSleep: { averageMinutes: number | null; recorded: number };
  /**
   * Nights with a small expense late at night (Quando você gasta); null
   * without enough small expenses for patterns.
   */
  lateNights: number | null;
  previousLateNights: number | null;
  goalsCompleted: readonly { name: string }[];
  stepsDone: number;
  journalDays: number;
};

type Group =
  | "money"
  | "habits"
  | "mood"
  | "sleep"
  | "impulse"
  | "goals"
  | "journal";

/** Fraction of the target that counts as "most" of the habits. */
const HABITS_MOST = 0.6;
const JOURNAL_MIN_DAYS = 3;

const nightsText = (count: number) =>
  count === 0 ? "nenhuma noite" : count === 1 ? "1 noite" : `${count} noites`;

const pct = (ratio: number) => Math.max(1, Math.round(Math.abs(ratio) * 100));

export function weekHighlights(input: WeekHighlightsInput): WeekHighlight[] {
  const past = input.phase === "past";
  const candidates: (WeekHighlight & { group: Group })[] = [];
  const add = (
    group: Group,
    id: WeekHighlightId,
    tone: WeekHighlight["tone"],
    text: string,
  ) => candidates.push({ group, id, tone, text });

  const { budget, habits, mood, previousMood, sleep, previousSleep } = input;
  const moodComparable =
    mood.average !== null &&
    previousMood.average !== null &&
    mood.recorded >= WEEK_MOOD_MIN_DAYS &&
    previousMood.recorded >= WEEK_MOOD_MIN_DAYS;
  // Rounded to the hundredth: 3.3 − 3 is 0.2999… in floating point.
  const moodDelta = moodComparable
    ? Math.round(
        ((mood.average as number) - (previousMood.average as number)) * 100,
      ) / 100
    : 0;
  const sleepComparable =
    sleep.averageMinutes !== null &&
    previousSleep.averageMinutes !== null &&
    sleep.recorded >= WEEK_MOOD_MIN_DAYS &&
    previousSleep.recorded >= WEEK_MOOD_MIN_DAYS;
  // Rounded to the minute before comparing.
  const sleepDelta = sleepComparable
    ? Math.round(
        (sleep.averageMinutes as number) -
          (previousSleep.averageMinutes as number),
      )
    : 0;
  const spendingChange =
    !budget && past && input.previousSpentCents > 0
      ? (input.spentCents - input.previousSpentCents) / input.previousSpentCents
      : 0;

  // In priority order.
  const [firstGoal] = input.goalsCompleted;
  if (firstGoal) {
    add(
      "goals",
      "goal_done",
      "good",
      input.goalsCompleted.length === 1
        ? `Você concluiu a meta “${firstGoal.name}”.`
        : `Você concluiu ${input.goalsCompleted.length} metas.`,
    );
  }
  if (budget && budget.spentCents > budget.budgetCents) {
    add(
      "money",
      "budget_over",
      "attention",
      `Os gastos ficaram ${pct(budget.spentCents / budget.budgetCents - 1)}% acima do orçamento da semana.`,
    );
  }
  if (budget && past && budget.spentCents <= budget.budgetCents) {
    add(
      "money",
      "budget_kept",
      "good",
      "Você ficou dentro do orçamento da semana.",
    );
  }
  if (budget && !past && budget.spentCents <= budget.budgetCents) {
    add(
      "money",
      "budget_so_far",
      "neutral",
      `Até agora, você usou ${Math.round((budget.spentCents / budget.budgetCents) * 100)}% do orçamento da semana.`,
    );
  }
  if (past && habits.target > 0 && habits.done >= habits.target) {
    add(
      "habits",
      "habits_all",
      "good",
      "Você cumpriu todos os hábitos da semana.",
    );
  }
  if (moodComparable && moodDelta >= WEEK_MOOD_CHANGE_MIN) {
    add(
      "mood",
      "mood_up",
      "good",
      `Seu humor médio subiu de ${formatMoodAverage(previousMood.average as number)} para ${formatMoodAverage(mood.average as number)}.`,
    );
  }
  if (input.stepsDone > 0) {
    add(
      "goals",
      "steps_done",
      "good",
      input.stepsDone === 1
        ? "Você concluiu 1 etapa das suas metas."
        : `Você concluiu ${input.stepsDone} etapas das suas metas.`,
    );
  }
  if (habits.target > 0 && habits.done / habits.target >= HABITS_MOST) {
    add(
      "habits",
      "habits_most",
      "good",
      past
        ? `Você cumpriu ${habits.done} de ${habits.target} hábitos planejados.`
        : `Até agora, ${habits.done} de ${habits.target} hábitos planejados.`,
    );
  }
  if (spendingChange <= -WEEK_CHANGE_MIN) {
    add(
      "money",
      "spending_down",
      "good",
      `Você gastou ${pct(spendingChange)}% menos que na semana anterior.`,
    );
  }
  if (moodComparable && moodDelta <= -WEEK_MOOD_CHANGE_MIN) {
    add(
      "mood",
      "mood_down",
      "neutral",
      `Seu humor médio ficou em ${formatMoodAverage(mood.average as number)}; na semana anterior, ${formatMoodAverage(previousMood.average as number)}.`,
    );
  }
  if (spendingChange >= WEEK_CHANGE_MIN) {
    add(
      "money",
      "spending_up",
      "neutral",
      `Você gastou ${pct(spendingChange)}% mais que na semana anterior.`,
    );
  }
  const { lateNights, previousLateNights } = input;
  if (lateNights !== null && previousLateNights !== null) {
    if (
      lateNights >= WEEK_LATE_NIGHTS_MIN &&
      lateNights - previousLateNights >= WEEK_LATE_NIGHTS_CHANGE
    ) {
      add(
        "impulse",
        "late_nights_more",
        "neutral",
        `Gastos pequenos tarde da noite em ${nightsText(lateNights)}, contra ${previousLateNights} na semana anterior.`,
      );
    }
    if (
      previousLateNights >= WEEK_LATE_NIGHTS_MIN &&
      previousLateNights - lateNights >= WEEK_LATE_NIGHTS_CHANGE
    ) {
      add(
        "impulse",
        "late_nights_less",
        "neutral",
        `Gastos pequenos tarde da noite em ${nightsText(lateNights)}, contra ${previousLateNights} na semana anterior.`,
      );
    }
  }
  if (sleepComparable && sleepDelta >= WEEK_SLEEP_CHANGE_MIN) {
    add(
      "sleep",
      "sleep_more",
      "neutral",
      `Você dormiu em média ${formatSleepDelta(sleepDelta)} a mais por noite que na semana anterior.`,
    );
  }
  if (sleepComparable && sleepDelta <= -WEEK_SLEEP_CHANGE_MIN) {
    add(
      "sleep",
      "sleep_less",
      "neutral",
      `Você dormiu em média ${formatSleepDelta(sleepDelta)} a menos por noite que na semana anterior.`,
    );
  }
  if (input.journalDays >= JOURNAL_MIN_DAYS) {
    add(
      "journal",
      "journal_days",
      "neutral",
      `Você escreveu no diário em ${input.journalDays} dias.`,
    );
  }

  const used = new Set<Group>();
  const picked: WeekHighlight[] = [];
  for (const { group, ...highlight } of candidates) {
    if (used.has(group)) continue;
    used.add(group);
    picked.push(highlight);
    if (picked.length === WEEK_HIGHLIGHTS_MAX) break;
  }
  return picked;
}
