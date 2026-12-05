"use client";

import { ChevronRight } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { CategoryIcon } from "@/components/finance/category-icon";
import { Money } from "@/components/money/money";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import type { BudgetStatus } from "@/lib/finance/budget";
import { cn } from "@/lib/utils";
import { budgetUseLabel, changeLabel } from "@/lib/weekly-review/labels";
import type { WeekPhase } from "@/lib/weekly-review/week";
import type { WeeklyReview } from "@/server/domain/weekly-review";
import {
  CELEBRATE_PULSE_MS,
  EASE_ENTER,
  EASE_STANDARD,
  PROGRESS_GROW_MS,
  REDUCED_FADE_MS,
} from "./motion";

const FILL: Record<BudgetStatus, string> = {
  on_track: "bg-primary",
  scheduled: "bg-primary",
  ahead: "bg-warning-fill",
  over: "bg-danger-fill",
};

const ITEMS_SHOWN = 3;

const linkClass =
  "-mx-1 inline-flex min-h-11 items-center gap-0.5 rounded-control px-1 text-callout font-semibold text-primary";

/** A budget bar that grows from 0 (scaleX); over 100% it stays full. */
function WeekBar({
  spent,
  budget,
  status,
  marker,
  label,
  className,
}: {
  spent: number;
  budget: number;
  status: BudgetStatus;
  /** Share of the week lived (the "today" marker), current week only. */
  marker?: number;
  label?: string;
  className?: string;
}) {
  const reduce = useReducedMotion() === true;
  const [grown, setGrown] = useState(false);
  const ratio = budget > 0 ? Math.min(Math.max(spent / budget, 0), 1) : 0;
  const over = status === "over";
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={budget}
      aria-valuenow={Math.min(Math.max(spent, 0), budget)}
      aria-valuetext={budgetUseLabel(spent, budget)}
      className={cn("relative h-2 w-full rounded-full bg-surface-2", className)}
    >
      <div className="absolute inset-0 overflow-hidden rounded-full">
        <m.div
          className={cn(
            "h-full origin-left rounded-full transition-colors",
            FILL[status],
          )}
          initial={{ scaleX: 0, opacity: 1 }}
          animate={
            over && grown && !reduce
              ? { scaleX: ratio, opacity: [1, 0.55, 1] }
              : { scaleX: ratio, opacity: 1 }
          }
          transition={
            reduce
              ? { duration: 0 }
              : grown
                ? { duration: CELEBRATE_PULSE_MS / 1000, ease: EASE_STANDARD }
                : { duration: PROGRESS_GROW_MS / 1000, ease: EASE_ENTER }
          }
          onAnimationComplete={() => setGrown(true)}
        />
      </div>
      {marker === undefined ? null : (
        <m.span
          aria-hidden="true"
          className="absolute top-1/2 h-3.5 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg-3 ring-2 ring-surface"
          style={{ left: `${Math.min(Math.max(marker, 0), 1) * 100}%` }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{
            duration: REDUCED_FADE_MS / 1000,
            delay: reduce ? 0 : PROGRESS_GROW_MS / 1000,
          }}
        />
      )}
    </div>
  );
}

/**
 * "Gastos" of the week: what was paid, the change from the week before (a
 * past week without a budget), and the week's share of the monthly budgets
 * with the first categories. Amounts go through Money (privacy mode).
 */
export function WeekSpendingCard({
  spending,
  phase,
  elapsed,
}: {
  spending: WeeklyReview["spending"];
  phase: WeekPhase;
  elapsed: number;
}) {
  const { budget } = spending;
  const showChange = phase === "past" && spending.previousSpentCents > 0;
  return (
    <Card
      role="region"
      aria-labelledby="semana-gastos"
      className="flex flex-col gap-3"
    >
      <CardHeader className="mb-0">
        <CardTitle id="semana-gastos">Gastos</CardTitle>
      </CardHeader>
      {spending.spentCents === 0 && !budget ? (
        <p className="text-body text-fg-2">Nenhum gasto pago nesta semana.</p>
      ) : (
        <div className="flex flex-col">
          <p className="text-caption text-fg-2">Gastos pagos na semana</p>
          <Money
            cents={spending.spentCents}
            variant="title"
            tone="neutral"
            sign="never"
          />
          {showChange ? (
            <p className="text-caption text-fg-2">
              {changeLabel(
                (spending.spentCents - spending.previousSpentCents) /
                  spending.previousSpentCents,
              )}
            </p>
          ) : null}
        </div>
      )}
      {budget ? (
        <>
          <div className="flex flex-col gap-1.5">
            <WeekBar
              spent={budget.total.spentCents}
              budget={budget.total.budgetCents}
              status={budget.total.pace.status}
              marker={phase === "current" ? elapsed / 7 : undefined}
              label="Orçamento da semana"
            />
            <p className="text-caption text-fg-2">
              <Money
                cents={budget.total.spentCents}
                variant="caption"
                tone="neutral"
                sign="never"
              />
              {" de "}
              <Money
                cents={budget.total.budgetCents}
                variant="caption"
                tone="neutral"
                sign="never"
              />
            </p>
          </div>
          <ul className="flex flex-col gap-3">
            {budget.items.slice(0, ITEMS_SHOWN).map((item) => (
              <li key={item.categoryId} className="flex items-center gap-3">
                <CategoryIcon icon={item.icon} color={item.color} size="sm" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="min-w-0 truncate text-callout text-fg">
                      {item.name}
                    </span>
                    <span className="text-caption text-fg-2">
                      <Money
                        cents={item.spentCents}
                        variant="caption"
                        tone="neutral"
                        sign="never"
                      />
                      {" de "}
                      <Money
                        cents={item.budgetCents}
                        variant="caption"
                        tone="neutral"
                        sign="never"
                      />
                    </span>
                  </div>
                  <WeekBar
                    spent={item.spentCents}
                    budget={item.budgetCents}
                    status={item.pace.status}
                    label={item.name}
                    className="h-1.5"
                  />
                </div>
              </li>
            ))}
          </ul>
          {spending.unbudgetedCents > 0 ? (
            <p className="text-caption text-fg-3">
              {"Fora do orçamento: "}
              <Money
                cents={spending.unbudgetedCents}
                variant="caption"
                tone="neutral"
                sign="never"
              />
            </p>
          ) : null}
          <div className="flex flex-wrap gap-x-4">
            <Link
              href={`/planejar/orcamentos?mes=${spending.month}`}
              className={linkClass}
            >
              Ver orçamentos
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
            <Link
              href={`/relatorios/calendario?mes=${spending.month}`}
              className={linkClass}
            >
              Ver no calendário
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </>
      ) : (
        <div className="flex flex-col">
          <p className="text-caption text-fg-2">
            Sem orçamento para estes dias.
          </p>
          <Link
            href={`/planejar/orcamentos?mes=${spending.month}`}
            className={cn(linkClass, "self-start")}
          >
            Criar orçamento
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      )}
    </Card>
  );
}
