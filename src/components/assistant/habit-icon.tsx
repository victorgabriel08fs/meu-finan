import { Circle } from "lucide-react";
import {
  CATEGORY_FILL_CLASSES,
  CATEGORY_ICON_SIZES,
  type CategoryColor,
} from "@/components/finance/category-icon";
import { isHabitIconName } from "@/lib/habits/rules";
import { cn } from "@/lib/utils";
import { HABIT_ICONS } from "./habit-icons-ui";

/**
 * A habit's icon: a glyph of the allow-list on its `cat-N` colour, with the
 * same classes as CategoryIcon. Decorative: the row text names the habit.
 */
export function HabitIcon({
  icon,
  color,
  size = "md",
  className,
}: {
  icon: string;
  color: string;
  /** sm 28px · md 40px · lg 56px. */
  size?: keyof typeof CATEGORY_ICON_SIZES;
  className?: string;
}) {
  const Icon = isHabitIconName(icon) ? HABIT_ICONS[icon] : Circle;
  const fill =
    CATEGORY_FILL_CLASSES[color as CategoryColor] ??
    CATEGORY_FILL_CLASSES.neutral;
  const metrics = CATEGORY_ICON_SIZES[size];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full",
        metrics.box,
        fill,
        className,
      )}
    >
      <Icon className={metrics.glyph} strokeWidth={metrics.stroke} />
    </span>
  );
}
