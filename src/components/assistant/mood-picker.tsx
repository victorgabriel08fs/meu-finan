"use client";

import { MOOD_LABELS, MOOD_LEVELS, type MoodLevel } from "@/lib/mood/levels";
import { LevelPicker, type LevelPickerProps } from "./level-picker";
import { MOOD_ICONS } from "./mood-levels-ui";

type MoodPickerProps = Omit<
  LevelPickerProps<MoodLevel>,
  "levels" | "labels" | "icons"
>;

/** The five moods (doc 02 §6.21) as a LevelPicker. */
export function MoodPicker(props: MoodPickerProps) {
  return (
    <LevelPicker
      levels={MOOD_LEVELS}
      labels={MOOD_LABELS}
      icons={MOOD_ICONS}
      {...props}
    />
  );
}
