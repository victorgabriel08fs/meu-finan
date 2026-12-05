import {
  ENERGY_LABELS,
  formatSleepAverage,
  nearestSleepLevel,
  SLEEP_QUALITY_LABELS,
} from "@/lib/sleep/rules";
import { cn } from "@/lib/utils";
import { sleepNightsLabel } from "@/lib/weekly-review/labels";
import type { SleepGlance as Glance } from "@/server/domain/sleep";

/**
 * "Últimos 7 dias": average sleep per night, the usual quality and energy
 * (the level nearest each average), side by side; one per row on a very
 * narrow screen. Only with at least one night recorded.
 */
export function SleepGlance({
  glance,
  compact = false,
}: {
  glance: Glance;
  compact?: boolean;
}) {
  const tiles = [
    {
      label: "Sono",
      value:
        glance.averageMinutes === null
          ? "–"
          : formatSleepAverage(glance.averageMinutes),
      caption: "por noite",
    },
    {
      label: "Qualidade",
      value:
        glance.averageQuality === null
          ? "–"
          : SLEEP_QUALITY_LABELS[nearestSleepLevel(glance.averageQuality)],
    },
    {
      label: "Energia",
      value:
        glance.averageEnergy === null
          ? "–"
          : ENERGY_LABELS[nearestSleepLevel(glance.averageEnergy)],
    },
  ];
  return (
    <div className="flex flex-col gap-2">
      <dl className="grid grid-cols-3 gap-2 max-[22rem]:grid-cols-1">
        {tiles.map((tile) => (
          <div
            key={tile.label}
            className={cn(
              "flex min-w-0 flex-col gap-0.5 rounded-control bg-surface-2",
              compact ? "px-2.5 py-2" : "px-3 py-2.5",
            )}
          >
            <dt className="truncate text-caption text-fg-2">{tile.label}</dt>
            <dd className="text-callout font-semibold text-balance text-fg tabular-nums [overflow-wrap:anywhere]">
              {tile.value}
              {tile.caption ? (
                <span className="block text-caption font-medium text-fg-3">
                  {tile.caption}
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-caption text-fg-3">
        {sleepNightsLabel(glance.recorded, glance.days)}
      </p>
    </div>
  );
}
