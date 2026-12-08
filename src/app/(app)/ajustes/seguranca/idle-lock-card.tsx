"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { ChoiceChips } from "@/components/planning/form/pickers";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  IDLE_LOCK_CHOICES,
  IDLE_LOCK_OFF,
  type IdleLockChoice,
  idleLockChoiceLabel,
  idleLockLabel,
  isIdleLockChoice,
} from "@/lib/security/idle-lock";
import type { PinStatus } from "@/lib/security/pin";
import { setIdleLockMinutesAction } from "@/server/actions/session-lock";
import { type PinFlow, PinSheet } from "./pin-sheet";

const OPTIONS = IDLE_LOCK_CHOICES.map((choice) => ({
  value: `${choice}` as const,
  label: idleLockChoiceLabel(choice),
}));

export const SAVE_ERROR = "Não foi possível salvar. Tente de novo.";

const savedMessage = (choice: IdleLockChoice) =>
  choice === IDLE_LOCK_OFF
    ? "Bloqueio automático desligado."
    : `Bloqueio depois de ${idleLockLabel(choice)} sem uso.`;

export type IdleLockCardProps = {
  choice: IdleLockChoice;
  /** The account linked Google, which also unlocks (the note says so). */
  googleLinked: boolean;
  pin: PinStatus;
  hasPasskey: boolean;
  /** Signed in within FRESH_SESSION_HOURS: a PIN can be created without the current one. */
  freshSession: boolean;
};

/**
 * "Bloqueio automático" (doc 02 §6.14), only with the flag
 * bloqueio_inatividade: after how long without use the app asks for the PIN
 * (or the passkey or the password), on every device of the person, or
 * "Nunca". Saved on every tap; if it is not saved, the choice goes back to
 * the last saved one. Below, the unlock PIN: create, change or remove it.
 */
export function IdleLockCard({
  choice: initial,
  googleLinked,
  pin,
  hasPasskey,
  freshSession,
}: IdleLockCardProps) {
  const [choice, setChoice] = useState(initial);
  const saved = useRef(initial);
  const latest = useRef(0);
  const [flow, setFlow] = useState<PinFlow | null>(null);
  const [opening, setOpening] = useState(0);

  async function change(next: IdleLockChoice) {
    setChoice(next);
    const attempt = ++latest.current;
    const fail = (message: string) => {
      if (attempt !== latest.current) return;
      setChoice(saved.current);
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
      if (attempt === latest.current) toast.success(savedMessage(next));
    } catch {
      fail(SAVE_ERROR);
    }
  }

  const open = (next: PinFlow) => {
    setOpening((count) => count + 1);
    setFlow(next);
  };

  return (
    <Card data-tip="bloqueio-automatico">
      <CardHeader>
        <CardTitle>Bloqueio automático</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-[14px] text-fg-2 leading-5">
          Pede o PIN quando o Prumo fica sem uso. Sem PIN, pede a passkey ou a
          senha. Vale para todos os seus aparelhos.
        </p>
        <div className="flex flex-col gap-2">
          <span id="idle-lock-label" className="text-caption text-fg-2">
            Bloquear depois de
          </span>
          <ChoiceChips
            label="Bloquear depois de"
            labelledBy="idle-lock-label"
            options={OPTIONS}
            value={`${choice}`}
            onChange={(value) => {
              const next = Number(value);
              if (isIdleLockChoice(next) && next !== choice) void change(next);
            }}
          />
        </div>
        <div
          data-tip="pin-desbloqueio"
          className="flex flex-col gap-3 border-border border-t pt-4"
        >
          <span className="text-fg text-headline">PIN de desbloqueio</span>
          <p className="text-[14px] text-fg-2 leading-5">
            {pin.status === "ready"
              ? "Você desbloqueia digitando 6 números."
              : pin.status === "blocked"
                ? "O PIN foi bloqueado depois de 5 tentativas erradas. Crie um novo."
                : "Sem PIN, o desbloqueio pede a passkey ou a senha."}
          </p>
          {choice === IDLE_LOCK_OFF ? (
            <p className="text-caption text-fg-3">
              Com o bloqueio em Nunca, o PIN não é pedido.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {pin.status === "ready" ? (
              <>
                <Button variant="secondary" onClick={() => open("change")}>
                  Trocar PIN
                </Button>
                <Button variant="ghost" onClick={() => open("remove")}>
                  Remover PIN
                </Button>
              </>
            ) : (
              <Button variant="secondary" onClick={() => open("create")}>
                {pin.status === "blocked" ? "Criar PIN novo" : "Criar PIN"}
              </Button>
            )}
          </div>
        </div>
        {googleLinked ? (
          <p className="text-caption text-fg-3">
            Com o Google vinculado, quem estiver com seu aparelho e a sua conta
            Google aberta nele também consegue entrar.
          </p>
        ) : null}
      </CardContent>
      <PinSheet
        key={opening}
        flow={flow}
        blocked={pin.status === "blocked"}
        hasPasskey={hasPasskey}
        freshSession={freshSession}
        onClose={() => setFlow(null)}
      />
    </Card>
  );
}
