"use client";

import { m, useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useRef } from "react";
import {
  EASE_ENTER,
  REDUCED_FADE_MS,
  WEEK_ENTER_MS,
  WEEK_SLIDE_PX,
  weekDirection,
} from "./motion";

/**
 * The week's content enters from the side the week lies on (an earlier week
 * from the left; a fade only with reduced motion). The first render never
 * animates, so the server HTML and hydration match.
 */
export function WeekTransition({
  start,
  children,
}: {
  start: string;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const previous = useRef<string | null | undefined>(undefined);
  const first = previous.current === undefined;
  const direction = first ? 0 : weekDirection(previous.current ?? null, start);
  useEffect(() => {
    previous.current = start;
  }, [start]);
  const from = reduce
    ? { opacity: 0 }
    : { opacity: 0, x: direction * WEEK_SLIDE_PX };
  return (
    <m.div
      key={start}
      initial={first || direction === 0 ? false : from}
      animate={{ opacity: 1, x: 0 }}
      transition={{
        duration: (reduce ? REDUCED_FADE_MS : WEEK_ENTER_MS) / 1000,
        ease: EASE_ENTER,
      }}
      className="-mx-gutter flex flex-col gap-4 px-gutter [overflow-x:clip]"
    >
      {children}
    </m.div>
  );
}
