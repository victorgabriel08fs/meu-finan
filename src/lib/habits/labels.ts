/**
 * Labels of the habits in pt-BR (doc 02 §10). Pure.
 */
import type { HabitFrequency, Weekday } from "./rules";
import type { Streak } from "./stats";

/** Letters of the days, 0 = Sunday ("D S T Q Q S S"). */
export const WEEKDAY_SHORT = ["D", "S", "T", "Q", "Q", "S", "S"] as const;

export const WEEKDAY_NAMES = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
] as const;

const WEEKDAY_ABBR = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Monday first, Sunday last: the week of the habits. */
export const WEEK_ORDER: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0];

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function joinList(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
}

/** "Todo dia", "Dias úteis", "Fins de semana", "Seg, qua e sex", "3 vezes por semana". */
export function frequencyLabel(frequency: HabitFrequency): string {
  if (frequency.kind === "daily") return "Todo dia";
  if (frequency.kind === "weekly") {
    return frequency.times === 1
      ? "1 vez por semana"
      : `${frequency.times} vezes por semana`;
  }
  const days = new Set<number>(frequency.days);
  if (days.size === 7) return "Todo dia";
  const key = WEEK_ORDER.filter((day) => days.has(day)).join("");
  if (key === "12345") return "Dias úteis";
  if (key === "60") return "Fins de semana";
  return capitalize(
    joinList(
      WEEK_ORDER.filter((day) => days.has(day)).map((d) => WEEKDAY_ABBR[d]),
    ),
  );
}

/** "1 dia", "5 dias seguidos", "1 semana", "3 semanas seguidas"; 0 → "Sem sequência". */
export function streakLabel({ count, unit }: Streak): string {
  if (count === 0) return "Sem sequência";
  if (unit === "week") {
    return count === 1 ? "1 semana" : `${count} semanas seguidas`;
  }
  return count === 1 ? "1 dia" : `${count} dias seguidos`;
}

/** "2 de 3 nesta semana". */
export function weekLabel(done: number, target: number): string {
  return `${Math.min(done, target)} de ${target} nesta semana`;
}

/** "1 dia", "3 dias". */
export function daysLabel(count: number): string {
  return count === 1 ? "1 dia" : `${count} dias`;
}
