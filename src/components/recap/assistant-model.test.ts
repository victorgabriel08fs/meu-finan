import { describe, expect, it } from "vitest";
import { partText } from "@/lib/mood/patterns-copy";
import type { MonthAssistantRecap } from "@/server/domain/month-recap-assistant";
import { assistantRecap, moodOf, sleepOf } from "./assistant-fixture";
import { buildAssistantSlides } from "./assistant-model";
import type { RecapSlide } from "./model";

const build = (over: Partial<MonthAssistantRecap> = {}) =>
  buildAssistantSlides(assistantRecap(over));
const ids = (over: Partial<MonthAssistantRecap> = {}) =>
  build(over).map((slide) => slide.id);
const find = <Id extends RecapSlide["id"]>(
  slides: RecapSlide[],
  id: Id,
): Extract<RecapSlide, { id: Id }> => {
  const slide = slides.find((item) => item.id === id);
  if (!slide) throw new Error(`sem a parte ${id}`);
  return slide as never;
};
const money = (cents: number) => `R$ ${cents / 100}`;
const text = (parts: Parameters<typeof partText>[0][]) =>
  parts.map((part) => partText(part, money)).join("");

const emptyRoutine = {
  habits: { done: 0, target: 0, items: [] },
  goals: { stepsDone: 0, completed: [] },
};

describe("assistant parts: order and omission", () => {
  it("tells the four parts in order", () => {
    expect(ids()).toEqual(["mood", "sleep", "small", "routine"]);
  });

  it("every part says whose month it is", () => {
    for (const slide of build()) {
      expect((slide as { eyebrow: string }).eyebrow).toBe("Você em outubro");
    }
  });

  it("mood needs 5 days", () => {
    const mood = (n: number) => ({
      month: moodOf(n, 3.5, { 3: n }),
      previous: moodOf(0, null),
      pattern: null,
    });
    expect(ids({ mood: mood(4) })).not.toContain("mood");
    expect(ids({ mood: mood(5) })).toContain("mood");
  });

  it("sleep needs 5 nights", () => {
    const sleep = (n: number) => ({
      month: sleepOf(n, 420),
      previous: sleepOf(0, null),
      pattern: null,
    });
    expect(ids({ sleep: sleep(4) })).not.toContain("sleep");
    expect(ids({ sleep: sleep(5) })).toContain("sleep");
  });

  it("small expenses need enough in the window and 10 in the month itself", () => {
    const small = assistantRecap().small;
    expect(ids({ small: { ...small, enough: false } })).not.toContain("small");
    expect(
      ids({ small: { ...small, month: { ...small.month, count: 9 } } }),
    ).not.toContain("small");
    expect(
      ids({ small: { ...small, month: { ...small.month, count: 10 } } }),
    ).toContain("small");
  });

  it("routine needs a habit, a completed goal or a step", () => {
    expect(ids(emptyRoutine)).not.toContain("routine");
    expect(
      ids({ ...emptyRoutine, goals: { stepsDone: 1, completed: [] } }),
    ).toContain("routine");
    expect(
      ids({
        ...emptyRoutine,
        goals: {
          stepsDone: 0,
          completed: [
            {
              id: "g",
              name: "Meta",
              area: "health",
              completedOn: "2026-10-31",
            },
          ],
        },
      }),
    ).toContain("routine");
  });

  it("a month with nothing leaves no part at all", () => {
    expect(
      build({
        mood: {
          month: moodOf(0, null),
          previous: moodOf(0, null),
          pattern: null,
        },
        sleep: {
          month: sleepOf(0, null),
          previous: sleepOf(0, null),
          pattern: null,
        },
        small: { ...assistantRecap().small, enough: false },
        ...emptyRoutine,
      }),
    ).toEqual([]);
  });
});

