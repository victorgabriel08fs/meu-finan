"use client";

import { m } from "motion/react";
import type { ReactNode } from "react";
import {
  CHECK_IN_RING_MS,
  EASE_ENTER,
  POP_SPRING,
  REDUCED_FADE_MS,
} from "./motion";

/**
 * The thanks of a check-in step: the icon pops inside a single ring pulse
 * next to what was noted. Reduced motion: a crossfade only.
 */
export function CheckInThanks({
  icon,
  title,
  text,
  reduce,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  reduce: boolean;
}) {
  const fade = { duration: REDUCED_FADE_MS / 1000 };
  return (
    <m.div
      role="status"
      className="flex items-center justify-center gap-4 [grid-area:stack]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={reduce ? fade : { duration: 0.2, delay: 0.08 }}
    >
      <span aria-hidden="true" className="relative flex size-14 shrink-0">
        {reduce ? null : (
          <m.span
            className="absolute inset-0 rounded-full bg-primary-soft"
            initial={{ scale: 1, opacity: 0.9 }}
            animate={{ scale: 1.9, opacity: 0 }}
            transition={{ duration: CHECK_IN_RING_MS / 1000, ease: EASE_ENTER }}
          />
        )}
        <m.span
          className="relative flex size-14 items-center justify-center rounded-full bg-primary-soft text-on-primary-soft"
          initial={reduce ? false : { scale: 0.5, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={POP_SPRING}
        >
          {icon}
        </m.span>
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-headline text-fg">{title}</span>
        <span className="text-callout text-fg-2">{text}</span>
      </span>
    </m.div>
  );
}
