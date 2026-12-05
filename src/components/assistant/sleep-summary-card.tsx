import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import type { SleepGlance as Glance } from "@/server/domain/sleep";
import { SleepGlance } from "./sleep-glance";

/** "Sono e energia" on the Humor tab: the last 7 days and the way in. */
export function SleepSummaryCard({ glance }: { glance: Glance }) {
  const empty = glance.recorded === 0;
  return (
    <Card
      role="region"
      aria-labelledby="humor-sono"
      className="flex flex-col gap-3"
    >
      <CardHeader className="mb-0">
        <CardTitle id="humor-sono">Sono e energia</CardTitle>
      </CardHeader>
      {empty ? (
        <p className="text-callout text-pretty text-fg-2">
          Registre como foi a noite e a sua energia. Com alguns dias, mostramos
          como isso anda junto com o humor e os gastos.
        </p>
      ) : (
        <SleepGlance glance={glance} compact />
      )}
      <Link
        href="/assistente/sono"
        className="-ml-1 inline-flex min-h-11 items-center gap-1 self-start rounded-control px-1 text-callout font-semibold text-primary"
      >
        {empty ? "Registrar a noite" : "Ver sono e energia"}
        <ChevronRight aria-hidden="true" className="size-4" />
      </Link>
    </Card>
  );
}
