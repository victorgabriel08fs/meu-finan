import { ChevronRight, Moon } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
import { Money } from "@/components/money/money";
import { MOOD_LABELS } from "@/lib/mood/levels";
import {
  ENERGY_LABELS,
  formatSleepDuration,
  SLEEP_QUALITY_PHRASES,
} from "@/lib/sleep/rules";
import type { JournalDayContext as DayContext } from "@/server/domain/journal";
import { HabitIcon } from "./habit-icon";
import { MOOD_ICONS } from "./mood-levels-ui";

const HABITS_SHOWN = 6;

/**
 * "Neste dia" beside the editor, read only: the mood, the sleep, the habits
 * done and the paid spending of the day. Compact above the editor on a phone (so the
 * context comes before writing), a column beside it on a wide screen.
 */
export function JournalDayContext({ context }: { context: DayContext }) {
  const titleId = useId();
  const { mood, sleep, habits, spentCents } = context;
  const MoodIcon = mood ? MOOD_ICONS[mood.level] : null;
  const shown = habits.slice(0, HABITS_SHOWN);
  const more = habits.length - shown.length;
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card lg:sticky lg:top-20"
    >
      <h2 id={titleId} className="text-caption font-semibold text-fg-3">
        Neste dia
      </h2>
      <div className="flex flex-col gap-3 text-callout">
        <div className="flex min-w-0 items-start gap-2">
          {mood && MoodIcon ? (
            <>
              <MoodIcon
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-fg-2"
              />
              <div className="flex min-w-0 flex-col">
                <span className="text-fg">{MOOD_LABELS[mood.level]}</span>
                {mood.note ? (
                  <span className="line-clamp-2 text-caption text-fg-2">
                    “{mood.note}”
                  </span>
                ) : null}
              </div>
            </>
          ) : (
            <span className="text-fg-3">Sem humor registrado</span>
          )}
        </div>
        <div className="flex min-w-0 items-start gap-2">
          {sleep ? (
            <>
              <Moon
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-fg-2"
              />
              <div className="flex min-w-0 flex-col">
                <span className="text-fg">
                  {formatSleepDuration(sleep.minutes)} de sono ·{" "}
                  {SLEEP_QUALITY_PHRASES[sleep.quality].toLowerCase()}
                </span>
                <span className="text-caption text-fg-2">
                  Energia {ENERGY_LABELS[sleep.energy].toLowerCase()}
                </span>
              </div>
            </>
          ) : (
            <span className="text-fg-3">Sem sono registrado</span>
          )}
        </div>
        {shown.length > 0 ? (
          <ul aria-label="Hábitos feitos" className="flex flex-wrap gap-2">
            {shown.map((habit) => (
              <li
                key={habit.id}
                className="flex min-w-0 items-center gap-1.5 rounded-chip bg-surface-2 py-1 pr-2.5 pl-1"
              >
                <HabitIcon icon={habit.icon} color={habit.color} size="sm" />
                <span className="min-w-0 break-words text-fg">
                  {habit.name}
                </span>
              </li>
            ))}
            {more > 0 ? (
              <li className="flex items-center rounded-chip bg-surface-2 px-2.5 py-1 text-fg-2">
                +{more}
              </li>
            ) : null}
          </ul>
        ) : (
          <span className="text-fg-3">Nenhum hábito marcado</span>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {spentCents > 0 ? (
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              <span className="text-fg-2">Gastos pagos</span>
              <Money
                cents={spentCents}
                variant="callout"
                tone="neutral"
                sign="never"
              />
            </span>
          ) : (
            <span className="text-fg-3">Nenhum gasto pago</span>
          )}
          <Link
            href={context.statementHref}
            className="-mr-2 inline-flex min-h-11 items-center gap-0.5 rounded-full px-2 font-semibold text-primary"
          >
            Ver no Extrato
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
