import { describe, expect, it } from "vitest";
import { activeHrefOf } from "./active-href";

const items = [
  { href: "/assistente" },
  { href: "/assistente/humor" },
  { href: "/assistente/habitos" },
];

describe("activeHrefOf", () => {
  it("picks the longest match", () => {
    expect(activeHrefOf(items, "/assistente")).toBe("/assistente");
    expect(activeHrefOf(items, "/assistente/habitos")).toBe(
      "/assistente/habitos",
    );
    expect(activeHrefOf(items, "/assistente/habitos/abc")).toBe(
      "/assistente/habitos",
    );
  });
  it("is null outside every item", () => {
    expect(activeHrefOf(items, "/assistentes")).toBeNull();
    expect(activeHrefOf(items, "/inicio")).toBeNull();
  });
});
