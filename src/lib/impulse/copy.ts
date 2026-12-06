/**
 * The sentences of "Quando você gasta" (src/lib/finance/impulse-patterns.ts)
 * in pt-BR: cautious ("parece", "costuma"), never causal and never a label.
 * The word "impulso" shows only in the person's own marks. Amounts come out
 * as parts, so the UI renders them with <Money> and the discreet mode hides
 * them. Pure.
 */
import type { ImpulsePattern } from "@/lib/finance/impulse-patterns";
import {
  LAST_90_DAYS,
  type PatternPart,
  type PatternWindow,
  partText,
} from "@/lib/mood/patterns-copy";

export const IMPULSE_TITLE = "Quando você gasta";
export const IMPULSE_INTRO =
  "Quando os gastos pequenos costumam aparecer: horário, humor, energia e dia da semana. Só para você notar, sem certo nem errado.";
export const IMPULSE_EMPTY_TITLE = "Ainda sem padrões claros";
export const IMPULSE_EMPTY_TEXT =
  "Com mais gastos lançados no dia em que acontecem, os padrões aparecem aqui. Só mostramos o que se repete.";
export const IMPULSE_HOUR_NOTE =
  "O horário é o do lançamento no app, quando ele é feito no mesmo dia do gasto. Recorrentes, parcelados e transferências ficam de fora.";
export const IMPULSE_SUMMARY_EMPTY =
  "Quando gastos pequenos se repetem num horário, humor ou dia da semana, eles aparecem aqui.";
export const IMPULSE_RECENT_TITLE = "Últimos 30 dias";
export const IMPULSE_RECENT_TEXT =
  "Gastos pequenos tarde da noite ou em sequência. Se quiser, marque os que foram por impulso; os marcados como “Não foi” saem dos padrões.";
export const IMPULSE_RECENT_EMPTY =
  "Nenhum gasto pequeno tarde da noite ou em sequência nos últimos 30 dias.";
/** Days of the list of recent expenses that fit. */
export const IMPULSE_RECENT_DAYS = 30;
/** Most rows in that list. */
export const IMPULSE_RECENT_MAX = 40;
export const IMPULSE_MARK_LABEL = "Foi impulso?";
export const IMPULSE_MARK_YES = "Foi impulso";
export const IMPULSE_MARK_NO = "Não foi";
export const IMPULSE_NOT_FOUND = "Esse gasto não existe mais.";

export const IMPULSE_REASON_LABELS = {
  late: "Tarde da noite",
  streak: "Em sequência",
} as const;
export type ImpulseReason = keyof typeof IMPULSE_REASON_LABELS;

export const WEEKDAY_PLURAL = [
  "Aos domingos",
  "Às segundas",
  "Às terças",
  "Às quartas",
  "Às quintas",
  "Às sextas",
  "Aos sábados",
] as const;

/** "Gasto pequeno aqui é de até R$ 42, calculado pelos seus próprios gastos." */
export function impulseLimitNote(limitCents: number): PatternPart[] {
  return [
    "Gasto pequeno aqui é de até ",
    { money: limitCents },
    ", calculado pelos seus próprios gastos.",
  ];
}

/** "Você marcou 1 gasto como impulso nos últimos 90 dias." */
export function impulseMarkedSummary(count: number): string {
  return count === 1
    ? "Você marcou 1 gasto como impulso nos últimos 90 dias."
    : `Você marcou ${count} gastos como impulso nos últimos 90 dias.`;
}

/** "… : 3,2 por dia, contra 1,4 nos dias de humor bom." · "…; …, quase nenhum." */
function countComparison(
  more: number,
  less: number,
  other: string,
): PatternPart[] {
  // Below 0,05 the average would show as "0".
  if (Math.round(less * 10) === 0) {
    return [{ count: more }, ` por dia; ${other}, quase nenhum.`];
  }
  return [{ count: more }, " por dia, contra ", { count: less }, ` ${other}.`];
}

function levelParts(
  pattern: Extract<ImpulsePattern, { kind: "mood_small" | "energy_small" }>,
  low: string,
  high: string,
): PatternPart[] {
  const onLow = pattern.direction === "more_on_low";
  const [more, less] = onLow
    ? [pattern.lowAverage, pattern.highAverage]
    : [pattern.highAverage, pattern.lowAverage];
  const [where, other] = onLow ? [low, high] : [high, low];
  return [
    `Nos ${where}, você parece fazer mais gastos pequenos: `,
    ...countComparison(more, less, `nos ${other}`),
  ];
}

export type ImpulsePatternView = ImpulsePattern & { categoryName?: string };

/** The sentence of a pattern, as text and values to format. */
export function impulsePatternParts(
  pattern: ImpulsePatternView,
  window: PatternWindow = LAST_90_DAYS,
): PatternPart[] {
  switch (pattern.kind) {
    case "late_night":
      return [
        "Você costuma fazer gastos pequenos tarde da noite: em ",
        { count: pattern.nights },
        ` noites ${window.within}, depois das 22h. Somaram `,
        { money: pattern.totalCents },
        ".",
      ];
    case "streaks":
      return [
        "Às vezes os gastos pequenos vêm em sequência: em ",
        { count: pattern.days },
        ` dias ${window.withinShort}, foram 3 ou mais em menos de 2 horas.`,
      ];
    case "category_timing":
      return [
        "Em ",
        { strong: pattern.categoryName ?? "uma categoria" },
        ", os gastos pequenos costumam ser tarde da noite ou em sequência: ",
        { count: pattern.matching },
        " de ",
        { count: pattern.small },
        ".",
      ];
    case "mood_small":
      return levelParts(pattern, "dias de humor baixo", "dias de humor bom");
    case "energy_small":
      return levelParts(
        pattern,
        "dias de energia baixa",
        "dias de energia alta",
      );
    case "weekday_small":
      return [
        { strong: WEEKDAY_PLURAL[pattern.weekday] ?? "" },
        ", você costuma fazer mais gastos pequenos: ",
        ...countComparison(
          pattern.average,
          pattern.restAverage,
          "nos outros dias",
        ),
      ];
  }
}

/** The sentence as plain text, money formatted by `formatMoney` (tests, labels). */
export function impulsePatternText(
  pattern: ImpulsePatternView,
  formatMoney: (cents: number) => string,
  window: PatternWindow = LAST_90_DAYS,
): string {
  return impulsePatternParts(pattern, window)
    .map((part) => partText(part, formatMoney))
    .join("");
}
