"use client";

import { m, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { easeOutCubic } from "@/components/money/count-up";
import { Money } from "@/components/money/money";
import { useCountUp } from "@/components/money/use-count-up";
import { cn } from "@/lib/utils";
import { usePrivacyStore } from "@/stores/privacy";
import {
  EASE_ENTER,
  RECAP_COUNT_MS,
  RECAP_REVEAL_MS,
  RECAP_RISE_PX,
  stagger,
} from "./motion";

/**
 * Pieces every part of the Retrospectiva shares (doc 02 §6.12): the entrance
 * of an element, the focusable title, the centred column and the hero money.
 */

/** Fade and rise of the nth element of a part. */
export function Reveal({
  index = 0,
  delay,
  as = "div",
  className,
  children,
}: {
  index?: number;
  /** Seconds before it starts, instead of the nth element's own. */
  delay?: number;

  as?: "div" | "li";
  className?: string;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const Tag = as === "li" ? m.li : m.div;
  return (
    <Tag
      className={className}
      initial={reduce ? false : { opacity: 0, y: RECAP_RISE_PX }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: RECAP_REVEAL_MS / 1000,
        ease: EASE_ENTER,
        delay: reduce ? 0 : (delay ?? stagger(index)),
      }}
    >
      {children}
    </Tag>
  );
}

/** The part's heading; the player moves the focus here on every change. */
export function SlideTitle({
  children,
  className,
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <h2
      id={id}
      tabIndex={-1}
      data-recap-title=""
      className={cn(
        "text-balance hyphens-auto text-[length:min(1.75rem,8vw)] leading-tight font-bold tracking-tight text-fg outline-none",
        className,
      )}
    >
      {children}
    </h2>
  );
}

export const Body = ({ children }: { children: ReactNode }) => (
  <p className="text-body text-fg-2">{children}</p>
);

/** The shared layout: content centred in the height that is left. */
export function Column({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto my-auto flex w-full max-w-110 flex-col gap-6 py-4",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * The hero figure: counts up from zero when its part comes in, skipping the
 * count with reduced motion or privacy mode. Screen readers hear the final
 * value once.
 */
export function RecapMoney({
  cents,
  negative = false,
  size = "3.5rem",
  variant = "display",
  delay = 0,
}: {
  cents: number;
  negative?: boolean;
  size?: string;
  variant?: "display" | "title";
  /** Seconds before the count starts: when the figure shows up. */
  delay?: number;
}) {
  const hidden = usePrivacyStore((state) => state.hidden);
  const reduce = useReducedMotion();
  const value = useCountUp(cents, {
    initial: 0,
    durationMs: RECAP_COUNT_MS,
    delayMs: delay * 1000,
    skip: hidden || !!reduce,
    ease: easeOutCubic,
  });
  const sign = negative ? -1 : 1;
  return (
    <div className="@container w-full">
      <span aria-hidden="true">
        <Money
          cents={sign * value}
          variant={variant}
          sign={negative ? "auto" : "never"}
          tone="neutral"
          size={size}
          className="leading-none"
        />
      </span>
      <span className="sr-only">
        <Money
          cents={sign * cents}
          variant={variant}
          sign={negative ? "auto" : "never"}
          tone="neutral"
        />
      </span>
    </div>
  );
}

export const money = (
  cents: number,
  variant: "headline" | "callout" = "headline",
) => <Money cents={cents} variant={variant} sign="never" tone="neutral" />;

/** The line above a part's title that says whose story it is ("Você em outubro"). */
export function RecapEyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="text-caption font-semibold uppercase tracking-wide text-primary">
      {children}
    </p>
  );
}

/**
 * A count or an average that counts up from zero when its part comes in
 * (decimals: counted in tenths and so on). Unlike money it keeps counting in
 * privacy mode (a count is not a value); skips with reduced motion. Screen
 * readers hear `spoken` once.
 */
export function RecapCount({
  value,
  decimals = 0,
  format,
  spoken,
  delay = 0,
  className,
}: {
  value: number;
  decimals?: number;
  /** How a step of the count reads; by default a number with `decimals` places. */
  format?: (value: number) => string;
  spoken: string;
  /** Seconds before the count starts. */
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const scale = 10 ** decimals;
  const shown = useCountUp(Math.round(value * scale), {
    initial: 0,
    durationMs: RECAP_COUNT_MS,
    delayMs: delay * 1000,
    skip: !!reduce,
    ease: easeOutCubic,
  });
  const current = shown / scale;
  const text = format
    ? format(current)
    : current.toLocaleString("pt-BR", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
  return (
    <>
      <span aria-hidden="true" className={cn("tabular-nums", className)}>
        {text}
      </span>
      <span className="sr-only">{spoken}</span>
    </>
  );
}
