/**
 * The sentences of the sleep patterns (src/lib/finance/sleep-patterns.ts) in
 * pt-BR, always cautious ("parece", "costuma") and never causal. Amounts come
 * out as parts, so the UI renders them with <Money> and the discreet mode
 * hides them. Pure.
 */
import type { SleepPattern } from "@/lib/finance/sleep-patterns";
import { formatMoodAverage } from "@/lib/mood/levels";
import {
  PATTERN_PERCENT_MAX,
  type PatternPart,
  wholePercent,
} from "@/lib/mood/patterns-copy";

export const SLEEP_PATTERNS_EMPTY_TITLE = "Ainda sem padrões claros";
export const SLEEP_PATTERNS_EMPTY_TEXT =
  "Com mais noites registradas, os padrões aparecem aqui. Só mostramos o que se repete.";

const SHORT = "depois de noites com menos de 6h";
const ENOUGH = "depois de noites de 7h ou mais";
const LOW_ENERGY = "nos dias de energia baixa";
const HIGH_ENERGY = "nos dias de energia alta";

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Depois de …, você parece gastar 35% mais: R$ 142 por dia, contra R$ 105 depois de …." */
function spendingParts(
  pattern: Extract<
    SleepPattern,
    { kind: "short_sleep_spending" | "energy_spending" }
  >,
  lowGroup: string,
  highGroup: string,
): PatternPart[] {
  const onLow = pattern.direction === "more_on_low";
  const [more, less] = onLow
    ? [pattern.lowAverageCents, pattern.highAverageCents]
    : [pattern.highAverageCents, pattern.lowAverageCents];
  const [where, other] = onLow ? [lowGroup, highGroup] : [highGroup, lowGroup];
  const how =
    pattern.ratio === null || pattern.ratio > PATTERN_PERCENT_MAX
      ? `${capitalized(where)}, você parece gastar mais: `
      : `${capitalized(where)}, você parece gastar ${wholePercent(pattern.ratio)} mais: `;
  if (less === 0) {
    return [how, { money: more }, ` por dia; ${other}, quase nada.`];
  }
  return [
    how,
    { money: more },
    " por dia, contra ",
    { money: less },
    ` ${other}.`,
  ];
}

/** The sentence of a pattern, as text and values to format. */
export function sleepPatternParts(pattern: SleepPattern): PatternPart[] {
  switch (pattern.kind) {
    case "short_sleep_mood":
      return [
        `Depois de noites com menos de 6h de sono, seu humor costuma ficar mais ${pattern.direction === "higher" ? "alto" : "baixo"}: `,
        { mood: pattern.withAverage },
        ", contra ",
        { mood: pattern.withoutAverage },
        ` ${ENOUGH}.`,
      ];
    case "short_sleep_spending":
      return spendingParts(pattern, SHORT, ENOUGH);
    case "sleep_quality_mood":
      return [
        `Depois de noites mal dormidas, seu humor costuma ficar mais ${pattern.direction === "higher" ? "alto" : "baixo"}: `,
        { mood: pattern.withAverage },
        ", contra ",
        { mood: pattern.withoutAverage },
        " depois de noites bem dormidas.",
      ];
    case "energy_spending":
      return spendingParts(pattern, LOW_ENERGY, HIGH_ENERGY);
  }
}

/** The sentence as plain text, money formatted by `formatMoney` (tests, labels). */
export function sleepPatternText(
  pattern: SleepPattern,
  formatMoney: (cents: number) => string,
): string {
  return sleepPatternParts(pattern)
    .map((part) =>
      typeof part === "string"
        ? part
        : "money" in part
          ? formatMoney(part.money)
          : formatMoodAverage(part.mood),
    )
    .join("");
}
