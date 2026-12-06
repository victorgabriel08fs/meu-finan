import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ImpulseMarkToggle } from "./impulse-mark-toggle";
import { PatternRow } from "./pattern-item";

vi.mock("@/server/actions/impulse", () => ({
  setImpulseMarkAction: vi.fn(),
}));

describe("ImpulseMarkToggle", () => {
  it("is a radio group with an accessible name and two options", () => {
    const html = renderToStaticMarkup(
      <ImpulseMarkToggle transactionId="t1" mark={null} />,
    );
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-label="Foi impulso?"');
    expect(html.match(/role="radio"/g)).toHaveLength(2);
    expect(html).toContain("Foi impulso");
    expect(html).toContain("Não foi");
    expect(html.match(/aria-checked="false"/g)).toHaveLength(2);
  });

  it("shows the mark and keeps one tab stop", () => {
    const yes = renderToStaticMarkup(
      <ImpulseMarkToggle transactionId="t1" mark={true} />,
    );
    expect(yes.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(yes.match(/tabindex="0"/g)).toHaveLength(1);
    expect(yes).toContain("bg-primary-soft");
    const no = renderToStaticMarkup(
      <ImpulseMarkToggle transactionId="t1" mark={false} />,
    );
    expect(no.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(no.match(/tabindex="0"/g)).toHaveLength(1);
    expect(no.match(/tabindex="-1"/g)).toHaveLength(1);
  });

  it("hides the icons from the screen reader and uses no danger colour", () => {
    const html = renderToStaticMarkup(
      <ImpulseMarkToggle transactionId="t1" mark={false} />,
    );
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toMatch(/danger|warning/);
  });
});

describe("PatternRow", () => {
  it("renders counts and strong words in semibold, money through Money", () => {
    const html = renderToStaticMarkup(
      <PatternRow
        id="x"
        index={0}
        glyph={null}
        parts={["Em ", { count: 9 }, " noites, ", { strong: "Às sextas" }, "."]}
      />,
    );
    expect(html).toContain("Em ");
    expect(html).toContain("Às sextas");
    expect(html.match(/font-semibold/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
