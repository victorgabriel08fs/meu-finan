import Link from "next/link";
import type { ReactNode } from "react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import type { HabitMood } from "@/lib/habits/mood-cross";
import { formatMoodAverage } from "@/lib/mood/levels";
import { MoodBar } from "./mood-bar";

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * "“{nome}” e o humor" (last 90 days): the average mood on the days done and
 * on the others, as a sentence and two bars on the 1–5 scale. Always says it
 * is what goes together, not what causes what.
 */
export function HabitMoodCard({
  name,
  mood,
  noMood,
}: {
  name: string;
  mood: HabitMood;
  /** No mood recorded at all in the window. */
  noMood: boolean;
}) {
  const titleId = "habito-humor";
  const withAverage = mood.with.average ?? 0;
  const withoutAverage = mood.without.average ?? 0;
  let body: ReactNode;
  if (mood.verdict === "insufficient") {
    const missing = [
      mood.missingWith > 0
        ? `${plural(mood.missingWith, "dia", "dias")} com o hábito`
        : null,
      mood.missingWithout > 0 ? `${mood.missingWithout} sem` : null,
    ].filter(Boolean);
    body = (
      <>
        <p className="text-body text-pretty text-fg">
          {`Com mais alguns dias de humor registrado, mostramos se “${name}” anda junto com ele.`}
        </p>
        {missing.length > 0 ? (
          <p className="text-callout text-fg-2">{`Faltam ${missing.join(" e ")}.`}</p>
        ) : null}
        {noMood ? (
          <Link
            href="/assistente"
            className="-mx-1 inline-flex min-h-11 items-center self-start rounded-control px-1 text-headline text-primary"
          >
            Registrar o humor
          </Link>
        ) : null}
      </>
    );
  } else if (mood.verdict === "similar") {
    body = (
      <p className="text-body text-pretty text-fg">
        {`Seu humor médio fica parecido com ou sem “${name}”: ${formatMoodAverage(withAverage)} e ${formatMoodAverage(withoutAverage)}.`}
      </p>
    );
  } else {
    body = (
      <>
        <p className="text-body text-pretty text-fg">
          Nos dias em que você fez “{name}”, seu humor médio foi{" "}
          <strong className="font-semibold">
            {formatMoodAverage(withAverage)}
          </strong>
          . Nos outros dias,{" "}
          <strong className="font-semibold">
            {formatMoodAverage(withoutAverage)}
          </strong>
          .
        </p>
        <div className="mt-1 flex flex-col gap-2">
          {[
            { label: `Com “${name}”`, value: withAverage },
            { label: "Nos outros dias", value: withoutAverage },
          ].map((row, index) => (
            <div
              key={row.label}
              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"
            >
              <span className="min-w-0 truncate text-caption text-fg-2">
                {row.label}
              </span>
              <span className="text-callout font-semibold text-fg tabular-nums">
                {formatMoodAverage(row.value)}
              </span>
              <div className="basis-full" aria-hidden="true">
                <MoodBar share={row.value / 5} index={index} />
              </div>
            </div>
          ))}
        </div>
        <p className="text-caption text-fg-3">
          Isso mostra o que anda junto nos seus registros, não o que causa o
          quê.
        </p>
      </>
    );
  }
  return (
    <Card
      role="region"
      aria-labelledby={titleId}
      className="flex flex-col gap-2"
    >
      <CardHeader className="mb-1">
        <CardTitle id={titleId}>{`“${name}” e o humor`}</CardTitle>
      </CardHeader>
      {body}
      <p className="text-caption text-fg-3">Últimos 90 dias.</p>
    </Card>
  );
}
