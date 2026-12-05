"use client";

import { Check } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useState } from "react";
import { POP_SPRING, REDUCED_FADE_MS } from "./motion";

/**
 * "Salvar" and "Salvo" crossfade inside a button; the check pops in only
 * when saved here (never on the first render, which the server shares: the
 * reduced-motion preference is unknown there).
 */
export function SaveLabel({ saved }: { saved: boolean }) {
  const reduce = useReducedMotion();
  const [last, setLast] = useState(saved);
  const [pop, setPop] = useState(false);
  if (last !== saved) {
    setLast(saved);
    setPop(saved);
  }
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <m.span
        key={saved ? "saved" : "save"}
        className="inline-flex items-center gap-2"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: REDUCED_FADE_MS / 1000 }}
      >
        {saved ? (
          <m.span
            className="flex"
            initial={pop && !reduce ? { scale: 0, rotate: -45 } : false}
            animate={{ scale: 1, rotate: 0 }}
            transition={POP_SPRING}
          >
            <Check aria-hidden="true" />
          </m.span>
        ) : null}
        {saved ? "Salvo" : "Salvar"}
      </m.span>
    </AnimatePresence>
  );
}
