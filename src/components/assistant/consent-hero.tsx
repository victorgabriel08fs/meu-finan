"use client";

import { m, useReducedMotion } from "motion/react";
import {
  CONSENT_HERO_DRAW_MS,
  CONSENT_HERO_RING_MS,
  EASE_ENTER,
  POP_SPRING,
  REDUCED_FADE_MS,
} from "./motion";

// lucide's ShieldCheck, drawn here so its outline can animate.
const SHIELD =
  "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z";
const CHECK = "m9 12 2 2 4-4";

/**
 * The shield of /assistente/autorizar: its outline draws on entry while a
 * soft ring grows behind it; once authorized it fills with a pop and the
 * check turns light. Decorative. The first render is the same with reduced
 * motion (only the transitions change), so hydration matches.
 */
export function ConsentHero({ granted }: { granted: boolean }) {
  const reduce = useReducedMotion() === true;
  const fade = { duration: REDUCED_FADE_MS / 1000 };
  const draw = reduce
    ? { duration: 0 }
    : { duration: CONSENT_HERO_DRAW_MS / 1000, ease: EASE_ENTER };
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative flex size-20 items-center justify-center"
    >
      <m.span
        className="absolute inset-0 rounded-full bg-primary-soft"
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={
          reduce
            ? fade
            : { duration: CONSENT_HERO_RING_MS / 1000, ease: EASE_ENTER }
        }
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="relative size-11 text-primary"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <m.path
          d={SHIELD}
          className="fill-current"
          stroke="none"
          style={{ transformOrigin: "50% 50%", transformBox: "fill-box" }}
          initial={false}
          animate={{ opacity: granted ? 1 : 0, scale: granted ? 1 : 0.6 }}
          transition={reduce ? fade : POP_SPRING}
        />
        <m.path
          d={SHIELD}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={draw}
        />
        <m.path
          d={CHECK}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1, opacity: granted ? 0 : 1 }}
          transition={
            reduce
              ? fade
              : {
                  pathLength: {
                    duration: CONSENT_HERO_DRAW_MS / 2000,
                    delay: CONSENT_HERO_DRAW_MS / 1000,
                    ease: EASE_ENTER,
                  },
                  opacity: fade,
                }
          }
        />
        <m.path
          d={CHECK}
          className="text-on-primary"
          initial={false}
          animate={{ opacity: granted ? 1 : 0 }}
          transition={fade}
        />
      </svg>
    </div>
  );
}
