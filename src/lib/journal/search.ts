/**
 * Search of the Diário: the terms of a query and the excerpt around what was
 * found, with the ranges to highlight. Pure. The server matches with
 * `f_unaccent(lower(…)) like …`; `foldText` is its mirror here.
 */
import {
  JOURNAL_FIELD_ORDER,
  JOURNAL_PROMPTS,
  JOURNAL_SEARCH_MAX,
  JOURNAL_SEARCH_MIN,
  JOURNAL_SEARCH_TERMS_MAX,
  type JournalFields,
  type JournalPromptId,
} from "./rules";

function foldChar(char: string): string {
  return char.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * The text folded (lowercase, no accents) and, for each code unit of it, where
 * the original character starts and ends. Folded char by char, so a
 * decomposition that changes the length never shifts a position.
 */
export function foldWithMap(text: string): {
  folded: string;
  starts: number[];
  ends: number[];
} {
  let folded = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let index = 0;
  for (const char of text) {
    const out = foldChar(char);
    for (let i = 0; i < out.length; i += 1) {
      starts.push(index);
      ends.push(index + char.length);
    }
    folded += out;
    index += char.length;
  }
  return { folded, starts, ends };
}

/** Lowercase and without accents: "Reunião" → "reuniao". */
export function foldText(text: string): string {
  return foldWithMap(text).folded;
}

/**
 * The terms of a query: cut at JOURNAL_SEARCH_MAX characters, split by
 * spaces, shorter than JOURNAL_SEARCH_MIN left out, repeated ones (ignoring
 * case and accents) once, at most JOURNAL_SEARCH_TERMS_MAX. `[]` = no search.
 */
export function searchTerms(query: string): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const term of query.trim().slice(0, JOURNAL_SEARCH_MAX).split(/\s+/)) {
    if (term.length < JOURNAL_SEARCH_MIN) continue;
    const key = foldText(term);
    if (key.length < JOURNAL_SEARCH_MIN || seen.has(key)) continue;
    seen.add(key);
    terms.push(term);
    if (terms.length === JOURNAL_SEARCH_TERMS_MAX) break;
  }
  return terms;
}

export type Range = [start: number, end: number];

export type JournalSnippet = {
  text: string;
  ranges: Range[];
  cutStart: boolean;
  cutEnd: boolean;
};

function mergeRanges(ranges: Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Range[] = [];
  for (const range of sorted) {
    const last = merged.at(-1);
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([range[0], range[1]]);
  }
  return merged;
}

/**
 * The window of `text` around the first occurrence of any term, aligned to
 * words, line breaks as spaces, with every occurrence inside it as `ranges`
 * (merged, in order). Null when no term appears (Postgres' unaccent may match
 * what this fold does not, such as "æ": then the caller shows a preview).
 */
export function journalSnippet(
  text: string,
  terms: readonly string[],
  radius = 70,
): JournalSnippet | null {
  // Same length as the original: each whitespace becomes one space.
  const flat = text.replace(/\s/g, " ");
  const { folded, starts, ends } = foldWithMap(flat);
  const needles = [...new Set(terms.map(foldText))].filter(Boolean);
  const found: Range[] = [];
  for (const needle of needles) {
    let at = folded.indexOf(needle);
    while (at !== -1) {
      found.push([starts[at], ends[at + needle.length - 1]]);
      at = folded.indexOf(needle, at + 1);
    }
  }
  if (found.length === 0) return null;
  const all = mergeRanges(found);
  const [first] = all;
  let start = Math.max(0, first[0] - radius);
  let end = Math.min(flat.length, first[1] + radius);
  if (start > 0) {
    const space = flat.indexOf(" ", start);
    start = space !== -1 && space < first[0] ? space + 1 : start;
  }
  if (end < flat.length) {
    const space = flat.lastIndexOf(" ", end);
    end = space >= first[1] ? space : end;
  }
  while (start < first[0] && flat[start] === " ") start += 1;
  while (end > first[1] && flat[end - 1] === " ") end -= 1;
  const ranges = all
    .filter(([a, b]) => a >= start && b <= end)
    .map(([a, b]): Range => [a - start, b - start]);
  return {
    text: flat.slice(start, end),
    ranges,
    cutStart: start > 0,
    cutEnd: end < flat.length,
  };
}

export type JournalSnippetField = "body" | JournalPromptId;

const FIELD_NAMES: Record<keyof JournalFields, JournalSnippetField> = {
  body: "body",
  ...(Object.fromEntries(
    JOURNAL_PROMPTS.map((prompt) => [prompt.field, prompt.id]),
  ) as Record<Exclude<keyof JournalFields, "body">, JournalPromptId>),
};

/** The excerpt of the first field (free text, then the answers) with a match. */
export function bestSnippet(
  fields: JournalFields,
  terms: readonly string[],
): (JournalSnippet & { field: JournalSnippetField }) | null {
  for (const key of JOURNAL_FIELD_ORDER) {
    const text = fields[key];
    if (!text) continue;
    const snippet = journalSnippet(text, terms);
    if (snippet) return { field: FIELD_NAMES[key], ...snippet };
  }
  return null;
}
