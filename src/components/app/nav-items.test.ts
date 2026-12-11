import { describe, expect, it } from "vitest";
import { PRIMARY_NAV, primaryTabs } from "./nav-items";

const hrefs = (items: readonly { href: string }[]) =>
  items.map((item) => item.href);

describe("primaryTabs", () => {
  it("keeps Planejar as the third tab without the flag", () => {
    expect(hrefs(primaryTabs(false))).toEqual(hrefs(PRIMARY_NAV));
  });

  it("swaps Planejar for the Assistente with the flag", () => {
    expect(hrefs(primaryTabs(true))).toEqual([
      "/inicio",
      "/extrato",
      "/assistente",
      "/relatorios/visao-geral",
    ]);
  });

  it("leaves Planejar in the sidebar list", () => {
    expect(hrefs(PRIMARY_NAV)).toContain("/planejar/orcamentos");
  });
});
