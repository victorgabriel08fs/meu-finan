import { describe, expect, it } from "vitest";
import { formatMoodAverage } from "@/lib/mood/levels";
import { frequencyLabel, streakLabel, weekLabel } from "./labels";

describe("habit labels", () => {
  it("names each frequency", () => {
    expect(frequencyLabel({ kind: "daily" })).toBe("Todo dia");
    expect(frequencyLabel({ kind: "weekdays", days: [1, 2, 3, 4, 5] })).toBe(
      "Dias úteis",
    );
    expect(frequencyLabel({ kind: "weekdays", days: [0, 6] })).toBe(
      "Fins de semana",
    );
    expect(frequencyLabel({ kind: "weekdays", days: [5, 1, 3] })).toBe(
      "Seg, qua e sex",
    );
    expect(
      frequencyLabel({ kind: "weekdays", days: [0, 1, 2, 3, 4, 5, 6] }),
    ).toBe("Todo dia");
    expect(frequencyLabel({ kind: "weekly", times: 1 })).toBe(
      "1 vez por semana",
    );
    expect(frequencyLabel({ kind: "weekly", times: 3 })).toBe(
      "3 vezes por semana",
    );
  });

  it("pluralizes streaks", () => {
    expect(streakLabel({ count: 1, unit: "day" })).toBe("1 dia");
    expect(streakLabel({ count: 5, unit: "day" })).toBe("5 dias seguidos");
    expect(streakLabel({ count: 1, unit: "week" })).toBe("1 semana");
    expect(streakLabel({ count: 3, unit: "week" })).toBe("3 semanas seguidas");
  });

  it("describes the week and the mood average", () => {
    expect(weekLabel(2, 3)).toBe("2 de 3 nesta semana");
    expect(formatMoodAverage(4.06)).toBe("4,1");
  });
});
