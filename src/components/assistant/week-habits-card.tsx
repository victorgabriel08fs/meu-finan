import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { WeekHabits } from "@/lib/weekly-review/habits";
import type { HabitWeekProgress } from "@/server/domain/habits";
import { habitDiscClass } from "./habit-colors";
import { HabitIcon } from "./habit-icon";
import { HabitWeekRing } from "./habit-week-ring";

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/**
 * "Hábitos" of the week: the ring of all of them, then each habit with done
 * of target and its seven days (done in its colour, planned as a ring).
 */
export function WeekHabitsCard({
  habits,
}: {
  habits: WeekHabits<HabitWeekProgress>;
}) {
  return (
    <Card
      role="region"
      aria-labelledby="semana-habitos"
      className="flex flex-col gap-3"
    >
      <CardHeader className="mb-0">
        <CardTitle id="semana-habitos">Hábitos</CardTitle>
      </CardHeader>
      {habits.target === 0 ? (
        <div className="flex flex-col">
          <p className="text-body text-fg-2">Nenhum hábito nesta semana.</p>
          <Link
            href="/assistente/habitos"
            className="-mx-1 inline-flex min-h-11 items-center gap-0.5 self-start rounded-control px-1 text-callout font-semibold text-primary"
          >
            Criar hábito
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <HabitWeekRing
              done={habits.done}
              target={habits.target}
              name="Hábitos"
            />
            <p className="text-body text-fg">
              {`${habits.done} de ${habits.target} planejados`}
            </p>
          </div>
          <ul className="flex flex-col [&>li+li]:border-t [&>li+li]:border-border">
            {habits.habits.map((habit) => {
              const fill = habitDiscClass(habit.color);
              const done = Math.min(habit.week.done, habit.week.target);
              return (
                <li
                  key={habit.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"
                >
                  <HabitIcon icon={habit.icon} color={habit.color} size="sm" />
                  <span className="min-w-0 flex-[1_1_7rem] text-callout break-words text-fg">
                    {habit.name}
                  </span>
                  <span aria-hidden="true" className="flex items-center gap-1">
                    {habit.week.days.map((day) => (
                      <span
                        key={day.day}
                        className={cn(
                          "size-2 rounded-full",
                          day.done
                            ? fill
                            : day.scheduled && !habit.weekly
                              ? "border border-border-strong"
                              : "bg-surface-2",
                        )}
                      />
                    ))}
                  </span>
                  <span className="w-12 text-right text-caption text-fg-2 tabular-nums">
                    <span aria-hidden="true">{`${done} de ${habit.week.target}`}</span>
                    <span className="sr-only">
                      {`${done} de ${plural(habit.week.target, "vez", "vezes")}`}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Card>
  );
}
