import { focusQuestion } from "@/lib/weekly-review/labels";
import { currentWeekStart } from "@/lib/weekly-review/week";
import { FocusText } from "./week-focus-current";
import { WeekFocusForm } from "./week-focus-form";

/**
 * The end of the review: the focus of the week after the one on screen.
 * Editable while that week is the current or the next one (from last week's
 * review it is this week's, the same line as the block on top of it);
 * read-only otherwise, and left out when there was none.
 */
export function WeekFocusNext({
  nextStart,
  today,
  focus,
  editable,
  suggestions,
}: {
  nextStart: string;
  today: string;
  focus: string | null;
  editable: boolean;
  suggestions: readonly string[];
}) {
  if (!editable && focus === null) return null;
  const isCurrent = nextStart === currentWeekStart(today);
  return (
    <section
      id="foco-da-proxima-semana"
      aria-labelledby="foco-da-proxima-semana-titulo"
      className="flex scroll-mt-16 flex-col gap-3 rounded-card bg-surface p-4 shadow-card"
    >
      <h2 id="foco-da-proxima-semana-titulo" className="text-headline text-fg">
        {isCurrent ? "Esta semana" : "Próxima semana"}
      </h2>
      {editable ? (
        <WeekFocusForm
          weekStart={nextStart}
          question={focusQuestion(nextStart, today)}
          initial={focus}
          suggestions={suggestions}
        />
      ) : (
        <>
          <p className="text-caption text-fg-2">
            Foco escolhido para a semana seguinte
          </p>
          <FocusText>{focus ?? ""}</FocusText>
        </>
      )}
    </section>
  );
}
