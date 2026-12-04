"use client";

import { usePathname } from "next/navigation";
import { activeHrefOf } from "@/components/app/active-href";
import {
  type SegmentedLink,
  SegmentedLinks,
} from "@/components/ui/segmented-control";

type RouteTabsProps = {
  items: SegmentedLink[];
  ariaLabel: string;
  fit?: "equal" | "content";
  className?: string;
};

/**
 * SegmentedLinks that finds the active item from the pathname (the longest href that
 * is the path or a parent of it). Meant for a section layout, where it persists across
 * pages and the thumb slides. usePathname can suspend under dynamic params, so
 * wrap it in <Suspense> with `<SegmentedLinks activeHref={null} />` as the
 * fallback.
 */
export function RouteTabs({
  items,
  ariaLabel,
  fit,
  className,
}: RouteTabsProps) {
  const active = activeHrefOf(items, usePathname());
  return (
    <SegmentedLinks
      items={items}
      activeHref={active}
      ariaLabel={ariaLabel}
      fit={fit}
      className={className}
    />
  );
}
