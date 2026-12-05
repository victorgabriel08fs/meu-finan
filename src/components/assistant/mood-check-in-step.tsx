"use client";

import { m } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { MOOD_LABELS, type MoodLevel } from "@/lib/mood/levels";
import { saveMoodAction } from "@/server/actions/assistant";
import { CheckInThanks } from "./check-in-thanks";
import { MOOD_NETWORK_ERROR } from "./mood-form";
import { MOOD_ICONS } from "./mood-levels-ui";
import { MoodPicker } from "./mood-picker";
import { EASE_EXIT, REDUCED_FADE_MS } from "./motion";

/**
 * "Como você está hoje?" of the Início's check-in: one tap saves today's
 * mood; the question fades and the thanks take its place in the same cell.
 */
export function MoodCheckInStep({
  day,
  questionId,
  saved,
  onSaved,
  reduce,
}: {
  day: string;
  questionId: string;
  saved: MoodLevel | null;
  onSaved: (level: MoodLevel) => void;
  reduce: boolean;
}) {
  const router = useRouter();
  const save = useAction(saveMoodAction, {
    onSuccess: ({ data }) => {
      if (data) onSaved(data.level);
      toast("Humor de hoje salvo.", {
        action: { label: "Anotar", onClick: () => router.push("/assistente") },
      });
    },
    onError: ({ error }) => toast(error.serverError ?? MOOD_NETWORK_ERROR),
  });
  const pendingLevel = save.isPending
    ? ((save.input?.level as MoodLevel | undefined) ?? null)
    : null;
  const fade = { duration: REDUCED_FADE_MS / 1000 };
  const Icon = saved ? MOOD_ICONS[saved] : null;
  return (
    <div className="grid [grid-template-areas:'stack']">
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
            if (!save.isPending && saved === null) save.execute({ day, level });
          }}
          labelledBy={questionId}
          compact
          arrowsSelect={false}
        />
      </m.div>
      {saved !== null && Icon ? (
        <CheckInThanks
          icon={<Icon className="size-8" strokeWidth={1.75} />}
          title={`Anotado: ${MOOD_LABELS[saved].toLowerCase()}.`}
          text="Obrigado por contar como você está."
          reduce={reduce}
        />
      ) : null}
    </div>
  );
}
