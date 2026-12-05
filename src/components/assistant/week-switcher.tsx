import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { weekRangeLabel } from "@/lib/weekly-review/labels";
import {
  currentWeekStart,
  oldestWeekStart,
  shiftWeek,
} from "@/lib/weekly-review/week";
import { weekHref } from "./week-ui";

const arrowClass =
  "inline-flex size-(--target) shrink-0 items-center justify-center rounded-full text-fg-2 transition-[background-color,scale] duration-100 hover:bg-surface-2 active:scale-94 active:bg-surface-3 disabled:opacity-40 [&_svg]:size-6";

/**
 * `‹ 30/nov – 6/dez ›` (doc 02 §4.3) with 44px arrow links, plus "Ir para
 * esta semana" away from the current week. Plain links, so the browser's
 * back button undoes a switch. No week after the current one, none before
 * the oldest.
 */
export function WeekSwitcher({
  start,
  today,
}: {
  start: string;
  today: string;
}) {
  const current = currentWeekStart(today);
  const previous = shiftWeek(start, -1);
  const next = shiftWeek(start, 1);
  const isOldest = start <= oldestWeekStart(today);
  const isCurrent = start >= current;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
      <nav
        aria-label="Semanas"
        className="grid grid-cols-[auto_minmax(0,9.5rem)_auto] items-center gap-1"
      >
        {isOldest ? (
          <button
            type="button"
            disabled
            aria-label="Semana anterior"
            className={arrowClass}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
        ) : (
          <Link
            href={weekHref(previous, today)}
            aria-label={`Semana anterior: ${weekRangeLabel(previous)}`}
            className={arrowClass}
          >
            <ChevronLeft aria-hidden="true" />
          </Link>
        )}
        <p
          aria-live="polite"
          className="text-center text-headline text-balance break-words text-fg"
        >
          {weekRangeLabel(start)}
        </p>
        {isCurrent ? (
          <button
            type="button"
            disabled
            aria-label="Próxima semana"
            className={arrowClass}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        ) : (
          <Link
            href={weekHref(next, today)}
            aria-label={`Próxima semana: ${weekRangeLabel(next)}`}
            className={arrowClass}
          >
            <ChevronRight aria-hidden="true" />
          </Link>
        )}
      </nav>
      {isCurrent ? null : (
        <Link
          href="/assistente/semana"
          className="relative inline-flex min-h-8 items-center rounded-full bg-primary-soft px-3 py-1 text-center text-caption text-balance font-semibold text-on-primary-soft transition-transform duration-100 after:absolute after:inset-x-0 after:-inset-y-1.5 active:scale-97"
        >
          Ir para esta semana
        </Link>
      )}
    </div>
  );
}
