"use client";

import { LogIn } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { signOutTo } from "@/components/auth/sign-out";
import { Button } from "@/components/ui/button";
import { SheetContent } from "@/components/ui/sheet";
import { RECENT_SIGN_IN_MINUTES } from "@/lib/security/recent-sign-in";

const DEFAULT_DESCRIPTION = `Por segurança, exportar ou excluir os seus dados pede um login feito há menos de ${RECENT_SIGN_IN_MINUTES} minutos.`;

/**
 * "Entre de novo para continuar": exporting or deleting all the data needs a
 * sign-in made in the last few minutes (src/lib/security/recent-sign-in.ts).
 * Signing out and in again, instead of asking for the password here, keeps
 * a passkey of another account on the same device from switching people.
 * Creating the unlock PIN without the current one uses it too, with its own
 * sentence and way back.
 */
export function RecentSignInContent({
  swap = false,
  onCancel,
  description = DEFAULT_DESCRIPTION,
  returnTo = "/ajustes",
}: {
  swap?: boolean;
  onCancel: () => void;
  description?: string;
  /** Where to come back after signing in again (a same-origin path). */
  returnTo?: string;
}) {
  const [pending, setPending] = useState(false);

  async function signInAgain() {
    setPending(true);
    if (await signOutTo(`/entrar?voltar=${encodeURIComponent(returnTo)}`)) {
      return;
    }
    toast.error("Não foi possível sair. Tente de novo.");
    setPending(false);
  }

  return (
    <SheetContent
      swap={swap}
      title="Entre de novo para continuar"
      description={description}
      footer={
        <>
          <Button
            size="lg"
            className="w-full"
            loading={pending}
            onClick={signInAgain}
          >
            <LogIn aria-hidden="true" />
            Sair e entrar de novo
          </Button>
          <Button
            variant="secondary"
            size="lg"
            className="w-full"
            onClick={onCancel}
          >
            Cancelar
          </Button>
        </>
      }
    />
  );
}
