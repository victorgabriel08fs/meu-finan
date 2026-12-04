/**
 * Escapes the wildcards of a SQL `like` pattern (`%`, `_` and the escape
 * character itself), so a search term matches literally. Pure.
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}
