/**
 * Labels of the weekly review in pt-BR (doc 02 §10). Pure. Highlights say
 * only percentages and counts, never an amount (privacy mode hides those).
 */
import { dayOfWeek, parse } from "@/lib/finance/dates";
import { periodLabel, shortDateLabel } from "@/lib/format/date";
import { WEEKDAY_NAMES } from "@/lib/habits/labels";
import {
  formatMoodAverage,
  MOOD_LABELS,
  type MoodLevel,
} from "@/lib/mood/levels";
import { formatSleepDelta } from "@/lib/sleep/rules";
import {
  currentWeekStart,
  elapsedDays,
  shiftWeek,
  type WeekRange,
  weekRange,
} from "./week";

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** "Esta semana", "Semana passada", "Semana de 16/nov" ("29/dez/25" in another year). */
export function weekTitle(start: string, todayIso: string): string {
  const current = currentWeekStart(todayIso);
  if (start === current) return "Esta semana";
  if (start === shiftWeek(current, -1)) return "Semana passada";
  const otherYear = parse(start).year !== parse(todayIso).year;
  return `Semana de ${shortDateLabel(start, otherYear)}`;
}

/** "30/nov – 6/dez". */
export function weekRangeLabel(start: string): string {
  return periodLabel(start, weekRange(start).end);
}

/** "Faltam 3 dias", "Falta 1 dia", "Último dia" in the current week; "" otherwise. */
export function weekLeftLabel(range: WeekRange, todayIso: string): string {
  if (todayIso < range.start || todayIso > range.end) return "";
  const left = 7 - elapsedDays(range, todayIso);
  if (left === 0) return "Último dia";
  return left === 1 ? "Falta 1 dia" : `Faltam ${left} dias`;
}

/** "Nenhum dia registrado", "1 de 7 dias", "5 de 7 dias". */
export function moodDaysLabel(recorded: number, elapsed: number): string {
  if (recorded === 0) return "Nenhum dia registrado";
  return `${recorded} de ${plural(elapsed, "dia", "dias")}`;
}

/** "Nenhuma noite registrada", "1 de 7 noites registradas". */
export function sleepNightsLabel(recorded: number, elapsed: number): string {
  if (recorded === 0) return "Nenhuma noite registrada";
  return `${recorded} de ${plural(elapsed, "noite registrada", "noites registradas")}`;
}

/** Change of the average sleep per night from the week before, in minutes. */
export function sleepChangeLabel(deltaMinutes: number): string {
  if (Math.abs(deltaMinutes) < 15) return "Igual à semana anterior";
  return deltaMinutes < 0
    ? `${formatSleepDelta(deltaMinutes)} a menos que na semana anterior`
    : `${formatSleepDelta(deltaMinutes)} a mais que na semana anterior`;
}

/** "Nenhum dia", "1 dia", "4 dias". */
export function daysWrittenLabel(n: number): string {
  return n === 0 ? "Nenhum dia" : plural(n, "dia", "dias");
}

/** "1 etapa concluída", "3 etapas concluídas". */
export function stepsDoneLabel(n: number): string {
  return plural(n, "etapa concluída", "etapas concluídas");
}

/** "72% do orçamento da semana" (over 999%: "Mais de 999% …"). */
export function budgetUseLabel(
  spentCents: number,
  budgetCents: number,
): string {
  const pct =
    budgetCents > 0 ? Math.round((spentCents / budgetCents) * 100) : 0;
  return pct > 999
    ? "Mais de 999% do orçamento da semana"
    : `${pct}% do orçamento da semana`;
}

/** Change from the week before as a ratio (−0.12 = 12% less). */
export function changeLabel(ratio: number): string {
  const pct = Math.round(Math.abs(ratio) * 100);
  if (pct < 1) return "Igual à semana anterior";
  return ratio < 0
    ? `${pct}% a menos que na semana anterior`
    : `${pct}% a mais que na semana anterior`;
}

/** "Semana anterior: 3,4". */
export function moodChangeLabel(previous: number): string {
  return `Semana anterior: ${formatMoodAverage(previous)}`;
}

/** "Segunda, 30/nov". */
export function weekdayLabel(day: string): string {
  return `${capitalize(WEEKDAY_NAMES[dayOfWeek(parse(day))])}, ${shortDateLabel(day)}`;
}

/**
 * What a column of "Dia a dia" says to a screen reader: "Segunda, 30/nov:
 * humor Bem; 2 de 3 hábitos; escreveu no diário". The spending goes apart, in
 * a Money that privacy mode masks.
 */
export function dayStripLabel(input: {
  day: string;
  mood: MoodLevel | null;
  habitsDone: number;
  habitsScheduled: number;
  wrote: boolean;
  future: boolean;
}): string {
  const head = weekdayLabel(input.day);
  if (input.future) return `${head}: ainda não chegou`;
  const parts = [
    input.mood ? `humor ${MOOD_LABELS[input.mood]}` : "sem humor registrado",
  ];
  if (input.habitsScheduled > 0) {
    parts.push(
      `${input.habitsDone} de ${plural(input.habitsScheduled, "hábito", "hábitos")}`,
    );
  }
  if (input.wrote) parts.push("escreveu no diário");
  return `${head}: ${parts.join("; ")}`;
}

/** The question of the focus form, for the current week or the next one. */
export function focusQuestion(targetWeek: string, todayIso: string): string {
  return targetWeek === currentWeekStart(todayIso)
    ? "Qual é o seu foco nesta semana?"
    : "Qual é o seu foco para a próxima semana?";
}
