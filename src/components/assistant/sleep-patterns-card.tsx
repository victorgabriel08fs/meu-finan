"use client";

import { BatteryMedium, BedDouble, Moon, Sparkles } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import type { SleepPattern } from "@/lib/finance/sleep-patterns";
import { PATTERNS_FOOTNOTE } from "@/lib/mood/patterns-copy";
import {
  SLEEP_PATTERNS_EMPTY_TEXT,
  SLEEP_PATTERNS_EMPTY_TITLE,
  sleepPatternParts,
} from "@/lib/sleep/patterns-copy";
import { PatternGlyph, PatternRow } from "./pattern-item";

const GLYPHS = {
  short_sleep_mood: Moon,
  short_sleep_spending: Moon,
  sleep_quality_mood: BedDouble,
  energy_spending: BatteryMedium,
} as const;

/**
 * "Padrões" of the sleep: what tends to go together in the nights, the mood
 * and the spending of the last 90 days, strongest first, or the empty state.
 */
export function SleepPatternsCard({ patterns }: { patterns: SleepPattern[] }) {
  return (
    <Card
      role="region"
      aria-labelledby="sono-padroes"
      className="flex flex-col"
    >
      <CardHeader className="mb-0">
        <CardTitle id="sono-padroes">Padrões</CardTitle>
      </CardHeader>
      {patterns.length === 0 ? (
        <div className="flex items-start gap-3 py-3">
          <PatternGlyph icon={Sparkles} />
          <div className="flex min-w-0 flex-col">
            <p className="text-body font-semibold text-fg">
              {SLEEP_PATTERNS_EMPTY_TITLE}
            </p>
            <p className="text-callout text-pretty text-fg-2">
              {SLEEP_PATTERNS_EMPTY_TEXT}
            </p>
          </div>
        </div>
      ) : (
        <>
          <ul className="flex flex-col [&>li+li]:border-t [&>li+li]:border-border">
            {patterns.map((pattern, index) => (
              <PatternRow
                key={pattern.id}
                id={pattern.id}
                parts={sleepPatternParts(pattern)}
                glyph={<PatternGlyph icon={GLYPHS[pattern.kind]} />}
                index={index}
              />
            ))}
          </ul>
          <p className="mt-1 text-caption text-pretty text-fg-3">
            {PATTERNS_FOOTNOTE}
          </p>
        </>
      )}
    </Card>
  );
}
