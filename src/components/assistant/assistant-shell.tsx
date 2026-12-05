import type { ReactNode } from "react";
import { PageHeader } from "@/components/app/page-header";
import { AssistantTabContent } from "@/components/assistant/assistant-tab-content";
import { AssistantTabs } from "@/components/assistant/assistant-tabs";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireAssistant } from "@/server/assistant-gate";

/**
 * Title and tabs of the Assistente. The flag and the consent are checked here,
 * before anything renders, so a person without the flag gets the 404 and one
 * without a current consent goes to /assistente/autorizar, never seeing the
 * title or the tabs (the prerendered layout shows only the skeleton). Each
 * page checks again: a layout does not rerun on client navigation.
 */
export async function AssistantShell({ children }: { children: ReactNode }) {
  await requireAssistant();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Assistente" />
      <AssistantTabs />
      <AssistantTabContent>{children}</AssistantTabContent>
    </div>
  );
}

/** Blocks only, no words: it also shows to people who will get the 404. */
export function AssistantShellSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-5">
      <div className="flex flex-col pt-[env(safe-area-inset-top)]">
        <Skeleton className="mt-13 h-8.5 w-44 rounded-chip" />
      </div>
      <Skeleton className="h-10 rounded-xl" />
      <Skeleton className="h-62 rounded-card" />
    </LoadingRegion>
  );
}
