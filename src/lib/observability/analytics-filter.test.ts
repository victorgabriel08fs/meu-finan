import { describe, expect, it } from "vitest";
import { filterAnalyticsEvent } from "./analytics-filter";

const event = (url: string) => ({ type: "pageview" as const, url });

describe("filterAnalyticsEvent", () => {
  it("drops the Assistente's pages", () => {
    expect(
      filterAnalyticsEvent(event("https://app.test/assistente")),
    ).toBeNull();
    expect(
      filterAnalyticsEvent(event("https://app.test/assistente/humor?x=1")),
    ).toBeNull();
    expect(
      filterAnalyticsEvent(event("https://app.test/assistente/gatilhos")),
    ).toBeNull();
    expect(
      filterAnalyticsEvent(
        event(
          "https://app.test/assistente/habitos/0b3f6c1e-8d2a-4c57-9a41-5e7d2f9b1c33",
        ),
      ),
    ).toBeNull();
    expect(
      filterAnalyticsEvent(
        event(
          "https://app.test/assistente/metas/0b3f6c1e-8d2a-4c57-9a41-5e7d2f9b1c33",
        ),
      ),
    ).toBeNull();
  });

  it("drops the Assistente's page in Ajustes and keeps Ajustes", () => {
    expect(
      filterAnalyticsEvent(event("https://app.test/ajustes/assistente")),
    ).toBeNull();
    expect(
      filterAnalyticsEvent(event("https://app.test/ajustes")),
    ).not.toBeNull();
  });

  it("drops the Diário's pages, with or without a day", () => {
    for (const url of [
      "https://app.test/assistente/diario",
      "https://app.test/assistente/diario/2026-12-03",
      "https://app.test/assistente/diario/2026-12-03?pergunta=grateful",
      "https://app.test/assistente/semana?semana=2026-11-23",
    ]) {
      expect(filterAnalyticsEvent(event(url)), url).toBeNull();
    }
  });

  it("keeps every other page", () => {
    const inicio = event("https://app.test/inicio");
    expect(filterAnalyticsEvent(inicio)).toBe(inicio);
    const lookalike = event("https://app.test/assistentes");
    expect(filterAnalyticsEvent(lookalike)).toBe(lookalike);
  });
});
