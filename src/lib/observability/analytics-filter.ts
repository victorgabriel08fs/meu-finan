// Vercel Web Analytics filter: the Assistente (assistente_pessoal) is
// sensitive early access, so no visit to it (nor to its page in Ajustes) is
// counted. Pure, testable.

const PRIVATE_PREFIXES = ["/assistente", "/ajustes/assistente"];

function pathOf(url: string): string {
  try {
    return new URL(url, "https://x.invalid").pathname;
  } catch {
    return url;
  }
}

/** The event as is, or null when it is about a page that must not be counted. */
export function filterAnalyticsEvent<E extends { url: string }>(
  event: E,
): E | null {
  const path = pathOf(event.url);
  const hidden = PRIVATE_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
  return hidden ? null : event;
}
