"use client";

import { Check } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { type ReactNode, useState } from "react";
import {
  EASE_ENTER,
  EASE_STANDARD,
  POP_SPRING,
  REDUCED_FADE_MS,
  RING_CHANGE_MS,
  RING_GROW_MS,
  ringDashOffset,
} from "./motion";

const SIZE = 120;
const STROKE = 10;
const RADIUS = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;

/**
 * A goal's steps as a 120px ring (HabitWeekRing's geometry, scaled): the
 * share in the centre, a check at 100% or once the goal is done. It grows
 * from 0 on first view and follows each change; the check pops in. Reduced
 * motion: the final value at once, the centre crossfades. `children` is a
 * layer over it (the celebration).
 */
export function GoalProgressRing({
  done,
  total,
  completed,
  children,
}: {
  done: number;
  total: number;
  /** The goal is done (the check shows even with open steps). */
  completed: boolean;
  children?: ReactNode;
}) {
  const reduce = useReducedMotion() === true;
  const [grown, setGrown] = useState(false);
  const ratio = completed ? 1 : total > 0 ? Math.min(done / total, 1) : 0;
  const full = completed || (total > 0 && done >= total);
  const percent = Math.floor(ratio * 100);
  const fade = { duration: REDUCED_FADE_MS / 1000 };
  const label = completed
    ? "Meta concluída"
    : total === 0
      ? "Sem etapas"
      : `${done} de ${total} ${total === 1 ? "etapa feita" : "etapas feitas"}`;
  return (
    <div
      role="img"
      aria-label={label}
      className="relative inline-flex size-[120px] shrink-0 items-center justify-center"
    >
      <svg
        aria-hidden="true"
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="absolute inset-0 -rotate-90"
      >
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          className="stroke-surface-2"
        />
        <m.circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={LENGTH}
          className="stroke-primary"
          style={{ opacity: ratio > 0 ? 1 : 0 }}
          // Same first frame on server and client; reduced motion: no duration.
          initial={{ strokeDashoffset: LENGTH }}
          animate={{ strokeDashoffset: ringDashOffset(LENGTH, ratio) }}
          transition={
            reduce
              ? { duration: 0 }
              : grown
                ? { duration: RING_CHANGE_MS / 1000, ease: EASE_STANDARD }
                : { duration: RING_GROW_MS / 1000, ease: EASE_ENTER }
          }
          onAnimationComplete={() => setGrown(true)}
        />
      </svg>
      <span
        aria-hidden="true"
        className="relative grid text-title-3 font-bold text-fg tabular-nums"
      >
        <AnimatePresence initial={false}>
          {full ? (
            <m.span
              key="full"
              className="flex text-primary [grid-area:1/1]"
              initial={reduce ? { opacity: 0 } : { scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              exit={{ opacity: 0, transition: fade }}
              transition={reduce ? fade : POP_SPRING}
            >
              <Check className="size-10" strokeWidth={2.75} />
            </m.span>
          ) : (
            <m.span
              key={percent}
              className="[grid-area:1/1]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={
                reduce ? fade : { duration: 0.16, ease: EASE_STANDARD }
              }
            >
              {`${percent}%`}
            </m.span>
          )}
        </AnimatePresence>
      </span>
      {children}
    </div>
  );
}
