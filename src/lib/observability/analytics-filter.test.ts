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
  });

  it("keeps every other page", () => {
    const inicio = event("https://app.test/inicio");
    expect(filterAnalyticsEvent(inicio)).toBe(inicio);
    const lookalike = event("https://app.test/assistentes");
    expect(filterAnalyticsEvent(lookalike)).toBe(lookalike);
  });
});
