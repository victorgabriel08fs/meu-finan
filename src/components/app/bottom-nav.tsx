"use client";

import { m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type MouseEvent, type ReactNode, Suspense } from "react";
import { toast } from "sonner";
import { useFlag } from "@/components/flags/flags-provider";
import { cn } from "@/lib/utils";
import { AddFab } from "./add-fab";
import { isNavActive, type NavItem, primaryTabs } from "./nav-items";

const SELECTION_SPRING = {
  type: "spring",
  stiffness: 500,
  damping: 38,
} as const;

type BottomNavProps = {
  /** The centre "+" slot; defaults to a placeholder until quick-add exists. */
  addButton?: ReactNode;
};

/**
 * Phone and tablet tab bar (doc 02 §4.2): five equal slots, 24px icons with
 * labels (icon only when large text leaves the bar under 21.5rem), a --primary-soft pill that slides to the active tab,
 * and the "+" in the centre. Translucent, never hides on scroll, hidden on lg
 * (the sidebar takes over). The third tab is Planejar, or the Assistente with
 * `assistente_pessoal`; the flags stream in after the static shell, so its slot
 * stays empty (same box, no shift) until they arrive: never the wrong tab.
 * Reads the pathname, so render it inside
 * <Suspense> with <BottomNavView pathname={null} /> as the fallback.
 */
export function BottomNav({ addButton }: BottomNavProps) {
  return <BottomNavView pathname={usePathname()} addButton={addButton} />;
}

export function BottomNavView({
  pathname,
  addButton,
}: BottomNavProps & { pathname: string | null }) {
  const reduceMotion = useReducedMotion();
  const [home, statement, , reports] = primaryTabs(false);
  return (
    <nav
      aria-label="Navegação principal"
      data-slot="tab-bar"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="@container mx-auto grid h-(--tab-bar-h) max-w-lg grid-cols-5 items-center px-1">
        <BottomTab
          item={home}
          pathname={pathname}
          reduceMotion={reduceMotion}
        />
        <BottomTab
          item={statement}
          pathname={pathname}
          reduceMotion={reduceMotion}
        />
        <li className="flex items-center justify-center">
          {addButton ?? <PlaceholderAddButton />}
        </li>
        <Suspense fallback={<TabSlotPlaceholder />}>
          <ThirdTab pathname={pathname} reduceMotion={reduceMotion} />
        </Suspense>
        <BottomTab
          item={reports}
          pathname={pathname}
          reduceMotion={reduceMotion}
        />
      </ul>
    </nav>
  );
}

function PlaceholderAddButton() {
  return <AddFab onClick={() => toast("Em breve: registrar lançamentos")} />;
}

function ThirdTab({
  pathname,
  reduceMotion,
}: {
  pathname: string | null;
  reduceMotion: boolean | null;
}) {
  const assistant = useFlag("assistente_pessoal");
  return (
    <BottomTab
      item={primaryTabs(assistant)[2]}
      pathname={pathname}
      reduceMotion={reduceMotion}
    />
  );
}

function TabSlotPlaceholder() {
  return (
    <li aria-hidden="true" className="flex min-w-0">
      <span className="h-(--tab-bar-h) w-full" />
    </li>
  );
}

function BottomTab({
  item,
  pathname,
  reduceMotion,
}: {
  item: NavItem;
  pathname: string | null;
  reduceMotion: boolean | null;
}) {
  const active = isNavActive(pathname, item.match);
  const Icon = item.icon;

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    // Tapping the tab you are on scrolls back to the top (§4.2).
    if (pathname !== item.href) return;
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }

  return (
    <li className="flex min-w-0">
      <Link
        href={item.href}
        onClick={onClick}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex h-(--tab-bar-h) w-full min-w-0 flex-col items-center justify-center gap-1 rounded-control text-micro transition-colors duration-150",
          active ? "text-primary" : "text-fg-3 hover:text-fg-2",
        )}
      >
        <span className="relative flex h-[min(1.875rem,36px)] w-[min(3.5rem,100%)] items-center justify-center">
          {active ? (
            <m.span
              layoutId="bottom-nav-pill"
              transition={SELECTION_SPRING}
              className="absolute inset-0 rounded-full bg-primary-soft"
            />
          ) : null}
          <Icon
            aria-hidden="true"
            className="relative size-(--tab-icon)"
            strokeWidth={1.75}
          />
        </span>
        {/* Under 21.5rem of bar the label no longer fits beside large text: the
            icon stays alone and the name is only read aloud (§4.2). */}
        <span className="px-0.5 text-center text-balance @max-[21.5rem]:sr-only">
          {item.label}
        </span>
      </Link>
    </li>
  );
}
