/**
 * Full class names of a habit's colour (so Tailwind finds them): the disc of
 * a done day is the token's `fg` and its check the token's `bg`, a pair of
 * measured contrast in both themes (doc 02 §3.2).
 */
const DISC: Record<string, string> = {
  "cat-1": "bg-cat-1-fg text-cat-1-bg",
  "cat-2": "bg-cat-2-fg text-cat-2-bg",
  "cat-3": "bg-cat-3-fg text-cat-3-bg",
  "cat-4": "bg-cat-4-fg text-cat-4-bg",
  "cat-5": "bg-cat-5-fg text-cat-5-bg",
  "cat-6": "bg-cat-6-fg text-cat-6-bg",
  "cat-7": "bg-cat-7-fg text-cat-7-bg",
  "cat-8": "bg-cat-8-fg text-cat-8-bg",
};

const TEXT: Record<string, string> = {
  "cat-1": "text-cat-1-fg",
  "cat-2": "text-cat-2-fg",
  "cat-3": "text-cat-3-fg",
  "cat-4": "text-cat-4-fg",
  "cat-5": "text-cat-5-fg",
  "cat-6": "text-cat-6-fg",
  "cat-7": "text-cat-7-fg",
  "cat-8": "text-cat-8-fg",
};

export function habitDiscClass(color: string): string {
  return DISC[color] ?? "bg-primary text-on-primary";
}

export function habitTextClass(color: string): string {
  return TEXT[color] ?? "text-primary";
}
