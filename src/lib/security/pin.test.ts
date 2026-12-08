import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  isPinFormat,
  pinBlockedMessage,
  pinThrottledMessage,
  pinWeakness,
  pinWrongMessage,
} from "./pin";

const digit = fc.integer({ min: 0, max: 9 });

describe("isPinFormat", () => {
  it("accepts exactly six digits", () => {
    expect(isPinFormat("731946")).toBe(true);
    expect(isPinFormat("000000")).toBe(true);
    for (const bad of ["", "73194", "7319460", "73194a", " 731946", 731946]) {
      expect(isPinFormat(bad)).toBe(false);
    }
    fc.assert(
      fc.property(fc.string(), (value) => {
        if (!/^\d{6}$/.test(value)) expect(isPinFormat(value)).toBe(false);
      }),
    );
  });
});

describe("pinWeakness", () => {
  it("refuses repeated digits, sequences, patterns and common PINs", () => {
    for (let d = 0; d <= 9; d++) {
      expect(pinWeakness(String(d).repeat(6))).toBe("repeated");
    }
    for (let start = 0; start <= 4; start++) {
      const up = Array.from({ length: 6 }, (_, i) => start + i).join("");
      expect(pinWeakness(up)).toBe("sequence");
      expect(pinWeakness([...up].reverse().join(""))).toBe("sequence");
    }
    expect(pinWeakness("890123")).toBeNull();
    expect(pinWeakness("121212")).toBe("pattern");
    expect(pinWeakness("123123")).toBe("pattern");
    expect(pinWeakness("520520")).toBe("pattern");
    expect(pinWeakness("112233")).toBe("common");
    expect(pinWeakness("159753")).toBe("common");
    expect(pinWeakness("731946")).toBeNull();
  });

  it("flags every xyxyxy and xyzxyz", () => {
    fc.assert(
      fc.property(digit, digit, digit, (x, y, z) => {
        expect(pinWeakness(`${x}${y}`.repeat(3))).not.toBeNull();
        expect(pinWeakness(`${x}${y}${z}`.repeat(2))).not.toBeNull();
      }),
    );
  });
});

describe("messages", () => {
  it("counts the attempts left and names the way out", () => {
    expect(pinWrongMessage(4, true)).toBe(
      "PIN incorreto. Você tem mais 4 tentativas.",
    );
    expect(pinWrongMessage(1, true)).toBe(
      "PIN incorreto. Na próxima errada, o desbloqueio vai pedir a passkey ou a senha.",
    );
    expect(pinWrongMessage(1, false)).toBe(
      "PIN incorreto. Na próxima errada, o desbloqueio vai pedir a senha.",
    );
    expect(pinBlockedMessage(true)).toBe(
      "Muitas tentativas com o PIN. Desbloqueie com a passkey ou a senha.",
    );
    expect(pinBlockedMessage(false)).toBe(
      "Muitas tentativas com o PIN. Desbloqueie com a senha.",
    );
    expect(pinThrottledMessage(42)).toBe(
      "Muitas tentativas. Espere 42 s e tente de novo.",
    );
    expect(pinThrottledMessage(600)).toBe(
      "Muitas tentativas. Espere 10 min e tente de novo.",
    );
  });
});
