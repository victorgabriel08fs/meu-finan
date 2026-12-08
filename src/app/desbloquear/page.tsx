import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import { UnlockPanel } from "@/components/lock/unlock-panel";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { socialSignInErrorMessage } from "@/lib/auth/social";
import { getUnlockState } from "@/server/dal";
import { safeRedirectPath } from "@/server/security/guards";
import { canUnlockWithGoogle } from "@/server/unlock-options";

export const metadata: Metadata = { title: "Desbloquear" };

/**
 * Where the DAL sends any page load with a session locked by the idle lock
 * (doc 01 §11.3): the PWA reopened, a notification, a shortcut, a new tab.
 * Signed out goes to /entrar; an active session goes back to `?voltar=`
 * (a same-origin path, never an auth page).
 */
export default function UnlockPage({
  searchParams,
}: PageProps<"/desbloquear">) {
  return (
    <>
      <div className="mb-8 flex items-center gap-3">
        <BrandMark />
        <span className="font-bold text-[17px] text-fg">Prumo</span>
      </div>
      <Suspense fallback={<UnlockSkeleton />}>
        <Unlock searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Unlock({
  searchParams,
}: {
  searchParams: PageProps<"/desbloquear">["searchParams"];
}) {
  const params = await searchParams;
  const returnTo = safeRedirectPath(
    typeof params.voltar === "string" ? params.voltar : null,
  );
  const state = await getUnlockState();
  if (state.status === "signed-out") {
    redirect(`/entrar?voltar=${encodeURIComponent(returnTo)}`);
  }
  if (state.status === "active") redirect(returnTo);
  const { user, minutes, hasPasskey, pin } = state;
  return (
    <UnlockPanel
      variant="page"
      userId={user.id}
      name={user.name}
      email={user.email}
      minutes={minutes}
      hasPasskey={hasPasskey}
      pin={pin}
      google={await canUnlockWithGoogle(user.id)}
      returnTo={returnTo}
      initialError={socialSignInErrorMessage(
        typeof params.error === "string" ? params.error : undefined,
      )}
    />
  );
}

function UnlockSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-6 rounded-card bg-surface p-6 shadow-card">
      <Skeleton className="size-14 rounded-full" />
      <Skeleton className="h-9 w-3/4 rounded-chip" />
      <Skeleton className="h-11 rounded-chip" />
      <Skeleton className="h-10 rounded-chip" />
      <Skeleton className="h-13 rounded-control" />
      <Skeleton className="h-13 rounded-control" />
    </LoadingRegion>
  );
}
