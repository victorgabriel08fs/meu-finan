"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { toast } from "sonner";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { streakLabel } from "@/lib/habits/labels";
import type { HabitFrequency } from "@/lib/habits/rules";
import { type HabitStats, habitStats } from "@/lib/habits/stats";
import { setHabitCheckAction } from "@/server/actions/habits";
import { moodDayLabel } from "./mood-levels-ui";

/** What a screen knows about a habit to mark it and recount it. */
export type CheckableHabit = {
  id: string;
  name: string;
  frequency: HabitFrequency;
  startsOn: string;
  checks: readonly string[];
};

type Change = { key: string; done: boolean };

type HabitChecks = {
  today: string;
  /** The habit's marks with the changes on the way applied. */
  checksOf: (habit: CheckableHabit) => string[];
  statsOf: (habit: CheckableHabit) => HabitStats;
  isBusy: (habitId: string, day: string) => boolean;
  setDone: (habit: CheckableHabit, day: string, done: boolean) => void;
};

const Context = createContext<HabitChecks | null>(null);

const keyOf = (habitId: string, day: string) => `${habitId}|${day}`;

/**
 * Marks of the habits on one screen: each change shows at once (useOptimistic)
 * and is undone by itself when the server refuses it, with a toast; the
 * server's refresh brings the truth. A tap on a (habit, day) still on the way
 * is ignored. One polite live region per screen says what changed (no toast
 * on success). Nothing is kept on the device.
 */
export function HabitChecksProvider({
  today,
  children,
}: {
  today: string;
  children: ReactNode;
}) {
  const [, startTransition] = useTransition();
  const [overrides, apply] = useOptimistic(
    new Map<string, boolean>(),
    (current: Map<string, boolean>, change: Change) =>
      new Map(current).set(change.key, change.done),
  );
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const busyRef = useRef(new Set<string>());
  const [message, setMessage] = useState("");

  const checksOf = useCallback(
    (habit: CheckableHabit) => {
      const days = new Set(habit.checks);
      for (const [key, done] of overrides) {
        const [habitId, day] = key.split("|");
        if (habitId !== habit.id) continue;
        if (done) days.add(day);
        else days.delete(day);
      }
      return [...days];
    },
    [overrides],
  );

  const statsOf = useCallback(
    (habit: CheckableHabit) =>
      habitStats({
        frequency: habit.frequency,
        startsOn: habit.startsOn,
        checks: checksOf(habit),
        today,
      }),
    [checksOf, today],
  );

  const setDone = useCallback(
    (habit: CheckableHabit, day: string, done: boolean) => {
      const key = keyOf(habit.id, day);
      if (busyRef.current.has(key)) return;
      busyRef.current.add(key);
      setBusy(new Set(busyRef.current));
      // Announced at once, with the streak as it will be.
      const after = new Set(checksOf(habit));
      if (done) after.add(day);
      else after.delete(day);
      const stats = habitStats({
        frequency: habit.frequency,
        startsOn: habit.startsOn,
        checks: [...after],
        today,
      });
      const when =
        day === today
          ? "hoje"
          : `em ${moodDayLabel(day, today, "").toLowerCase()}`;
      setMessage(
        done
          ? `${habit.name}: feito ${when}. ${streakLabel(stats.streak)}.`
          : `${habit.name}: desmarcado.`,
      );
      startTransition(async () => {
        apply({ key, done });
        let failure: string | null;
        try {
          failure = actionErrorMessage(
            await setHabitCheckAction({ habitId: habit.id, day, done }),
          );
        } catch {
          failure = NETWORK_ERROR;
        }
        busyRef.current.delete(key);
        setBusy(new Set(busyRef.current));
        if (failure) {
          toast(failure);
          setMessage("");
        }
      });
    },
    [apply, checksOf, today],
  );

  const value = useMemo<HabitChecks>(
    () => ({
      today,
      checksOf,
      statsOf,
      isBusy: (habitId, day) => busy.has(keyOf(habitId, day)),
      setDone,
    }),
    [today, checksOf, statsOf, busy, setDone],
  );

  return (
    <Context value={value}>
      {children}
      <p aria-live="polite" className="sr-only">
        {message}
      </p>
    </Context>
  );
}

export function useHabitChecks(): HabitChecks {
  const value = useContext(Context);
  if (!value) throw new Error("useHabitChecks needs a HabitChecksProvider");
  return value;
}
