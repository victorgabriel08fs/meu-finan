import {
  Annoyed,
  Frown,
  Laugh,
  type LucideIcon,
  Meh,
  Smile,
} from "lucide-react";
import { shortDateLabel, weekdayDateLabel } from "@/lib/format/date";
import type { MoodLevel } from "@/lib/mood/levels";

/** One line icon per level (doc 02 §6.21); no colour judges a mood. */
export const MOOD_ICONS: Record<MoodLevel, LucideIcon> = {
  1: Frown,
  2: Annoyed,
  3: Meh,
  4: Smile,
  5: Laugh,
};

/** "Hoje", "Ontem", otherwise "ter, 1/dez". */
export function moodDayLabel(day: string, today: string, yesterday: string) {
  if (day === today) return "Hoje";
  if (day === yesterday) return "Ontem";
  return `${weekdayDateLabel(day).split(",")[0]}, ${shortDateLabel(day)}`;
}
