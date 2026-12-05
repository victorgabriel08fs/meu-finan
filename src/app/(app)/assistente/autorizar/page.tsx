import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import { ConsentForm } from "@/components/assistant/consent-form";
import { ConsentPoints } from "@/components/assistant/consent-points";
import { PrivacyContact } from "@/components/legal/privacy-contact";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import {
  hasActiveAssistantConsent,
  needsAssistantConsent,
} from "@/lib/legal/assistant-consent";
import { LEGAL_CONTROLLER } from "@/lib/legal/version";
import { getAssistantAccess } from "@/server/assistant-gate";
import { requireUser } from "@/server/dal";

// Static: the title reaches the browser's history and third-party analytics.
export const metadata: Metadata = { title: "Assistente" };

const LINK = "text-fg underline underline-offset-2 hover:text-primary";

/**
 * The Assistente's own consent (LGPD art. 11, I), where every page of the
 * area sends anyone without a current one: what is kept, how it is used,
 * who answers for it and the highlighted box. No flag → 404; already
 * authorized → the Resumo.
 */
export default function AutorizarPage() {
  return (
    <div className="mx-auto flex w-full max-w-prose flex-col gap-5">
      <Suspense fallback={<ConsentSkeleton />}>
        <Consent />
      </Suspense>
    </div>
  );
}

async function Consent() {
  const user = await requireUser();
  const access = await getAssistantAccess(user.id);
  if (!access.flag) notFound();
  if (access.ready) redirect("/assistente");
  const { consent } = access;
  // Active but to an older text: say it changed (a revocation erased all).
  const previousVersion =
    hasActiveAssistantConsent(consent) && needsAssistantConsent(consent)
      ? (consent?.version ?? null)
      : null;
  return (
    <>
      <PageHeader title="Assistente" />
      <ConsentForm previousVersion={previousVersion}>
        <ConsentPoints />
        <p className="text-caption text-fg-3">
          Responsável pelos dados: {LEGAL_CONTROLLER}. Dúvidas:{" "}
          <PrivacyContact />. Mais detalhes na{" "}
          <a
            href="/privacidade"
            target="_blank"
            rel="noopener noreferrer"
            className={LINK}
          >
            Política de privacidade
            <span className="sr-only"> (abre em nova aba)</span>
          </a>
          .
        </p>
      </ConsentForm>
    </>
  );
}

/** Blocks only, no words: it also shows to people who will get the 404. */
function ConsentSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-5">
      <div className="flex flex-col pt-[env(safe-area-inset-top)]">
        <Skeleton className="mt-13 h-8.5 w-44 rounded-chip" />
      </div>
      <Skeleton className="size-20 rounded-full" />
      <Skeleton className="h-24 rounded-card" />
      <Skeleton className="h-24 rounded-card" />
      <Skeleton className="h-24 rounded-card" />
      <Skeleton className="h-20 rounded-card" />
      <Skeleton className="h-12 rounded-control" />
      <Skeleton className="h-12 rounded-control" />
    </LoadingRegion>
  );
}
