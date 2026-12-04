import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { addDays, iso, parse } from "@/lib/finance/dates";
import { journalDateLabel } from "@/lib/journal/labels";
import { journalDayHref } from "./journal-prompts-ui";

const buttonClass =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-fg-2 transition-[background-color,scale] duration-100 ease-standard hover:bg-surface-2 active:scale-94 active:bg-surface-3 [&_svg]:size-6";

/** "Dia anterior" and "Próximo dia" of the editor; no day after today. */
export function JournalDayNav({ day, today }: { day: string; today: string }) {
  const previous = iso(addDays(parse(day), -1));
  const next = iso(addDays(parse(day), 1));
  const isToday = day >= today;
  return (
    <nav aria-label="Dias do diário" className="-ml-2.5 flex items-center">
      <Link
        href={journalDayHref(previous)}
        aria-label={`Dia anterior: ${journalDateLabel(previous, today)}`}
        className={buttonClass}
      >
        <ChevronLeft aria-hidden="true" />
      </Link>
      {isToday ? (
        <button
          type="button"
          disabled
          aria-label="Próximo dia"
          className={`${buttonClass} disabled:opacity-40`}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      ) : (
        <Link
          href={journalDayHref(next)}
          aria-label={`Próximo dia: ${journalDateLabel(next, today)}`}
          className={buttonClass}
        >
          <ChevronRight aria-hidden="true" />
        </Link>
      )}
    </nav>
  );
}
