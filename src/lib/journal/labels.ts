/**
 * Labels of the Diário in pt-BR (doc 02 §10). Pure; "today" is always an
 * argument.
 */
import { TZDate } from "@date-fns/tz";
import { dayOfWeek, daysBetween, parse } from "@/lib/finance/dates";
import { monthLabel } from "@/lib/format/date";
import { JOURNAL_SEARCH_LIMIT, type JournalPromptId } from "./rules";

const QUESTIONS_TODAY: Record<JournalPromptId, string> = {
  went_well: "O que deu certo hoje?",
  worried: "O que te preocupou?",
  grateful: "Pelo que você agradece hoje?",
};

const QUESTIONS_PAST: Record<JournalPromptId, string> = {
  went_well: "O que deu certo nesse dia?",
  worried: "O que te preocupou nesse dia?",
  grateful: "Pelo que você agradece nesse dia?",
};

const SHORT: Record<JournalPromptId, string> = {
  went_well: "Deu certo",
  worried: "Preocupou",
  grateful: "Agradeço",
};

/** The question of a prompt, about today or about a day gone by. */
export function promptQuestion(id: JournalPromptId, isToday: boolean): string {
  return (isToday ? QUESTIONS_TODAY : QUESTIONS_PAST)[id];
}

/** The short name of a prompt (an open field's chip, the list). */
export function promptShort(id: JournalPromptId): string {
  return SHORT[id];
}

const integer = new Intl.NumberFormat("pt-BR");

/** "Nenhuma palavra", "1 palavra", "1.204 palavras". */
export function wordsLabel(count: number): string {
  if (count === 0) return "Nenhuma palavra";
  if (count === 1) return "1 palavra";
  return `${integer.format(count)} palavras`;
}

/** "Salvo às 21:14" in the person's time zone. */
export function savedAtLabel(date: Date, timeZone: string): string {
  const zoned = new TZDate(date.getTime(), timeZone);
  const hh = String(zoned.getHours()).padStart(2, "0");
  const mm = String(zoned.getMinutes()).padStart(2, "0");
  return `Salvo às ${hh}:${mm}`;
}

const WEEKDAYS = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
] as const;

const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "segunda, 1 de dezembro" (with the year when it is not today's). */
export function journalDateLabel(day: string, today: string): string {
  const d = parse(day);
  const year = d.year === parse(today).year ? "" : ` de ${d.year}`;
  return `${WEEKDAYS[dayOfWeek(d)]}, ${d.day} de ${MONTHS[d.month - 1]}${year}`;
}

/** "Página de hoje apagada.", "Página de 3 de dezembro apagada." */
export function pageDeletedLabel(day: string, today: string): string {
  if (day === today) return "Página de hoje apagada.";
  const d = parse(day);
  const year = d.year === parse(today).year ? "" : ` de ${d.year}`;
  return `Página de ${d.day} de ${MONTHS[d.month - 1]}${year} apagada.`;
}

/** "Hoje", "Ontem", otherwise "Segunda, 1 de dezembro". */
export function journalDayTitle(day: string, today: string): string {
  const diff = daysBetween(parse(today), parse(day));
  if (diff === 0) return "Hoje";
  if (diff === -1) return "Ontem";
  return capitalize(journalDateLabel(day, today));
}

/** "Dezembro de 2026" for "2026-12". */
export function monthHeading(month: string): string {
  return capitalize(monthLabel(month));
}

/** "1 entrada", "12 entradas"; capped: "As 50 mais recentes". */
export function searchResultsLabel(count: number, capped: boolean): string {
  if (capped) return `As ${JOURNAL_SEARCH_LIMIT} mais recentes`;
  return count === 1 ? "1 entrada" : `${integer.format(count)} entradas`;
}

/** "4.210 de 5.000". */
export function counterLabel(length: number, max: number): string {
  return `${integer.format(length)} de ${integer.format(max)}`;
}
