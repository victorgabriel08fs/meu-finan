// What Ajustes › Assistente lists as kept, and the revoke sheet as erased:
// one row per kind of record, in pt-BR with singular and plural. Pure.

export type AssistantCounts = {
  moodDays: number;
  sleepNights: number;
  impulseMarks: number;
  habits: number;
  personalGoals: number;
  journalPages: number;
  weeklyFocus: number;
};

export type AssistantCountRow = {
  key: keyof AssistantCounts;
  label: string;
  value: number;
  text: string;
};

const counted = (n: number, one: string, many: string, none: string) =>
  n === 0 ? none : `${n} ${n === 1 ? one : many}`;

/** The rows in display order; `text` is the count as shown ("32 dias"). */
export function assistantCountRows(
  counts: AssistantCounts,
): AssistantCountRow[] {
  return [
    {
      key: "moodDays",
      label: "Humor",
      value: counts.moodDays,
      text: counted(counts.moodDays, "dia", "dias", "Nenhum"),
    },
    {
      key: "sleepNights",
      label: "Sono e energia",
      value: counts.sleepNights,
      text: counted(counts.sleepNights, "noite", "noites", "Nenhuma noite"),
    },
    {
      key: "impulseMarks",
      label: "Gastos marcados",
      value: counts.impulseMarks,
      text: counted(
        counts.impulseMarks,
        "marcação",
        "marcações",
        "Nenhuma marcação",
      ),
    },
    {
      key: "habits",
      label: "Hábitos",
      value: counts.habits,
      text: counted(counts.habits, "hábito", "hábitos", "Nenhum"),
    },
    {
      key: "personalGoals",
      label: "Metas pessoais",
      value: counts.personalGoals,
      text: counted(
        counts.personalGoals,
        "meta pessoal",
        "metas pessoais",
        "Nenhuma",
      ),
    },
    {
      key: "journalPages",
      label: "Diário",
      value: counts.journalPages,
      text: counted(counts.journalPages, "página", "páginas", "Nenhuma página"),
    },
    {
      key: "weeklyFocus",
      label: "Foco da semana",
      value: counts.weeklyFocus,
      text: counted(counts.weeklyFocus, "semana", "semanas", "Nenhuma semana"),
    },
  ];
}

/** All zeros: what is left after a revocation. */
export const NO_ASSISTANT_COUNTS: AssistantCounts = {
  moodDays: 0,
  sleepNights: 0,
  impulseMarks: 0,
  habits: 0,
  personalGoals: 0,
  journalPages: 0,
  weeklyFocus: 0,
};
