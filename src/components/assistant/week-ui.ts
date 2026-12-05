import { Info, type LucideIcon, Sparkles, TriangleAlert } from "lucide-react";
import type { WeekHighlight } from "@/lib/weekly-review/highlights";
import { currentWeekStart } from "@/lib/weekly-review/week";

/** The review of a week: the current one has no `?semana=`. */
export function weekHref(start: string, todayIso: string): string {
  return start === currentWeekStart(todayIso)
    ? "/assistente/semana"
    : `/assistente/semana?semana=${start}`;
}

/** Icon and colour of each tone of a highlight (never colour alone). */
export const HIGHLIGHT_TONES: Record<
  WeekHighlight["tone"],
  { icon: LucideIcon; className: string }
> = {
  good: { icon: Sparkles, className: "text-primary" },
  neutral: { icon: Info, className: "text-fg-2" },
  attention: { icon: TriangleAlert, className: "text-warning" },
};
