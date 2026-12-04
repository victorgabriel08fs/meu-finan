"use client";

import { m, useReducedMotion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { Button } from "@/components/ui/button";
import { monthHeading } from "@/lib/journal/labels";
import { moreJournalEntriesAction } from "@/server/actions/journal";
import type { JournalListItem } from "@/server/domain/journal";
import { JournalEntryRow } from "./journal-entry-row";
import {
  EASE_ENTER,
  LIST_ENTER_MS,
  LIST_RISE_PX,
  LIST_STAGGER_MAX,
  LIST_STAGGER_MS,
  REDUCED_FADE_MS,
  staggerDelay,
} from "./motion";

type Group = {
  month: string;
  items: { item: JournalListItem; index: number }[];
};

function groupByMonth(items: readonly JournalListItem[], batchStart: number) {
  const groups: Group[] = [];
  items.forEach((item, position) => {
    const month = item.day.slice(0, 7);
    const last = groups.at(-1);
    // Rows of the batch loaded last stagger from 0; the earlier ones are there.
    const entry = { item, index: position - batchStart };
    if (last?.month === month) last.items.push(entry);
    else groups.push({ month, items: [entry] });
  });
  return groups;
}

/**
 * "Páginas": the pages before today by month, newest first, with "Mostrar
 * páginas anteriores" while there are more. Only the rows of the new batch
 * come in.
 */
export function JournalList({
  today,
  items: initialItems,
  hasMore: initialHasMore,
}: {
  today: string;
  items: JournalListItem[];
  hasMore: boolean;
}) {
  const reduce = useReducedMotion();
  const [extra, setExtra] = useState<JournalListItem[]>([]);
  const [hasMoreExtra, setHasMoreExtra] = useState<boolean | null>(null);
  const [batchStart, setBatchStart] = useState(0);
  const [loading, setLoading] = useState(false);
  const seen = new Set(initialItems.map((item) => item.day));
  const items = [
    ...initialItems,
    ...extra.filter((item) => !seen.has(item.day)),
  ];
  const hasMore = hasMoreExtra ?? initialHasMore;

  async function more() {
    const last = items.at(-1);
    if (!last || loading) return;
    setLoading(true);
    try {
      const result = await moreJournalEntriesAction({ before: last.day });
      const failure = actionErrorMessage(result);
      if (failure || !result?.data) {
        toast(failure ?? NETWORK_ERROR);
      } else {
        const page = result.data;
        setBatchStart(items.length);
        setExtra((current) => [...current, ...page.items]);
        setHasMoreExtra(page.hasMore);
      }
    } catch {
      toast(NETWORK_ERROR);
    }
    setLoading(false);
  }

  return (
    <div className="flex flex-col gap-5">
      {groupByMonth(items, batchStart).map((group) => (
        <div key={group.month} className="flex flex-col gap-2">
          <m.h3
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{
              duration: (reduce ? REDUCED_FADE_MS : LIST_ENTER_MS) / 1000,
              delay: reduce
                ? 0
                : staggerDelay(
                    Math.max(0, group.items[0]?.index ?? 0),
                    LIST_STAGGER_MS,
                    LIST_STAGGER_MAX,
                  ),
            }}
            className="text-callout font-semibold text-fg-2"
          >
            {monthHeading(group.month)}
          </m.h3>
          <ul className="flex flex-col gap-2">
            {group.items.map(({ item, index }) => (
              <m.li
                key={item.day}
                initial={{ opacity: 0, y: LIST_RISE_PX }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduce
                    ? { duration: REDUCED_FADE_MS / 1000, y: { duration: 0 } }
                    : {
                        duration: LIST_ENTER_MS / 1000,
                        ease: EASE_ENTER,
                        delay: staggerDelay(
                          Math.max(0, index),
                          LIST_STAGGER_MS,
                          LIST_STAGGER_MAX,
                        ),
                      }
                }
              >
                <JournalEntryRow
                  day={item.day}
                  today={today}
                  mood={item.mood}
                  answered={item.answered}
                  excerpt={{ kind: "preview", text: item.preview }}
                />
              </m.li>
            ))}
          </ul>
        </div>
      ))}
      {hasMore ? (
        <Button
          variant="secondary"
          className="self-center"
          aria-busy={loading || undefined}
          onClick={() => void more()}
        >
          {loading ? "Carregando…" : "Mostrar páginas anteriores"}
        </Button>
      ) : null}
    </div>
  );
}
