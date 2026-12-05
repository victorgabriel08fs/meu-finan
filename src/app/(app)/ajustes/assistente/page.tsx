import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import {
  type AssistantConsentStatus,
  AssistantPrivacyPanel,
} from "@/components/assistant/assistant-privacy-panel";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { localDayOf } from "@/lib/format/datetime";
import {
  hasActiveAssistantConsent,
  needsAssistantConsent,
} from "@/lib/legal/assistant-consent";
import { getAssistantAccess } from "@/server/assistant-gate";
import { requireUser } from "@/server/dal";
import {
  assistantDataCounts,
  hasAssistantData,
} from "@/server/domain/assistant-consent";
import { getUserContext } from "@/server/domain/context";

// Static: the title reaches the browser's history (not analytics: filtered).
export const metadata: Metadata = { title: "Autorização do Assistente" };

/**
 * Ajustes › Assistente: the consent of the Assistente, what of it is kept
 * and the revocation that erases it. Open with the flag, with an active
 * consent or with records kept (the flag off never takes away revoking);
 * otherwise the page does not exist.
 */
export default function AjustesAssistentePage() {
  return (
    <div className="flex flex-col gap-7">
      <Suspense fallback={<PrivacySkeleton />}>
        <Privacy />
      </Suspense>
    </div>
  );
}

async function Privacy() {
  const user = await requireUser();
  const [access, counts, ctx] = await Promise.all([
    getAssistantAccess(user.id),
    assistantDataCounts(user.id),
    getUserContext(user.id),
  ]);
  const { consent } = access;
  const active = hasActiveAssistantConsent(consent);
  if (!access.flag && !active && !hasAssistantData(counts)) notFound();
  const status: AssistantConsentStatus =
    consent && active
      ? {
          kind: "active",
          grantedDay: localDayOf(consent.grantedAt, ctx.timeZone),
          version: consent.version,
          outdated: needsAssistantConsent(consent),
        }
      : {
          kind: "none",
          revokedDay: consent?.revokedAt
            ? localDayOf(consent.revokedAt, ctx.timeZone)
            : null,
        };
  return (
    <>
      <PageHeader
        title="Autorização do Assistente"
        back={{ href: "/ajustes", label: "Ajustes" }}
      />
      <AssistantPrivacyPanel
        status={status}
        counts={counts}
        flag={access.flag}
      />
    </>
  );
}

/** Blocks only, no words: it also shows to people who will get the 404. */
function PrivacySkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-7">
      <div className="flex flex-col pt-[env(safe-area-inset-top)]">
        <div className="flex h-13 items-center">
          <Skeleton className="h-6 w-20 rounded-chip" />
        </div>
        <Skeleton className="h-8.5 w-64 rounded-chip" />
      </div>
      <Skeleton className="h-24 rounded-card" />
      <Skeleton className="h-80 rounded-2xl" />
      <Skeleton className="h-13 rounded-control" />
    </LoadingRegion>
  );
}
