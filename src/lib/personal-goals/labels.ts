/**
 * Labels of the personal goals in pt-BR (doc 02 §10). Pure. Dates use the
 * data curta ("15/mar", with the year when it is not this year's).
 */
import { shortDateLabel } from "@/lib/format/date";
import { type DeadlineStatus, deadlineStatus, type GoalPace } from "./progress";
import {
  AREA_META,
  type PersonalGoalArea,
  type PersonalGoalStatus,
} from "./rules";

export function areaLabel(area: PersonalGoalArea): string {
  return AREA_META[area].label;
}

/** "Sem etapas", "1 de 1 etapa", "3 de 5 etapas". */
export function stepsLabel(done: number, total: number): string {
  if (total === 0) return "Sem etapas";
  return `${done} de ${total} ${total === 1 ? "etapa" : "etapas"}`;
}

const sameYear = (date: string, today: string) =>
  date.slice(0, 4) === today.slice(0, 4);

function dateLabel(date: string, today: string): string {
  return shortDateLabel(date, !sameYear(date, today));
}

/** The label of a deadline status (null when there is nothing to say). */
export function deadlineStatusLabel(
  status: DeadlineStatus,
  deadline: string | null,
  today: string,
): string | null {
  switch (status.kind) {
    case "none":
      return null;
    case "future":
      return deadline ? `Até ${dateLabel(deadline, today)}` : null;
    case "soon":
      return status.days === 1 ? "Prazo amanhã" : `Faltam ${status.days} dias`;
    case "today":
      return "Prazo hoje";
    case "overdue":
      return status.days === 1
        ? "O prazo passou há 1 dia"
        : `O prazo passou há ${status.days} dias`;
    case "met":
      // The badge and "Concluída em …" say it; nothing more here.
      return null;
  }
}

/** "Até 15/mar", "Faltam 12 dias", "Prazo hoje", "O prazo passou há 3 dias"… */
export function goalDeadlineLabel(
  goal: {
    status: PersonalGoalStatus;
    deadline: string | null;
    completedOn: string | null;
  },
  today: string,
): string | null {
  return deadlineStatusLabel(
    deadlineStatus({ ...goal, today }),
    goal.deadline,
    today,
  );
}

/** Whether the deadline label reads in the warning colour. */
export function deadlineWarns(status: DeadlineStatus): boolean {
  return (
    status.kind === "soon" ||
    status.kind === "today" ||
    status.kind === "overdue"
  );
}

/** "Concluída em 2/dez" (with the year when it is not this year's). */
export function completedLabel(day: string, today: string): string {
  return `Concluída em ${dateLabel(day, today)}`;
}

export function paceLabel(pace: GoalPace): string {
  if (pace === "ahead") return "Adiantada para o prazo";
  if (pace === "behind") return "Um pouco atrás do ritmo do prazo";
  return "No ritmo do prazo";
}
