"use client";

import { AnimatePresence, m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { MOOD_LABELS, type MoodLevel } from "@/lib/mood/levels";
import { cn } from "@/lib/utils";
import { saveMoodAction } from "@/server/actions/assistant";
import { MOOD_NETWORK_ERROR } from "./mood-form";
import { MOOD_ICONS } from "./mood-levels-ui";
import { MoodPicker } from "./mood-picker";
import {
  CHECK_IN_COLLAPSE_MS,
  CHECK_IN_RING_MS,
  CHECK_IN_THANKS_MS,
  EASE_ENTER,
  EASE_EXIT,
  POP_SPRING,
  REDUCED_FADE_MS,
} from "./motion";

/** The page's flex gap above the card (gap-4): folded in with the card. */
const GAP_PX = 16;

/**
 * The Início's check-in: one tap saves today's mood. The card then says
 * thanks (the face pops inside a single ring pulse) and folds away; with
 * reduced motion the thanks crossfade in and the card fades out.
 */
export function MoodCheckInCard({
  day,
  pending,
}: {
  day: string;
  /** Today has no mood yet. */
  pending: boolean;
}) {
  const questionId = useId();
  const router = useRouter();
  const reduce = useReducedMotion();
  const [saved, setSaved] = useState<MoodLevel | null>(null);
  const [thanking, setThanking] = useState(false);
  const save = useAction(saveMoodAction, {
    onSuccess: ({ data }) => {
      if (data) setSaved(data.level);
      setThanking(true);
      toast("Humor de hoje salvo.", {
        action: { label: "Anotar", onClick: () => router.push("/assistente") },
      });
    },
    onError: ({ error }) => toast(error.serverError ?? MOOD_NETWORK_ERROR),
  });

  useEffect(() => {
    if (!thanking) return;
    const timer = setTimeout(() => setThanking(false), CHECK_IN_THANKS_MS);
    return () => clearTimeout(timer);
  }, [thanking]);

  const visible = (pending && saved === null) || thanking;
  const pendingLevel = save.isPending
    ? ((save.input?.level as MoodLevel | undefined) ?? null)
    : null;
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
            aria-labelledby={questionId}
            className="grid [grid-template-areas:'stack']"
          >
            {/* Question and thanks share one cell: the card keeps its height
                when one replaces the other. */}
            <m.div
              className="flex flex-col gap-3 [grid-area:stack]"
              animate={{ opacity: saved === null ? 1 : 0 }}
              transition={reduce ? fade : { duration: 0.16, ease: EASE_EXIT }}
              aria-hidden={saved !== null || undefined}
              inert={saved !== null || undefined}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <h2 id={questionId} className="text-headline text-fg">
                  Como você está hoje?
                </h2>
                <Link
                  href="/assistente"
                  className="-mr-1 inline-flex min-h-11 items-center rounded-control px-1 text-callout font-semibold text-primary"
                >
                  Assistente
                </Link>
              </div>
              <MoodPicker
                value={pendingLevel}
                onChange={(level) => {
                  if (!save.isPending && saved === null) {
                    save.execute({ day, level });
                  }
                }}
                labelledBy={questionId}
                compact
                arrowsSelect={false}
              />
            </m.div>
            {saved !== null ? (
              <Thanks level={saved} reduce={reduce === true} />
            ) : null}
          </Card>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}

function Thanks({ level, reduce }: { level: MoodLevel; reduce: boolean }) {
  const Icon = MOOD_ICONS[level];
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
          className={cn(
            "relative flex size-14 items-center justify-center rounded-full bg-primary-soft text-on-primary-soft",
          )}
          initial={reduce ? false : { scale: 0.5, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={POP_SPRING}
        >
          <Icon className="size-8" strokeWidth={1.75} />
        </m.span>
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-headline text-fg">
          Anotado: {MOOD_LABELS[level].toLowerCase()}.
        </span>
        <span className="text-callout text-fg-2">
          Obrigado por contar como você está.
        </span>
      </span>
    </m.div>
  );
}
