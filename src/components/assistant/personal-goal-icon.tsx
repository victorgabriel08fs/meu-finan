import {
  CATEGORY_FILL_CLASSES,
  CATEGORY_ICON_SIZES,
  type CategoryColor,
} from "@/components/finance/category-icon";
import { AREA_META, type PersonalGoalArea } from "@/lib/personal-goals/rules";
import { cn } from "@/lib/utils";
import { AREA_ICONS } from "./personal-goal-areas-ui";

/**
 * A personal goal's icon: its area's glyph on the area's `cat-N` colour,
 * with the box and classes of HabitIcon. Neutral (surface-2, text-2) for an
 * archived goal. Decorative: the text next to it names the goal.
 */
export function PersonalGoalIcon({
  area,
  size = "md",
  neutral = false,
  className,
}: {
  area: PersonalGoalArea;
  /** sm 28px · md 40px · lg 56px. */
  size?: keyof typeof CATEGORY_ICON_SIZES;
  neutral?: boolean;
  className?: string;
}) {
  const Icon = AREA_ICONS[area];
  const fill = neutral
    ? CATEGORY_FILL_CLASSES.neutral
    : (CATEGORY_FILL_CLASSES[AREA_META[area].color as CategoryColor] ??
      CATEGORY_FILL_CLASSES.neutral);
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
