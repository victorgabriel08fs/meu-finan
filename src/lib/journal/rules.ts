/**
 * Diário of the Assistente (flag `assistente_pessoal`): the limits, the
 * guided prompts and the text rules shared by the screens, the actions and the
 * domain. Pure.
 *
 * Lengths are counted in `string.length` (UTF-16 code units, as `maxLength`
 * and Zod count them); the database checks use `char_length` (code points),
 * which is never larger, so the database never refuses what Zod accepted.
 */

/** Longest free text of a page. */
export const JOURNAL_BODY_MAX = 5000;
/** Longest answer to each prompt. */
export const JOURNAL_ANSWER_MAX = 1000;
/** Oldest day a new page may start, in days before today (editing has no limit). */
export const JOURNAL_PAST_LIMIT_DAYS = 365;
/** Pages per batch of the list. */
export const JOURNAL_LIST_PAGE = 20;
/** Most results of a search. */
export const JOURNAL_SEARCH_LIMIT = 50;
/** Shortest term of a search, in characters. */
export const JOURNAL_SEARCH_MIN = 2;
/** Longest search, in characters. */
export const JOURNAL_SEARCH_MAX = 80;
/** Most terms of a search (all of them must appear). */
export const JOURNAL_SEARCH_TERMS_MAX = 5;
/** Characters of a row's preview. */
export const JOURNAL_PREVIEW_CHARS = 160;
/** The counter shows from this share of the limit on. */
export const JOURNAL_COUNTER_FROM = 0.8;
/** Pause in typing before the page is saved. */
export const JOURNAL_AUTOSAVE_MS = 1500;
/** Pause in typing before the search runs. */
export const JOURNAL_SEARCH_DEBOUNCE_MS = 300;
/** Automatic retries after a failed save; then only by hand. */
export const JOURNAL_RETRY_MS = [2000, 5000, 15000] as const;

/**
 * The guided prompts. Never rename an id: they go to the URL (`?pergunta=`)
 * and name the columns.
 */
export const JOURNAL_PROMPTS = [
  { id: "went_well", field: "wentWell" },
  { id: "worried", field: "worried" },
  { id: "grateful", field: "grateful" },
] as const;

export type JournalPromptId = (typeof JOURNAL_PROMPTS)[number]["id"];
export type JournalPromptField = (typeof JOURNAL_PROMPTS)[number]["field"];

export const JOURNAL_PROMPT_IDS: readonly JournalPromptId[] =
  JOURNAL_PROMPTS.map((prompt) => prompt.id);

export function isJournalPromptId(value: unknown): value is JournalPromptId {
  return (
    typeof value === "string" &&
    (JOURNAL_PROMPT_IDS as readonly string[]).includes(value)
  );
}

/** The field of a page that answers `id`. */
export function promptField(id: JournalPromptId): JournalPromptField {
  const prompt = JOURNAL_PROMPTS.find((each) => each.id === id);
  if (!prompt) throw new RangeError(`Unknown prompt ${id}`);
  return prompt.field;
}

export type JournalFields = {
  body: string | null;
  wentWell: string | null;
  worried: string | null;
  grateful: string | null;
};

export const EMPTY_JOURNAL: JournalFields = {
  body: null,
  wentWell: null,
  worried: null,
  grateful: null,
};

/** The fields in the order the screens and the search read them. */
export const JOURNAL_FIELD_ORDER = [
  "body",
  "wentWell",
  "worried",
  "grateful",
] as const satisfies readonly (keyof JournalFields)[];

/**
 * Unifies line breaks, drops spaces at the end of each line, keeps at most
 * one blank line in a row and trims; an empty text is no text. Spaces inside
 * a line and single breaks stay as written.
 */
export function normalizeJournalText(
  text: string | null | undefined,
): string | null {
  const normalized = (text ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return normalized === "" ? null : normalized;
}

export function normalizeJournalFields(
  fields: Partial<Record<keyof JournalFields, string | null | undefined>>,
): JournalFields {
  return {
    body: normalizeJournalText(fields.body),
    wentWell: normalizeJournalText(fields.wentWell),
    worried: normalizeJournalText(fields.worried),
    grateful: normalizeJournalText(fields.grateful),
  };
}

export function isEmptyJournal(fields: JournalFields): boolean {
  return JOURNAL_FIELD_ORDER.every((key) => fields[key] === null);
}

function wordsIn(text: string | null): number {
  if (!text) return 0;
  return text.split(/\s+/).filter(Boolean).length;
}

/** Words of the page: the free text plus the answers. */
export function wordCount(fields: JournalFields): number {
  return JOURNAL_FIELD_ORDER.reduce(
    (sum, key) => sum + wordsIn(fields[key]),
    0,
  );
}

/** The prompts a page answers, in order. */
export function answeredPrompts(fields: JournalFields): JournalPromptId[] {
  return JOURNAL_PROMPTS.filter((prompt) => fields[prompt.field] !== null).map(
    (prompt) => prompt.id,
  );
}

/** Cuts `text` at a word boundary within `max` characters, adding "…". */
export function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const space = slice.lastIndexOf(" ");
  const cut = space > max / 2 ? slice.slice(0, space) : slice;
  return `${cut.trimEnd()}…`;
}

/**
 * The first field written (free text, then the answers in order), on one
 * line and cut at a word within `max` characters.
 */
export function journalPreview(
  fields: JournalFields,
  max: number = JOURNAL_PREVIEW_CHARS,
): string {
  const first = JOURNAL_FIELD_ORDER.map((key) => fields[key]).find(
    (text) => text !== null && text.trim() !== "",
  );
  if (!first) return "";
  return cutAtWord(first.replace(/\s+/g, " ").trim(), max);
}

/** The prompt the Resumo suggests on `day` (`YYYY-MM-DD`): deterministic. */
export function promptOfDay(day: string): JournalPromptId {
  const sum = [...day].reduce(
    (total, char) => total + (/\d/.test(char) ? Number(char) : 0),
    0,
  );
  return JOURNAL_PROMPTS[sum % JOURNAL_PROMPTS.length].id;
}
