import type { ReactNode } from "react";

/**
 * Unlocking after the idle lock (doc 02 §6.1, Desbloquear): a centred column
 * (no card on the phone, a card from `sm`), without the app's navigation. Outside the (app) group on
 * purpose: its loaders call requireUser(), which would send a locked session
 * back here in a loop. The device keeps its own theme (a locked session reads
 * nothing of the account).
 */
export default function UnlockLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center bg-bg px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:justify-center">
      <div className="flex w-full max-w-[440px] flex-1 flex-col sm:flex-none">
        {children}
      </div>
    </main>
  );
}
