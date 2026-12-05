"use client";

import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import type { MoodLevel } from "@/lib/mood/levels";
import type { CheckInStep } from "@/lib/sleep/rules";
import type { SleepEntry } from "@/server/domain/sleep";
import { MoodCheckInStep } from "./mood-check-in-step";
import {
  CHECK_IN_COLLAPSE_MS,
  CHECK_IN_STEP_MS,
  CHECK_IN_STEP_SLIDE_PX,
  CHECK_IN_THANKS_MS,
  EASE_ENTER,
  EASE_EXIT,
  REDUCED_FADE_MS,
} from "./motion";
import { SleepCheckInStep } from "./sleep-check-in-step";

/** The page's flex gap above the card (gap-4): folded in with the card. */
const GAP_PX = 16;

/** The content's height, followed as it changes (null before the first measure). */
function useHeight(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!active || !node) return;
    setHeight(node.offsetHeight);
    const observer = new ResizeObserver(() => setHeight(node.offsetHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, [active]);
  return { ref, height };
}

/**
 * The Início's check-in, in steps inside one card: the mood (one tap saves
 * it) and the night (hours, quality, energy and "Salvar"), each only while
 * missing (`steps`, from the server). After a step it says thanks; then the
 * next step slides in from the right while the thanks leave to the left and
 * the card eases to the new height, or, with nothing left, the card folds
 * away. Reduced motion: crossfades, the height changes after the fade.
 */
export function CheckInCard({
  day,
  steps,
  sleepDefault,
}: {
  day: string;
  /** Missing steps, in order (`checkInSteps`). */
  steps: CheckInStep[];
  /** Where the hours start (the last night recorded, or 7h). */
  sleepDefault: number;
}) {
  const moodId = useId();
  const sleepId = useId();
  const reduce = useReducedMotion() === true;
  const [mood, setMood] = useState<MoodLevel | null>(null);
  const [sleep, setSleep] = useState<SleepEntry | null>(null);
  const [thanking, setThanking] = useState<CheckInStep | null>(null);
  // The mood was saved here and the night comes next: its title takes the
  // focus (the picked mood went inert) and the change is announced.
  const [advanced, setAdvanced] = useState(false);

  useEffect(() => {
    if (!thanking) return;
    const timer = setTimeout(() => setThanking(null), CHECK_IN_THANKS_MS);
    return () => clearTimeout(timer);
  }, [thanking]);

  const left = steps.filter(
    (step) =>
      (step === "mood" && mood === null) ||
      (step === "sleep" && sleep === null),
  );
  const view = thanking ?? left[0] ?? null;
  const visible = view !== null;
  const { ref, height } = useHeight(visible);
  const fade = { duration: REDUCED_FADE_MS / 1000 };

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <m.div
          key="check-in"
          className="overflow-hidden"
          exit={
            reduce
              ? {
                  // Fade first, then fold the space quickly: nothing below
                  // jumps in a single frame.
                  opacity: 0,
                  height: 0,
                  marginBottom: -GAP_PX,
                  transition: {
                    opacity: fade,
                    height: { ...fade, delay: fade.duration },
                    marginBottom: { ...fade, delay: fade.duration },
                  },
                }
              : {
                  opacity: 0,
                  height: 0,
                  marginBottom: -GAP_PX,
                  transition: {
                    duration: CHECK_IN_COLLAPSE_MS / 1000,
                    ease: EASE_EXIT,
                  },
                }
          }
        >
          <Card
            role="region"
            aria-labelledby={view === "sleep" ? sleepId : moodId}
          >
            {/* Clips the sliding steps; the padding keeps focus rings in. */}
            <m.div
              className="-m-1 overflow-hidden p-1"
              initial={false}
              animate={height === null ? undefined : { height }}
              transition={
                reduce
                  ? { duration: 0, delay: fade.duration }
                  : { duration: CHECK_IN_STEP_MS / 1000, ease: EASE_ENTER }
              }
            >
              <div ref={ref} className="grid [grid-template-areas:'stack']">
                <AnimatePresence initial={false}>
                  <m.div
                    key={view}
                    className="[grid-area:stack]"
                    initial={
                      reduce
                        ? { opacity: 0 }
                        : { opacity: 0, x: CHECK_IN_STEP_SLIDE_PX }
                    }
                    animate={{ opacity: 1, x: 0 }}
                    exit={
                      reduce
                        ? { opacity: 0, transition: fade }
                        : {
                            opacity: 0,
                            x: -CHECK_IN_STEP_SLIDE_PX,
                            transition: {
                              duration: CHECK_IN_STEP_MS / 1000,
                              ease: EASE_EXIT,
                            },
                          }
                    }
                    transition={
                      reduce
                        ? fade
                        : {
                            duration: CHECK_IN_STEP_MS / 1000,
                            ease: EASE_ENTER,
                          }
                    }
                  >
                    {view === "sleep" ? (
                      <SleepCheckInStep
                        day={day}
                        questionId={sleepId}
                        defaultMinutes={sleepDefault}
                        saved={sleep}
                        focusOnMount={advanced}
                        onSaved={(entry) => {
                          setSleep(entry);
                          setThanking("sleep");
                        }}
                        reduce={reduce}
                      />
                    ) : (
                      <MoodCheckInStep
                        day={day}
                        questionId={moodId}
                        saved={mood}
                        onSaved={(level) => {
                          setMood(level);
                          setThanking("mood");
                          if (steps.includes("sleep")) setAdvanced(true);
                        }}
                        reduce={reduce}
                      />
                    )}
                  </m.div>
                </AnimatePresence>
              </div>
            </m.div>
            <p aria-live="polite" className="sr-only">
              {advanced && view === "sleep" ? "Agora: como foi a noite?" : ""}
            </p>
          </Card>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}
