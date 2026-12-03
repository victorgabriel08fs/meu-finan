"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  type IdleLockMinutes,
  idleLockLabel,
  isIdleLockMinutes,
} from "@/lib/security/idle-lock";
import { setIdleLockMinutesAction } from "@/server/actions/session-lock";

const OPTIONS: { value: `${IdleLockMinutes}`; label: string }[] = [
  { value: "5", label: "5 min" },
  { value: "15", label: "15 min" },
  { value: "30", label: "30 min" },
  { value: "60", label: "1 hora" },
];

export const SAVE_ERROR = "Não foi possível salvar. Tente de novo.";

/**
 * "Bloqueio automático" (doc 02 §6.14), only with the flag
 * bloqueio_inatividade: after how long without use the app asks for the
 * passkey or the password again, on every device of the person. Saved on
 * every tap; if it is not saved, the choice goes back to the last saved one.
 */
export function IdleLockCard({
  initial,
  googleLinked,
}: {
  initial: IdleLockMinutes;
  /** The account linked Google, which also unlocks (the note says so). */
  googleLinked: boolean;
}) {
  const [minutes, setMinutes] = useState(initial);
  const saved = useRef(initial);
  const latest = useRef(0);

  async function change(next: IdleLockMinutes) {
    setMinutes(next);
    const attempt = ++latest.current;
    const fail = (message: string) => {
      if (attempt !== latest.current) return;
      setMinutes(saved.current);
      toast.error(message === NETWORK_ERROR ? SAVE_ERROR : message, {
        action: { label: "Tentar de novo", onClick: () => void change(next) },
      });
    };
    try {
      const message = actionErrorMessage(
        await setIdleLockMinutesAction({ minutes: next }),
      );
      if (message) {
        fail(message);
        return;
      }
      saved.current = next;
      if (attempt === latest.current) {
        toast.success(`Bloqueio depois de ${idleLockLabel(next)} sem uso.`);
      }
    } catch {
      fail(SAVE_ERROR);
    }
  }

  return (
    <Card data-tip="bloqueio-automatico">
      <CardHeader>
        <CardTitle>Bloqueio automático</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-[14px] text-fg-2 leading-5">
          Pede passkey ou senha quando o Prumo fica sem uso. Vale para todos os
          seus aparelhos.
        </p>
        <div className="flex flex-col gap-2">
          <span className="text-caption text-fg-2">Bloquear depois de</span>
          <SegmentedControl
            ariaLabel="Bloquear depois de"
            options={OPTIONS}
            value={String(minutes)}
            onValueChange={(value) => {
              const next = Number(value);
              if (isIdleLockMinutes(next) && next !== minutes)
                void change(next);
            }}
          />
        </div>
        {googleLinked ? (
          <p className="text-caption text-fg-3">
            Com o Google vinculado, quem estiver com seu aparelho e a sua conta
            Google aberta nele também consegue entrar.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
