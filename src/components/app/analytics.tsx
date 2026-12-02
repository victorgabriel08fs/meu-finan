"use client";

import { Analytics } from "@vercel/analytics/next";
import { filterAnalyticsEvent } from "@/lib/observability/analytics-filter";

/** Vercel Web Analytics without the Assistente's pages (analytics-filter). */
export function AppAnalytics() {
  return <Analytics beforeSend={filterAnalyticsEvent} />;
}
