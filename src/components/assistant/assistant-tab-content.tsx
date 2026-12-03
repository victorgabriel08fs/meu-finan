"use client";

import { m, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";
import { ASSISTANT_TAB_HREFS } from "@/components/assistant/assistant-tabs";
import {
  EASE_ENTER,
  REDUCED_FADE_MS,
  TAB_ENTER_MS,
  TAB_SLIDE_PX,
  tabDirection,
  tabIndexOf,
} from "@/components/assistant/motion";

/**
 * The tab's content enters from the side the tab lies on (a fade only with
 * reduced motion). Entry only: the router swaps `children` at once. The first
 * render never animates, so the server HTML and hydration match whatever the
 * device prefers.
 */
export function AssistantTabContent({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const index = tabIndexOf(ASSISTANT_TAB_HREFS, pathname);
  const previous = useRef<number | null | undefined>(undefined);
  const first = previous.current === undefined;
  const direction = first ? 0 : tabDirection(previous.current ?? null, index);
  useEffect(() => {
    previous.current = index;
  }, [index]);
  const from = reduce
    ? { opacity: 0 }
    : { opacity: 0, x: direction * TAB_SLIDE_PX };
  return (
    <m.div
      key={index ?? pathname}
      initial={first || direction === 0 ? false : from}
      animate={{ opacity: 1, x: 0 }}
      transition={{
        duration: (reduce ? REDUCED_FADE_MS : TAB_ENTER_MS) / 1000,
        ease: EASE_ENTER,
      }}
      data-assistant-tab=""
      className="-mx-gutter px-gutter [overflow-x:clip]"
    >
      {children}
    </m.div>
  );
}
