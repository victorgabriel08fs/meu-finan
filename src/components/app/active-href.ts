/**
 * The item whose href is the longest match of `pathname` (the path itself or
 * any path below it), so a section at `/x` stays inactive under `/x/y`.
 */
export function activeHrefOf(
  items: { href: string }[],
  pathname: string,
): string | null {
  let best: string | null = null;
  for (const { href } of items) {
    const matches = pathname === href || pathname.startsWith(`${href}/`);
    if (matches && (best === null || href.length > best.length)) best = href;
  }
  return best;
}
