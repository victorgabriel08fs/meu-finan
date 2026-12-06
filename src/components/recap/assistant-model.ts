import { dayMonthLabel } from "@/components/reports/day-labels";
import { monthNameLabel, shortDateLabel } from "@/lib/format/date";
import { impulseLimitNote, impulsePatternParts } from "@/lib/impulse/copy";
import {
  formatMoodAverage,
  MOOD_LABELS,
  MOOD_LEVELS,
  type MoodLevel,
} from "@/lib/mood/levels";
import {
  type PatternPart,
  type PatternWindow,
  patternParts,
  patternWindowUntil,
} from "@/lib/mood/patterns-copy";
import { sleepPatternParts } from "@/lib/sleep/patterns-copy";
import {
  ENERGY_LABELS,
  formatSleepAverage,
  formatSleepDelta,
  nearestSleepLevel,
  SLEEP_QUALITY_LABELS,
  sleepDurationSpoken,
} from "@/lib/sleep/rules";
import { moodDaysLabel, sleepNightsLabel } from "@/lib/weekly-review/labels";
import type { MonthAssistantRecap } from "@/server/domain/month-recap-assistant";
import type { RecapSlide } from "./model";

/**
 * The Assistente's parts of the Retrospectiva (humor, sono e energia, gastos
 * pequenos, hábitos e metas): which ones have something to say and every word
 * on them. Pure. Cautious copy: never a verdict on a month, never causal.
 * `import type` only from the server and the model.
 */

/** Days of mood and nights of sleep a month needs (and the month before, to be compared). */
export const RECAP_MOOD_MIN_DAYS = 5;
export const RECAP_SLEEP_MIN_NIGHTS = 5;
/** Minutes under which two months of sleep are "quase igual". */
export const RECAP_SLEEP_SAME_MINUTES = 15;
/** Small expenses the month itself needs (the window only gives the limit and the pattern). */
export const RECAP_SMALL_MIN_COUNT = 10;
export const RECAP_HABITS_LISTED = 3;
export const RECAP_GOALS_LISTED = 3;
export const RECAP_PATTERN_NOTE =
  "Mostra o que anda junto, não o que causa o quê.";

type SlideOf<Id extends RecapSlide["id"]> = Extract<RecapSlide, { id: Id }>;

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

function daysLabel(n: number): string {
  return n === 0 ? "Nenhum dia" : plural(n, "dia", "dias");
}

/** Kinds whose sentence already cites the window by itself. */
const CITES_WINDOW = new Set(["spending_mood", "late_night", "streaks"]);

/** The sentence of a pattern always says the window it looks at. */
function windowed(
  parts: PatternPart[],
  kind: string,
  window: PatternWindow,
): PatternPart[] {
  return CITES_WINDOW.has(kind) ? parts : [`${window.lead}: `, ...parts];
}

function moodSlide(
  assistant: MonthAssistantRecap,
  eyebrow: string,
  window: PatternWindow,
): SlideOf<"mood"> | null {
  const { month, previous, pattern } = assistant.mood;
  if (month.recorded < RECAP_MOOD_MIN_DAYS || month.average === null) {
    return null;
  }
  const largest = Math.max(...MOOD_LEVELS.map((l) => month.distribution[l]), 1);
  const previousMonth = monthNameLabel(assistant.previousMonth);
  return {
    id: "mood",
    eyebrow,
    title: "Seu humor",
    average: month.average,
    level: Math.min(5, Math.max(1, Math.round(month.average))) as MoodLevel,
    averageLabel: formatMoodAverage(month.average),
    recordedLabel: `${moodDaysLabel(month.recorded, month.elapsed)} com humor registrado`,
    previous:
      previous.recorded >= RECAP_MOOD_MIN_DAYS && previous.average !== null
        ? `Em ${previousMonth}, o humor médio foi ${formatMoodAverage(previous.average)}.`
        : null,
    bars: MOOD_LEVELS.map((level) => ({
      level,
      label: MOOD_LABELS[level],
      days: month.distribution[level],
      daysLabel: daysLabel(month.distribution[level]),
      share: month.distribution[level] / largest,
    })),
    pattern: pattern
      ? windowed(
          patternParts(pattern, pattern.categoryName, window),
          pattern.kind,
          window,
        )
      : null,
    note: pattern ? RECAP_PATTERN_NOTE : null,
    href: "/assistente/humor",
  };
}

function sleepSlide(
  assistant: MonthAssistantRecap,
  eyebrow: string,
  window: PatternWindow,
): SlideOf<"sleep"> | null {
  const { month, previous, pattern } = assistant.sleep;
  if (
    month.recorded < RECAP_SLEEP_MIN_NIGHTS ||
    month.averageMinutes === null ||
    month.averageQuality === null ||
    month.averageEnergy === null
  ) {
    return null;
  }
  const minutes = Math.round(month.averageMinutes / 5) * 5;
  const previousMonth = monthNameLabel(assistant.previousMonth);
  let compared: string | null = null;
  if (
    previous.recorded >= RECAP_SLEEP_MIN_NIGHTS &&
    previous.averageMinutes !== null
  ) {
    const delta = Math.round(month.averageMinutes - previous.averageMinutes);
    compared =
      Math.abs(delta) < RECAP_SLEEP_SAME_MINUTES
        ? `Quase igual a ${previousMonth}.`
        : delta > 0
          ? `${formatSleepDelta(delta)} a mais que em ${previousMonth}.`
          : `${formatSleepDelta(delta)} a menos que em ${previousMonth}.`;
  }
  return {
    id: "sleep",
    eyebrow,
    title: "Sono e energia",
    minutes: month.averageMinutes,
    minutesLabel: formatSleepAverage(month.averageMinutes),
    spoken: sleepDurationSpoken(minutes),
    nightsLabel: sleepNightsLabel(month.recorded, month.elapsed),
    quality: {
      value: month.averageQuality / 5,
      label: SLEEP_QUALITY_LABELS[nearestSleepLevel(month.averageQuality)],
    },
    energy: {
      value: month.averageEnergy / 5,
      label: ENERGY_LABELS[nearestSleepLevel(month.averageEnergy)],
    },
    previous: compared,
    pattern: pattern
      ? windowed(sleepPatternParts(pattern), pattern.kind, window)
      : null,
    note: pattern ? RECAP_PATTERN_NOTE : null,
    href: "/assistente/sono",
  };
}

