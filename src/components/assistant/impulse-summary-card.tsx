import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import {
  IMPULSE_SUMMARY_EMPTY,
  IMPULSE_TITLE,
  impulsePatternParts,
} from "@/lib/impulse/copy";
import type { ImpulsePatternItem } from "@/server/domain/impulse";
import { ImpulseGlyph } from "./impulse-patterns-card";
import { PatternRow } from "./pattern-item";

/** "Quando você gasta" on the Humor tab: the strongest pattern and the way in. */
export function ImpulseSummaryCard({
  patterns,
}: {
  patterns: ImpulsePatternItem[];
}) {
  const [first] = patterns;
  return (
    <Card
      role="region"
      aria-labelledby="humor-gatilhos"
      className="flex flex-col gap-3"
    >
      <CardHeader className="mb-0">
        <CardTitle id="humor-gatilhos">{IMPULSE_TITLE}</CardTitle>
      </CardHeader>
      {first ? (
        <ul className="-my-3 flex flex-col">
          <PatternRow
            id={first.id}
            parts={impulsePatternParts(first)}
            glyph={<ImpulseGlyph pattern={first} />}
            index={0}
          />
        </ul>
      ) : (
        <p className="text-callout text-pretty text-fg-2">
          {IMPULSE_SUMMARY_EMPTY}
        </p>
      )}
      <Link
        href="/assistente/gatilhos"
        className="-ml-1 inline-flex min-h-11 items-center gap-1 self-start rounded-control px-1 text-callout font-semibold text-primary"
      >
        Ver quando você gasta
        <ChevronRight aria-hidden="true" className="size-4" />
      </Link>
    </Card>
  );
}
