import { describe, expect, it } from "vitest";
import {
  bestSnippet,
  foldText,
  foldWithMap,
  journalSnippet,
  searchTerms,
} from "./search";

describe("searchTerms", () => {
  it("splits, drops short terms and repeats ignoring accents", () => {
    expect(searchTerms("  Reunião a reuniao  proposta ")).toEqual([
      "Reunião",
      "proposta",
    ]);
    expect(searchTerms(" ")).toEqual([]);
    expect(searchTerms("aa bb cc dd ee ff")).toHaveLength(5);
  });
});

describe("fold", () => {
  it("lowercases and removes accents, mapping back to the original", () => {
    expect(foldText("AÇÃO")).toBe("acao");
    const { folded, starts, ends } = foldWithMap("😀ação");
    expect(folded).toBe("😀acao");
    expect(starts[2]).toBe(2);
    expect(ends.at(-1)).toBe("😀ação".length);
  });
});

describe("journalSnippet", () => {
  it("finds without accents and points the ranges at the original", () => {
    const snippet = journalSnippet("A reunião foi\ndifícil.", ["REUNIAO"]);
    expect(snippet).not.toBeNull();
    if (!snippet) return;
    const [[start, end]] = snippet.ranges;
    expect(snippet.text.slice(start, end)).toBe("reunião");
    expect(snippet.text).toBe("A reunião foi difícil.");
    expect(snippet.cutStart).toBe(false);
  });

  it("cuts a long text at words around the match", () => {
    const text = `${"palavra ".repeat(30)}achado ${"outra ".repeat(30)}`;
    const snippet = journalSnippet(text, ["achado"], 20);
    expect(snippet?.cutStart).toBe(true);
    expect(snippet?.cutEnd).toBe(true);
    expect(snippet?.text.startsWith("palavra")).toBe(true);
  });

  it("is null without a match", () => {
    expect(journalSnippet("nada aqui", ["xyz"])).toBeNull();
  });

  it("takes the first field with a match", () => {
    expect(
      bestSnippet(
        { body: "sem", wentWell: null, worried: "a proposta", grateful: null },
        ["proposta"],
      )?.field,
    ).toBe("worried");
  });
});