function smallSlide(
  assistant: MonthAssistantRecap,
  eyebrow: string,
  window: PatternWindow,
): SlideOf<"small"> | null {
  const { small } = assistant;
  if (!small.enough || small.month.count < RECAP_SMALL_MIN_COUNT) return null;
  const previousMonth = monthNameLabel(assistant.previousMonth);
  const lines: SlideOf<"small">["lines"] = [];
  if (small.month.lateNights > 0) {
    lines.push({
      icon: "moon",
      text: `Em ${plural(small.month.lateNights, "noite", "noites")}, depois das 22h.`,
    });
  }
  if (small.month.streakDays > 0) {
    lines.push({
      icon: "repeat",
      text: `Em ${plural(small.month.streakDays, "dia", "dias")}, 3 ou mais em menos de 2 horas.`,
    });
  }
  if (small.markedImpulse > 0) {
    lines.push({
      icon: "mark",
      text: `Você marcou ${small.markedImpulse} como impulso.`,
    });
  }
  const before = small.previous.count;
  return {
    id: "small",
    eyebrow,
    title: "Gastos pequenos",
    count: small.month.count,
    countLabel: small.month.count === 1 ? "gasto pequeno" : "gastos pequenos",
    totalCents: small.month.totalCents,
    limit: impulseLimitNote(small.limitCents),
    lines,
    previous:
      before === 0
        ? `Em ${previousMonth}, nenhum.`
        : before === 1
          ? `Em ${previousMonth}, foi 1.`
          : `Em ${previousMonth}, foram ${before}.`,
    pattern: small.pattern
      ? windowed(
          impulsePatternParts(small.pattern, window),
          small.pattern.kind,
          window,
        )
      : null,
    note: small.pattern ? RECAP_PATTERN_NOTE : null,
    href: "/assistente/gatilhos",
  };
}

function routineSlide(
  assistant: MonthAssistantRecap,
  eyebrow: string,
): SlideOf<"routine"> | null {
  const { habits, goals } = assistant;
  if (
    habits.target === 0 &&
    goals.completed.length === 0 &&
    goals.stepsDone === 0
  ) {
    return null;
  }
  const hasHabits = habits.target > 0;
  const listed = [...habits.items]
    .map((item, order) => ({ item, order }))
    .sort(
      (a, b) =>
        b.item.done / b.item.target - a.item.done / a.item.target ||
        a.order - b.order,
    )
    .slice(0, RECAP_HABITS_LISTED)
    .map(({ item }) => ({
      name: item.name,
      icon: item.icon,
      color: item.color,
      label: `${item.done} de ${item.target}`,
    }));
  const hasGoals = goals.completed.length > 0 || goals.stepsDone > 0;
  const extra = goals.completed.length - RECAP_GOALS_LISTED;
  return {
    id: "routine",
    eyebrow,
    title: "Hábitos e metas pessoais",
    habits: hasHabits
      ? {
          done: habits.done,
          target: habits.target,
          ratio: habits.done / habits.target,
          sentence:
            habits.done >= habits.target
              ? "Você cumpriu todos os hábitos planejados."
              : `Você cumpriu ${habits.done} de ${habits.target} hábitos planejados.`,
          items: listed,
        }
      : null,
    goals: hasGoals
      ? {
          completed: goals.completed
            .slice(0, RECAP_GOALS_LISTED)
            .map((goal) => ({
              name: goal.name,
              area: goal.area,
              dateLabel: `Concluída em ${shortDateLabel(goal.completedOn)}`,
            })),
          more: extra > 0 ? `E mais ${extra}.` : null,
          steps:
            goals.stepsDone > 0
              ? `Você concluiu ${plural(goals.stepsDone, "etapa", "etapas")} das suas metas.`
              : null,
        }
      : null,
    href: hasHabits ? "/assistente/habitos" : "/assistente/metas",
  };
}

/** The parts of the Assistente that have something to say, in order. */
export function buildAssistantSlides(
  assistant: MonthAssistantRecap,
): RecapSlide[] {
  const eyebrow = `Você em ${monthNameLabel(assistant.month)}`;
  const window = patternWindowUntil(dayMonthLabel(assistant.end));
  return [
    moodSlide(assistant, eyebrow, window),
    sleepSlide(assistant, eyebrow, window),
    smallSlide(assistant, eyebrow, window),
    routineSlide(assistant, eyebrow),
  ].filter((slide): slide is NonNullable<typeof slide> => slide !== null);
}
