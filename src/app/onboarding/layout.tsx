import { type ReactNode, Suspense } from "react";
import { ThemeAccount } from "@/components/app/theme-account";
import { IdleLockLoader } from "@/components/lock/idle-lock-loader";

/**
 * Onboarding (doc 02 §6.2): a centred column like the auth pages, without the
 * app's navigation. The page checks the session inside its own <Suspense>,
 * ThemeAccount brings the account's theme to a new device and IdleLockLoader
 * the idle lock's layer.
 */
export default function OnboardingLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center bg-bg px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="flex w-full max-w-[440px] flex-1 flex-col">
        {children}
      </div>
      <Suspense fallback={null}>
        <ThemeAccount />
      </Suspense>
      <Suspense fallback={null}>
        <IdleLockLoader />
      </Suspense>
    </main>
  );
}
