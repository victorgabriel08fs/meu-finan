import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SegmentedLinks } from "./segmented-control";

const items = [
  { href: "/a", label: "Resumo" },
  { href: "/b", label: "Humor" },
  { href: "/c", label: "Hábitos" },
  { href: "/d", label: "Metas" },
  { href: "/e", label: "Diário" },
];

/** The class of every <li>: where the width of an option is decided. */
const itemClasses = (html: string) =>
  [...html.matchAll(/<li class="([^"]*)"/g)].map((match) => match[1] ?? "");

describe("SegmentedLinks", () => {
  it("gives every option the same width by default", () => {
    const html = renderToStaticMarkup(
      <SegmentedLinks items={items} activeHref="/a" ariaLabel="Seções" />,
    );
    expect(html).toContain('aria-label="Seções"');
    expect(html).toContain('aria-current="page"');
    const lis = itemClasses(html);
    expect(lis).toHaveLength(items.length);
    for (const each of lis) {
      expect(each.split(" ")).toContain("flex-1");
      expect(each).not.toContain("flex-[1_1_auto]");
    }
    expect(html).not.toContain("px-1.5");
  });

  it('sizes each option by its label with fit="content"', () => {
    const html = renderToStaticMarkup(
      <SegmentedLinks
        items={items}
        activeHref="/e"
        ariaLabel="Seções"
        fit="content"
      />,
    );
    const lis = itemClasses(html);
    expect(lis).toHaveLength(items.length);
    for (const each of lis) {
      expect(each.split(" ")).toContain("flex-[1_1_auto]");
      expect(each.split(" ")).not.toContain("flex-1");
    }
    expect(html.match(/px-1\.5/g)?.length).toBe(items.length);
    // The 44px touch target stays.
    expect(html).toContain("after:-inset-y-1.5");
  });
});
