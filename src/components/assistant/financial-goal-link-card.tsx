import { ChevronRight, PiggyBank } from "lucide-react";
import Link from "next/link";
import { CategoryIcon } from "@/components/finance/category-icon";
import { Money } from "@/components/money/money";
import { Card } from "@/components/ui/card";
import type { FinancialLink } from "@/server/domain/personal-goals";

/**
 * "Meta financeira" on a personal goal's detail: how much the person saved
 * for the financial goal it points at, read-only. Amounts go through Money,
 * so the discreet mode hides them. No state: rendered on the server.
 */
export function FinancialGoalLinkCard({
  financial,
}: {
  financial: FinancialLink;
}) {
  const percent = Math.floor(
    Math.min(Math.max(financial.progress, 0), 1) * 100,
  );
  return (
    <Card
      role="region"
      aria-labelledby="meta-financeira-titulo"
      className="flex flex-col gap-3"
    >
      <h2
        id="meta-financeira-titulo"
        className="flex items-center gap-2 text-headline text-fg"
      >
        <PiggyBank aria-hidden="true" className="size-5 text-fg-2" />
        Meta financeira
      </h2>
      <div className="flex items-center gap-3">
        <CategoryIcon icon={financial.icon} color={financial.color} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-body font-semibold text-pretty break-words text-fg">
            {financial.name}
          </span>
          <span className="flex flex-wrap items-baseline gap-x-1 text-callout text-fg-2">
            <Money
              cents={financial.currentCents}
              variant="callout"
              tone="neutral"
              sign="never"
            />
            de
            <Money
              cents={financial.targetCents}
              variant="callout"
              tone="neutral"
              sign="never"
            />
          </span>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <div
          aria-hidden="true"
          className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-2"
        >
          <div
            className="h-full origin-left rounded-full bg-primary"
            style={{ transform: `scaleX(${percent / 100})` }}
          />
        </div>
        <span className="shrink-0 text-callout font-semibold text-fg tabular-nums">
          {`${percent}%`}
        </span>
      </div>
      {financial.archived ? (
        <p className="text-caption text-fg-2">Meta financeira arquivada</p>
      ) : (
        <Link
          href={`/planejar/metas/${financial.id}`}
          className="-my-1 inline-flex min-h-11 items-center gap-1 self-start rounded-control text-callout font-semibold text-primary"
        >
          Ver meta financeira
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      )}
    </Card>
  );
}
