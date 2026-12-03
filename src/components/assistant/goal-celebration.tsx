"use client";

import { Trophy } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { habitDiscClass } from "./habit-colors";
import {
  CELEBRATE_MS,
  CELEBRATE_PULSE_DELAY_MS,
  CELEBRATE_PULSE_MS,
  celebrationSparks,
  EASE_ENTER,
  REDUCED_FADE_MS,
  SPARK_COUNT,
  SPARK_DISTANCE_PX,
  SPARK_MS,
} from "./motion";

const SPARKS = celebrationSparks(SPARK_COUNT, SPARK_DISTANCE_PX);

/**
 * A goal just done, over its icon or ring: two --primary-soft pulses, a
 * trophy that pops in and 8 sparks from the centre, once per `play` (bumped
 * by the gesture that did it; 0 draws nothing, so never on the server nor
 * when opening a goal already done). A layer of its own (absolute,
 * pointer-events-none): nothing around it moves. Reduced motion: only the
 * trophy, fading in and out. What is announced is up to the caller.
 */
export function GoalCelebration({
  play,
  color,
  className,
}: {
  play: number;
  /** The area's colour token, for half of the sparks. */
  color: string;
  className?: string;
}) {
  const reduce = useReducedMotion() === true;
  if (play === 0) return null;
  const seconds = CELEBRATE_MS / 1000;
  const fadeShare = REDUCED_FADE_MS / CELEBRATE_MS;
  return (
    <span
      key={play}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible",
        className,
      )}
    >
      {reduce
        ? null
        : [0, 1].map((n) => (
            <m.span
              key={`pulse-${n}`}
              className="absolute inset-0 rounded-full bg-primary-soft"
              initial={{ scale: 1, opacity: 0.8 }}
              animate={{ scale: 2.2, opacity: 0 }}
              transition={{
                duration: CELEBRATE_PULSE_MS / 1000,
                ease: EASE_ENTER,
                delay: (n * CELEBRATE_PULSE_DELAY_MS) / 1000,
              }}
            />
          ))}
      {reduce
        ? null
        : SPARKS.map((spark, i) => (
            <m.span
              key={`spark-${spark.x}-${spark.y}`}
              className={cn(
                "absolute size-1.5 rounded-full",
                i % 2 === 0 ? "bg-primary" : habitDiscClass(color),
              )}
              initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
              animate={{ x: spark.x, y: spark.y, scale: 0.4, opacity: 0 }}
              transition={{
                duration: SPARK_MS / 1000,
                ease: EASE_ENTER,
                delay: spark.delay,
              }}
            />
          ))}
      <m.span
        className="relative flex size-10 items-center justify-center rounded-full bg-primary text-on-primary shadow-card"
        initial={
          reduce ? { opacity: 0 } : { scale: 0.4, rotate: -20, opacity: 0 }
        }
        animate={
          reduce
            ? { opacity: [0, 1, 1, 0] }
            : {
                scale: [0.4, 1.12, 1, 1],
                rotate: [-20, 4, 0, 0],
                opacity: [0, 1, 1, 0],
              }
        }
        transition={{
          duration: seconds,
          times: [0, 0.16, 0.28, 1],
          ease: "easeOut",
          // Visible until the card leaves (CELEBRATE_MS), then a quick fade.
          opacity: {
            duration: seconds,
            times: [0, fadeShare, 1 - fadeShare, 1],
            ease: "linear",
          },
        }}
      >
        <Trophy className="size-5" strokeWidth={2.25} />
      </m.span>
    </span>
  );
}
