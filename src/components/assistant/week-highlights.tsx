"use client";

import { m, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import type { WeekHighlight } from "@/lib/weekly-review/highlights";
import {
  EASE_ENTER,
  HIGHLIGHT_STAGGER_MS,
  INSIGHT_ENTER_MS,
  INSIGHT_RISE_PX,
  POP_SPRING,
  REDUCED_FADE_MS,
  staggerDelay,
} from "./motion";
import { HIGHLIGHT_TONES } from "./week-ui";

/** "Destaques": up to three sentences, one after the other. */
export function WeekHighlights({
  highlights,
}: {
  highlights: readonly WeekHighlight[];
}) {
  const reduce = useReducedMotion() === true;
  if (highlights.length === 0) return null;
  return (
    <section aria-labelledby="destaques" className="flex flex-col gap-2">
      <h2 id="destaques" className="text-caption font-semibold text-fg-2">
        Destaques
      </h2>
      <ul className="flex flex-col gap-2">
        {highlights.map((highlight, index) => {
          const { icon: Icon, className } = HIGHLIGHT_TONES[highlight.tone];
          const delay = staggerDelay(index, HIGHLIGHT_STAGGER_MS, 3);
          return (
            <m.li
              key={highlight.id}
              data-highlight={highlight.id}
              className="flex items-start gap-3 rounded-card bg-surface p-4 shadow-card"
              initial={{ opacity: 0, y: INSIGHT_RISE_PX }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                reduce
                  ? { duration: REDUCED_FADE_MS / 1000, y: { duration: 0 } }
                  : {
                      duration: INSIGHT_ENTER_MS / 1000,
                      ease: EASE_ENTER,
                      delay,
                    }
              }
            >
              <m.span
                aria-hidden="true"
                className={cn("mt-0.5 flex shrink-0", className)}
                initial={
                  highlight.tone === "good" && !reduce ? { scale: 0.6 } : false
                }
                animate={{ scale: 1 }}
                transition={{ ...POP_SPRING, delay }}
              >
                <Icon className="size-5" />
              </m.span>
              <p className="text-body text-pretty text-fg">{highlight.text}</p>
            </m.li>
          );
        })}
      </ul>
    </section>
  );
}
