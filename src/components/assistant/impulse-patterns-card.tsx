"use client";

import {
  BatteryLow,
  CalendarDays,
  Layers,
  type LucideIcon,
  MoonStar,
  Smile,
  Sparkles,
} from "lucide-react";
import { CategoryIcon } from "@/components/finance/category-icon";
import { Money } from "@/components/money/money";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import type { ImpulsePatternKind } from "@/lib/finance/impulse-patterns";
import {
  IMPULSE_EMPTY_TEXT,
  IMPULSE_EMPTY_TITLE,
  IMPULSE_HOUR_NOTE,
  impulseLimitNote,
  impulsePatternParts,
} from "@/lib/impulse/copy";
import { PATTERNS_FOOTNOTE } from "@/lib/mood/patterns-copy";
import type { ImpulsePatternItem } from "@/server/domain/impulse";
import { PatternGlyph, PatternRow } from "./pattern-item";

const GLYPHS: Record<
  Exclude<ImpulsePatternKind, "category_timing">,
  LucideIcon
> = {
  late_night: MoonStar,
  streaks: Layers,
  mood_small: Smile,
  energy_small: BatteryLow,
  weekday_small: CalendarDays,
};

/** The icon of a pattern: the category's own, or a neutral one. */
export function ImpulseGlyph({ pattern }: { pattern: ImpulsePatternItem }) {
  if (pattern.kind === "category_timing") {
    return (
      <CategoryIcon
        icon={pattern.categoryIcon ?? "circle"}
        color={pattern.categoryColor ?? "neutral"}
      />
    );
  }
  return <PatternGlyph icon={GLYPHS[pattern.kind]} />;
}

/**
 * "Padrões" of Quando você gasta: when the small expenses of the last 90 days
 * tend to show up, strongest first, with what "small" and the time mean; or
 * the empty state.
 */
export function ImpulsePatternsCard({
  patterns,
  limitCents,
}: {
  patterns: ImpulsePatternItem[];
  limitCents: number;
}) {
  return (
    <Card
      role="region"
      aria-labelledby="gatilhos-padroes"
      className="flex flex-col"
    >
      <CardHeader className="mb-0">
        <CardTitle id="gatilhos-padroes">Padrões</CardTitle>
      </CardHeader>
      {patterns.length === 0 ? (
        <div className="flex items-start gap-3 py-3">
          <PatternGlyph icon={Sparkles} />
          <div className="flex min-w-0 flex-col">
            <p className="text-body font-semibold text-fg">
              {IMPULSE_EMPTY_TITLE}
            </p>
            <p className="text-callout text-pretty text-fg-2">
              {IMPULSE_EMPTY_TEXT}
            </p>
          </div>
        </div>
      ) : (
        <ul className="flex flex-col [&>li+li]:border-t [&>li+li]:border-border">
          {patterns.map((pattern, index) => (
            <PatternRow
              key={pattern.id}
              id={pattern.id}
              parts={impulsePatternParts(pattern)}
              glyph={<ImpulseGlyph pattern={pattern} />}
              index={index}
            />
          ))}
        </ul>
      )}
      <div className="mt-1 flex flex-col gap-1 text-caption text-pretty text-fg-3">
        {patterns.length > 0 ? <p>{PATTERNS_FOOTNOTE}</p> : null}
        <p>
          {impulseLimitNote(limitCents).map((part) =>
            typeof part === "string" ? (
              part
            ) : "money" in part ? (
              <Money
                key="limit"
                cents={part.money}
                variant="caption"
                tone="neutral"
                sign="never"
              />
            ) : null,
          )}
        </p>
        <p>{IMPULSE_HOUR_NOTE}</p>
      </div>
    </Card>
  );
}
