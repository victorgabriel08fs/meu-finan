import {
  Battery,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Zap,
} from "lucide-react";
import type { SleepLevel } from "@/lib/sleep/rules";
import { cn } from "@/lib/utils";
import type { LevelIcon } from "./level-picker";

const BAR_HEIGHTS = [4, 7, 10, 13, 16];

/**
 * Five growing bars, `level` of them filled (the quality of a night).
 * Decorative: the visible label names the level. `strokeWidth` is accepted
 * for the LevelPicker and ignored.
 */
export function LevelBars({
  level,
  className,
}: {
  level: SleepLevel;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={cn("size-5", className)}
    >
      {BAR_HEIGHTS.map((height, index) => (
        <rect
          key={height}
          x={1 + index * 3.8}
          y={18 - height}
          width={2.6}
          height={height}
          rx={1}
          className={cn(
            "fill-current",
            index < level ? undefined : "opacity-25",
          )}
        />
      ))}
    </svg>
  );
}

function bars(level: SleepLevel): LevelIcon {
  function Bars(props: { className?: string; strokeWidth?: number }) {
    return <LevelBars level={level} {...props} />;
  }
  return Bars;
}

/** No colour judges a night: only how many bars are filled. */
export const SLEEP_QUALITY_ICONS: Record<SleepLevel, LevelIcon> = {
  1: bars(1),
  2: bars(2),
  3: bars(3),
  4: bars(4),
  5: bars(5),
};

export const ENERGY_ICONS: Record<SleepLevel, LevelIcon> = {
  1: Battery,
  2: BatteryLow,
  3: BatteryMedium,
  4: BatteryFull,
  5: Zap,
};

export { moodDayLabel as sleepDayLabel } from "./mood-levels-ui";
