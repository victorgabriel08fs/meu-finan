"use client";

import { Layers, MoonStar } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { useState } from "react";
import { CategoryIcon } from "@/components/finance/category-icon";
import { Money } from "@/components/money/money";
import { weekdayDateLabel } from "@/lib/format/date";
import {
  IMPULSE_REASON_LABELS,
  IMPULSE_RECENT_EMPTY,
  type ImpulseReason,
  impulseMarkedSummary,
} from "@/lib/impulse/copy";
import type { ImpulseRecentItem } from "@/server/domain/impulse";
import { ImpulseMarkToggle } from "./impulse-mark-toggle";
import {
  EASE_ENTER,
  LIST_ENTER_MS,
  LIST_RISE_PX,
  LIST_STAGGER_MAX,
  LIST_STAGGER_MS,
  MARK_DIM_MS,
  REDUCED_FADE_MS,
  staggerDelay,
} from "./motion";

const REASON_ICONS: Record<ImpulseReason, typeof MoonStar> = {
  late: MoonStar,
  streak: Layers,
};

/**
 * "Últimos 30 dias" of Quando você gasta: the small expenses late at night or
 * in a streak, newest first, each with "Foi impulso" / "Não foi". A row
 * marked "Não foi" dims (it is out of the patterns). Staggered entrance as
 * the sleep's history; reduced motion: one quick fade.
 */
export function ImpulseRecentList({
  items,
  markedImpulse,
  labelledBy,
}: {
  items: ImpulseRecentItem[];
  /** Expenses of the last 90 days marked "Foi impulso". */
  markedImpulse: number;
  labelledBy: string;
}) {
  const reduce = useReducedMotion();
  return (
    <div className="flex flex-col gap-3">
      {markedImpulse > 0 ? (
        <p className="text-callout text-fg-2">
          {impulseMarkedSummary(markedImpulse)}
        </p>
      ) : null}
      {items.length === 0 ? (
        <p className="rounded-2xl bg-surface px-4 py-5 text-callout text-pretty text-fg-2 shadow-card">
          {IMPULSE_RECENT_EMPTY}
        </p>
      ) : (
        <ul
          aria-labelledby={labelledBy}
          className="overflow-hidden rounded-2xl bg-surface shadow-card [&>li+li]:border-t [&>li+li]:border-border"
        >
          {items.map((item, index) => (
            <m.li
              key={item.id}
              initial={{ opacity: 0, y: LIST_RISE_PX }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                reduce
                  ? { duration: REDUCED_FADE_MS / 1000, y: { duration: 0 } }
                  : {
                      duration: LIST_ENTER_MS / 1000,
                      ease: EASE_ENTER,
                      delay: staggerDelay(
                        index,
                        LIST_STAGGER_MS,
                        LIST_STAGGER_MAX,
                      ),
                    }
              }
            >
              <ImpulseRow item={item} reduce={reduce === true} />
            </m.li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ImpulseRow({
  item,
  reduce,
}: {
  item: ImpulseRecentItem;
  reduce: boolean;
}) {
  const [mark, setMark] = useState(item.mark);
  const [saved, setSaved] = useState(item.mark);
  if (item.mark !== saved) {
    setSaved(item.mark);
    setMark(item.mark);
  }
  const dim = mark === false ? 0.8 : 1;
  return (
    <div className="flex flex-col gap-2 px-4 py-3">
      <div className="flex items-start gap-3">
        {/* Only the icon and the description dim: captions and chips keep
            their contrast. */}
        <m.span
          className="shrink-0"
          initial={false}
          animate={{ opacity: dim }}
          transition={{ duration: reduce ? 0 : MARK_DIM_MS / 1000 }}
        >
          <CategoryIcon
            icon={item.categoryIcon ?? "receipt"}
            color={item.categoryColor ?? "neutral"}
          />
        </m.span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <m.span
              className="min-w-0 max-w-full break-words text-body font-semibold text-fg"
              initial={false}
              animate={{ opacity: dim }}
              transition={{ duration: reduce ? 0 : MARK_DIM_MS / 1000 }}
            >
              {item.description}
            </m.span>
            <span className="text-fg">
              <Money
                cents={item.cents}
                variant="callout"
                tone="neutral"
                sign="never"
              />
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-caption text-fg-2 tabular-nums">
              {weekdayDateLabel(item.day)} · {item.time}
            </span>
            {item.reasons.map((reason) => {
              const Icon = REASON_ICONS[reason];
              return (
                <span
                  key={reason}
                  className="inline-flex max-w-full items-center gap-1 rounded-chip bg-surface-2 px-2 py-0.5 text-caption text-fg-2"
                >
                  <Icon aria-hidden="true" className="size-3.5" />
                  {IMPULSE_REASON_LABELS[reason]}
                </span>
              );
            })}
          </div>
        </div>
      </div>
      <div className="pl-[calc(var(--row-icon)+0.75rem)]">
        <ImpulseMarkToggle
          transactionId={item.id}
          mark={item.mark}
          onChange={setMark}
        />
      </div>
    </div>
  );
}
