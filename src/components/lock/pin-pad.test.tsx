import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PinPad, pinKeyOf, pressPinKey } from "./pin-pad";

describe("pressPinKey", () => {
  it("adds digits up to six and erases one at a time", () => {
    expect(pressPinKey("", "7")).toBe("7");
    expect(pressPinKey("73194", "6")).toBe("731946");
    expect(pressPinKey("731946", "1")).toBe("731946");
    expect(pressPinKey("731", "backspace")).toBe("73");
    expect(pressPinKey("", "backspace")).toBe("");
  });

  it("reads digits, the numpad and Backspace, nothing else", () => {
    expect(pinKeyOf("0")).toBe("0");
    expect(pinKeyOf("9")).toBe("9");
    expect(pinKeyOf("Backspace")).toBe("backspace");
    for (const key of ["Enter", "a", "Tab", "10", "Delete"]) {
      expect(pinKeyOf(key)).toBeNull();
    }
  });
});

describe("PinPad", () => {
  it("draws six dots, the keypad and the accessible names", () => {
    const html = renderToStaticMarkup(
      <PinPad
        value="12"
        onChange={() => {}}
        onComplete={() => {}}
        labelId="pin-label"
      />,
    );
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-labelledby="pin-label"');
    expect(html).toContain("2 de 6 números");
    expect(html.match(/data-filled="true"/g)).toHaveLength(2);
    expect(html.match(/<button/g)).toHaveLength(11);
    expect(html).toContain('aria-label="Apagar"');
    expect(html).not.toContain("<input");
  });

  it("disables the keys while busy", () => {
    const html = renderToStaticMarkup(
      <PinPad
        value=""
        onChange={() => {}}
        onComplete={() => {}}
        labelId="pin-label"
        disabled
      />,
    );
    expect(html.match(/<button[^>]*disabled=""/g)).toHaveLength(11);
  });
});
