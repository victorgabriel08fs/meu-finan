import { CloudRain, Heart, type LucideIcon, Sparkles } from "lucide-react";
import type { JournalPromptId } from "@/lib/journal/rules";

/** One line icon per guided prompt of the Diário. */
export const JOURNAL_PROMPT_ICONS: Record<JournalPromptId, LucideIcon> = {
  went_well: Sparkles,
  worried: CloudRain,
  grateful: Heart,
};

/** The editor of a day, optionally with a prompt open. */
export function journalDayHref(day: string, prompt?: JournalPromptId): string {
  const href = `/assistente/diario/${day}`;
  return prompt ? `${href}?pergunta=${prompt}` : href;
}
