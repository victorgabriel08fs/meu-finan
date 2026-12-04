import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  EMPTY_JOURNAL,
  isEmptyJournal,
  journalPreview,
  normalizeJournalText,
  promptOfDay,
  wordCount,
} from "./rules";

describe("normalizeJournalText", () => {
  it("unifies breaks, trims line ends and keeps one blank line", () => {
    expect(normalizeJournalText("  a  \r\nb\t\r\n\r\n\r\n\r\nc  d ")).toBe(
      "a\nb\n\nc  d",
    );
  });

  it("turns an empty text into none", () => {
    expect(normalizeJournalText(" \n\t ")).toBeNull();
    expect(normalizeJournalText(undefined)).toBeNull();
  });

  it("is idempotent", () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        const once = normalizeJournalText(text);
        expect(normalizeJournalText(once)).toBe(once);
      }),
    );
  });
});

describe("page helpers", () => {
  const page = {
    body: null,
    wentWell: "Entreguei o relatório.",
    worried: null,
    grateful: "A conversa\ncom a minha mãe.",
  };

  it("knows an empty page and counts words", () => {
    expect(isEmptyJournal(EMPTY_JOURNAL)).toBe(true);
    expect(isEmptyJournal(page)).toBe(false);
    expect(wordCount(page)).toBe(9);
  });

  it("previews the first field on one line, cut at a word", () => {
    expect(journalPreview(page)).toBe("Entreguei o relatório.");
    expect(journalPreview({ ...page, wentWell: null })).toBe(
      "A conversa com a minha mãe.",
    );
    expect(journalPreview(page, 12)).toBe("Entreguei o…");
  });

  it("picks a prompt of the day deterministically, all three in a row", () => {
    expect(promptOfDay("2026-12-03")).toBe(promptOfDay("2026-12-03"));
    expect(
      new Set(["2026-12-01", "2026-12-02", "2026-12-03"].map(promptOfDay)).size,
    ).toBe(3);
  });
});