describe("assistant parts: copy", () => {
  it("mood: average, bars in one scale and the month before", () => {
    const mood = find(build(), "mood");
    expect(mood.title).toBe("Seu humor");
    expect(mood.averageLabel).toBe("3,8");
    expect(mood.level).toBe(4);
    expect(mood.recordedLabel).toBe("18 de 31 dias com humor registrado");
    expect(mood.previous).toBe("Em setembro, o humor médio foi 3,4.");
    expect(mood.bars.map((bar) => bar.label)).toEqual([
      "Muito mal",
      "Mal",
      "Mais ou menos",
      "Bem",
      "Muito bem",
    ]);
    expect(mood.bars.map((bar) => bar.daysLabel)).toEqual([
      "Nenhum dia",
      "2 dias",
      "6 dias",
      "8 dias",
      "2 dias",
    ]);
    expect(mood.bars[3]?.share).toBe(1);
    expect(mood.bars[1]?.share).toBe(0.25);
    expect(mood.href).toBe("/assistente/humor");
  });

  it("mood: says 1 dia, and leaves the previous out under 5 days", () => {
    const mood = find(
      build({
        mood: {
          month: moodOf(5, 3, { 1: 1, 3: 4 }),
          previous: moodOf(4, 3),
          pattern: null,
        },
      }),
      "mood",
    );
    expect(mood.bars[0]?.daysLabel).toBe("1 dia");
    expect(mood.previous).toBeNull();
    expect(mood.pattern).toBeNull();
    expect(mood.note).toBeNull();
  });

  it("sleep: minutes, rings and the month before", () => {
    const sleep = find(build(), "sleep");
    expect(sleep.title).toBe("Sono e energia");
    expect(sleep.minutesLabel).toBe("7h10");
    expect(sleep.spoken).toBe("7 horas e 10 minutos");
    expect(sleep.nightsLabel).toBe("20 de 31 noites registradas");
    expect(sleep.quality.value).toBeCloseTo(0.72);
    expect(sleep.energy.value).toBeCloseTo(0.44);
    expect(sleep.previous).toBe("40 min a mais que em setembro.");
  });

  it("sleep: quase igual under 15 minutes, a menos, and no previous without 5 nights", () => {
    const sleepWith = (previous: ReturnType<typeof sleepOf>) =>
      find(
        build({ sleep: { month: sleepOf(20, 430), previous, pattern: null } }),
        "sleep",
      );
    expect(sleepWith(sleepOf(10, 420)).previous).toBe(
      "Quase igual a setembro.",
    );
    expect(sleepWith(sleepOf(10, 416)).previous).toBe(
      "Quase igual a setembro.",
    );
    expect(sleepWith(sleepOf(10, 415)).previous).toBe(
      "15 min a mais que em setembro.",
    );
    expect(sleepWith(sleepOf(10, 500)).previous).toBe(
      "1h10 a menos que em setembro.",
    );
    expect(sleepWith(sleepOf(4, 300)).previous).toBeNull();
  });

  it("small: count, total, limit and lines in order, only the ones above zero", () => {
    const small = find(build(), "small");
    expect(small.title).toBe("Gastos pequenos");
    expect(small.count).toBe(204);
    expect(small.countLabel).toBe("gastos pequenos");
    expect(small.totalCents).toBe(61_240);
    expect(text(small.limit)).toBe(
      "Gasto pequeno aqui é de até R$ 42, calculado pelos seus próprios gastos.",
    );
    expect(small.lines).toEqual([
      { icon: "moon", text: "Em 4 noites, depois das 22h." },
      { icon: "repeat", text: "Em 2 dias, 3 ou mais em menos de 2 horas." },
      { icon: "mark", text: "Você marcou 3 como impulso." },
    ]);
    expect(small.previous).toBe("Em setembro, foram 31.");
    expect(small.href).toBe("/assistente/gatilhos");
  });

  it("small: singular forms and no line without a count", () => {
    const base = assistantRecap().small;
    const small = find(
      build({
        small: {
          ...base,
          month: { count: 10, totalCents: 2_000, lateNights: 1, streakDays: 1 },
          previous: { count: 1, totalCents: 0, lateNights: 0, streakDays: 0 },
          markedImpulse: 0,
        },
      }),
      "small",
    );
    expect(small.countLabel).toBe("gastos pequenos");
    expect(small.lines.map((line) => line.text)).toEqual([
      "Em 1 noite, depois das 22h.",
      "Em 1 dia, 3 ou mais em menos de 2 horas.",
    ]);
    expect(small.previous).toBe("Em setembro, foi 1.");
    const marked = find(
      build({
        small: {
          ...base,
          month: { count: 10, totalCents: 0, lateNights: 0, streakDays: 0 },
          previous: { count: 0, totalCents: 0, lateNights: 0, streakDays: 0 },
          markedImpulse: 1,
        },
      }),
      "small",
    );
    expect(marked.lines.map((line) => line.text)).toEqual([
      "Você marcou 1 como impulso.",
    ]);
    expect(marked.previous).toBe("Em setembro, nenhum.");
  });

  it("routine: habits by their rate, the first three, then goals", () => {
    const routine = find(build(), "routine");
    expect(routine.title).toBe("Hábitos e metas pessoais");
    expect(routine.habits?.sentence).toBe(
      "Você cumpriu 42 de 60 hábitos planejados.",
    );
    expect(routine.habits?.items.map((item) => item.name)).toEqual([
      "Ler",
      "Beber água",
      "Correr",
    ]);
    expect(routine.habits?.items[1]?.label).toBe("18 de 31");
    expect(routine.goals?.completed).toEqual([
      {
        name: "Curso de inglês",
        area: "studies",
        dateLabel: "Concluída em 12/out",
      },
    ]);
    expect(routine.goals?.steps).toBe("Você concluiu 6 etapas das suas metas.");
    expect(routine.goals?.more).toBeNull();
    expect(routine.href).toBe("/assistente/habitos");
  });

  it("routine: all done, singular step, more goals, only goals", () => {
    const goal = (n: number) => ({
      id: `g${n}`,
      name: `Meta ${n}`,
      area: "health" as const,
      completedOn: "2026-10-12",
    });
    const all = find(
      build({
        habits: {
          done: 10,
          target: 10,
          items: [
            {
              id: "h",
              name: "Ler",
              icon: "book",
              color: "cat-1",
              done: 10,
              target: 10,
            },
          ],
        },
        goals: {
          stepsDone: 1,
          completed: [goal(1), goal(2), goal(3), goal(4)],
        },
      }),
      "routine",
    );
    expect(all.habits?.sentence).toBe(
      "Você cumpriu todos os hábitos planejados.",
    );
    expect(all.goals?.steps).toBe("Você concluiu 1 etapa das suas metas.");
    expect(all.goals?.completed).toHaveLength(3);
    expect(all.goals?.more).toBe("E mais 1.");

    const onlyGoals = find(
      build({ ...emptyRoutine, goals: { stepsDone: 2, completed: [] } }),
      "routine",
    );
    expect(onlyGoals.habits).toBeNull();
    expect(onlyGoals.href).toBe("/assistente/metas");
  });

  it("cites the 90 days up to the month's last day in the patterns", () => {
    const base = assistantRecap();
    const slides = build({
      small: {
        ...base.small,
        pattern: {
          id: "streaks",
          kind: "streaks",
          score: 1,
          days: 5,
        },
      },
      mood: {
        ...base.mood,
        pattern: {
          id: "spending",
          kind: "spending_mood",
          score: 1,
          direction: "more_on_low",
          lowAverageCents: 14_200,
          highAverageCents: 11_500,
          ratio: 0.234,
          lowDays: 10,
          highDays: 10,
        },
      },
    });
    const mood = find(slides, "mood");
    const small = find(slides, "small");
    expect(text(mood.pattern ?? [])).toContain(
      "Nos 90 dias até 31 de outubro,",
    );
    expect(text(small.pattern ?? [])).toContain(
      "dos 90 dias até 31 de outubro",
    );
    expect(mood.note).toBe("Mostra o que anda junto, não o que causa o quê.");
    expect(small.note).toBe(mood.note);
  });

  it("every pattern sentence cites the window, once", () => {
    const base = assistantRecap();
    const slides = build({
      mood: {
        ...base.mood,
        pattern: {
          id: "weekday:1",
          kind: "weekday_mood",
          score: 1,
          direction: "higher",
          weekday: 1,
          withAverage: 4.1,
          withoutAverage: 3.2,
          days: 12,
        } as never,
      },
      sleep: {
        ...base.sleep,
        pattern: {
          id: "sleep_quality_mood",
          kind: "sleep_quality_mood",
          score: 1,
          direction: "lower",
          withAverage: 2.8,
          withoutAverage: 3.9,
        } as never,
      },
    });
    for (const id of ["mood", "sleep"] as const) {
      const sentence = text(find(slides, id).pattern ?? []);
      expect(sentence.startsWith("Nos 90 dias até 31 de outubro: ")).toBe(true);
    }
  });

  it("never speaks causally or judges, apart from the pattern note", () => {
    const base = assistantRecap();
    const slides = build({
      small: {
        ...base.small,
        pattern: {
          id: "late_night",
          kind: "late_night",
          score: 1,
          nights: 8,
          count: 9,
          totalCents: 20_000,
        },
      },
    });
    const all = JSON.stringify(
      slides.map((slide) => ({ ...slide, note: undefined })),
    );
    expect(all).not.toMatch(
      /porque|por causa|faz você|leva a|causa|fora do padrão|acima da média|%/i,
    );
  });
});
