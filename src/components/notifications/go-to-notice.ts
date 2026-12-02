/** How long the spot a notice points at stays outlined. */
export const NOTICE_HIGHLIGHT_MS = 1600;

/**
 * Goes where a tapped notice points. Another page is pushed; the page the
 * person is on (the Início, where the bell lives on the phone) cannot be
 * pushed again (nothing would happen), so the spot named by the hash is
 * scrolled into view and outlined for a moment instead.
 */
export function goToNotice(href: string, push: (href: string) => void) {
  const url = new URL(href, window.location.href);
  const samePage =
    url.pathname === window.location.pathname &&
    url.search === window.location.search;
  if (!samePage) {
    push(href);
    return;
  }
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const behavior: ScrollBehavior = calm ? "auto" : "smooth";
  const id = decodeURIComponent(url.hash.slice(1));
  const target = id ? document.getElementById(id) : null;
  if (!target) {
    window.scrollTo({ top: 0, behavior });
    return;
  }
  target.scrollIntoView({ block: "nearest", behavior });
  target.dataset.highlight = "";
  window.setTimeout(() => {
    delete target.dataset.highlight;
  }, NOTICE_HIGHLIGHT_MS);
}
