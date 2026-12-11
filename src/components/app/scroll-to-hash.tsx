"use client";

import { useEffect } from "react";

/**
 * Scrolls to `#id` once this element exists. The Assistente's content streams
 * in below a <Suspense>, so the browser's own hash scroll can run before the
 * target is there. Render it inside the target; it also moves focus to the
 * first control in it (without a second scroll).
 */
export function ScrollToHash({ id }: { id: string }) {
  useEffect(() => {
    if (window.location.hash !== `#${id}`) return;
    const target = document.getElementById(id);
    if (!target) return;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    target.scrollIntoView({
      block: "start",
      behavior: reduce ? "auto" : "smooth",
    });
    target
      .querySelector<HTMLElement>("button, a[href], input, textarea, select")
      ?.focus({ preventScroll: true });
  }, [id]);
  return null;
}
