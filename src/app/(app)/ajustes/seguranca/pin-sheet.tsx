"use client";

import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { PinPad } from "@/components/lock/pin-pad";
import { RecentSignInContent } from "@/components/settings/recent-sign-in-sheet";
import { actionErrorMessage } from "@/components/transactions/action-result";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import {
  PIN_CURRENT_WRONG,
  PIN_MISMATCH_MESSAGE,
  PIN_WEAK_MESSAGE,
  pinWeakness,
  pinWrongMessage,
} from "@/lib/security/pin";
import { RECENT_SIGN_IN_REQUIRED } from "@/lib/security/recent-sign-in";
import {
  removePinAction,
  setPinAction,
  verifyCurrentPinAction,
} from "@/server/actions/session-lock";

export type PinFlow = "create" | "change" | "remove";
type Step = "current" | "new" | "confirm" | "reauth" | "remove";

const SAVE_FAILED = "Não foi possível salvar o PIN. Tente de novo.";
const REMOVE_FAILED = "Não foi possível remover o PIN. Tente de novo.";
const BLOCKED_NOTICE =
  "O PIN foi bloqueado depois de 5 tentativas erradas. Crie um novo.";
const REAUTH_DESCRIPTION =
  "Por segurança, criar um PIN pede um login feito nas últimas 24 horas.";

const firstStep = (flow: PinFlow, freshSession: boolean): Step =>
  flow === "remove"
    ? "remove"
    : flow === "change"
      ? "current"
      : freshSession
        ? "new"
        : "reauth";

/**
 * The unlock PIN in Ajustes › Segurança (doc 02 §6.14): create (a new PIN,
 * twice), change (the current one first; "Esqueci o PIN atual" goes the
 * create way) and remove (a confirmation). Creating without the current PIN
 * needs a sign-in from the last 24 hours, or it leads to "Entre de novo para
 * continuar"; the server checks the same.
 */
export function PinSheet({
  flow,
  blocked,
  hasPasskey,
  freshSession,
  onClose,
}: {
  flow: PinFlow | null;
  /** The PIN is blocked: "Criar PIN novo" says why. */
  blocked: boolean;
  hasPasskey: boolean;
  freshSession: boolean;
  onClose: () => void;
}) {
  const labelId = useId();
  const errorId = useId();
  const [step, setStep] = useState<Step>(() =>
    firstStep(flow ?? "create", freshSession),
  );
  // The first step slides in; the next ones replace it in place.
  const [swap, setSwap] = useState(false);
  const [currentPin, setCurrentPin] = useState<string | undefined>();
  const [firstPin, setFirstPin] = useState("");
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    blocked && flow === "create" ? BLOCKED_NOTICE : null,
  );
  const [pending, setPending] = useState(false);

  // A toast of an earlier action would cover "Cancelar".
  const open = flow !== null;
  useEffect(() => {
    if (open) toast.dismiss();
  }, [open]);

  const go = (next: Step) => {
    setSwap(true);
    setValue("");
    setInvalid(false);
    setStep(next);
  };

  const wrong = (message: string) => {
    setError(message);
    setInvalid(true);
  };

  const change = (next: string) => {
    setValue(next);
    if (next !== "") {
      setInvalid(false);
      setError(null);
    }
  };

  /** Without the current PIN: only from a fresh session. */
  const withoutCurrent = () => {
    setCurrentPin(undefined);
    setError(null);
    go(freshSession ? "new" : "reauth");
  };

  const save = async (pin: string) => {
    setPending(true);
    try {
      const result = await setPinAction({ pin, currentPin });
      const message = actionErrorMessage(result);
      if (message === RECENT_SIGN_IN_REQUIRED) {
        go("reauth");
        return;
      }
      const data = result?.data;
      if (message || !data) {
        setFirstPin("");
        go("new");
        setError(message ?? SAVE_FAILED);
        return;
      }
      if (data.status === "saved") {
        toast.success(data.mode === "change" ? "PIN trocado." : "PIN criado.");
        onClose();
        return;
      }
      setFirstPin("");
      if (data.status === "wrong-current") {
        setCurrentPin(undefined);
        go("current");
        wrong(
          data.attemptsLeft > 2
            ? PIN_CURRENT_WRONG
            : pinWrongMessage(data.attemptsLeft, hasPasskey),
        );
        return;
      }
      setNotice(BLOCKED_NOTICE);
      withoutCurrent();
    } catch {
      setFirstPin("");
      go("new");
      setError(SAVE_FAILED);
    } finally {
      setPending(false);
    }
  };

  const verifyCurrent = async (pin: string) => {
    setPending(true);
    try {
      const result = await verifyCurrentPinAction({ pin });
      const message = actionErrorMessage(result);
      const data = result?.data;
      if (message || !data) {
        wrong(message ?? SAVE_FAILED);
        setValue("");
        return;
      }
      if (data.status === "ok") {
        setCurrentPin(pin);
        setError(null);
        go("new");
        return;
      }
      if (data.status === "wrong") {
        setValue("");
        wrong(
          data.attemptsLeft > 2
            ? PIN_CURRENT_WRONG
            : pinWrongMessage(data.attemptsLeft, hasPasskey),
        );
        return;
      }
      // Blocked, or no PIN any more: the way without the current one.
      if (data.status === "blocked") setNotice(BLOCKED_NOTICE);
      withoutCurrent();
    } catch {
      setValue("");
      wrong(SAVE_FAILED);
    } finally {
      setPending(false);
    }
  };

  const complete = (pin: string) => {
    if (pending) return;
    if (step === "current") {
      void verifyCurrent(pin);
      return;
    }
    if (step === "new") {
      if (pinWeakness(pin)) {
        wrong(PIN_WEAK_MESSAGE);
        return;
      }
      setFirstPin(pin);
      setError(null);
      go("confirm");
      return;
    }
    if (pin !== firstPin) {
      setFirstPin("");
      go("new");
      wrong(PIN_MISMATCH_MESSAGE);
      return;
    }
    void save(pin);
  };

  const remove = async () => {
    setPending(true);
    try {
      const message = actionErrorMessage(await removePinAction());
      if (message) {
        toast.error(message);
        return;
      }
      toast.success("PIN removido.");
      onClose();
    } catch {
      toast.error(REMOVE_FAILED);
    } finally {
      setPending(false);
    }
  };

  const cancel = (
    <Button variant="secondary" size="lg" className="w-full" onClick={onClose}>
      Cancelar
    </Button>
  );

  const titles: Record<"current" | "new" | "confirm", string> = {
    current: "Digite o PIN atual",
    new: "Crie um PIN de 6 números",
    confirm: "Digite o PIN de novo",
  };

  return (
    <Sheet
      open={flow !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {step === "reauth" ? (
        <RecentSignInContent
          swap={swap}
          onCancel={onClose}
          description={REAUTH_DESCRIPTION}
          returnTo="/ajustes/seguranca"
        />
      ) : step === "remove" ? (
        <SheetContent
          swap={swap}
          title="Remover o PIN?"
          description="Sem PIN, o desbloqueio volta a pedir a passkey ou a senha."
          footer={
            <>
              <Button
                variant="destructive"
                size="lg"
                className="w-full"
                loading={pending}
                onClick={remove}
              >
                Remover PIN
              </Button>
              {cancel}
            </>
          }
        />
      ) : (
        <SheetContent
          swap={swap}
          title={<span id={labelId}>{titles[step]}</span>}
          description={
            step === "new"
              ? (notice ?? "São 6 números para desbloquear o Prumo.")
              : undefined
          }
          footer={
            <>
              {step === "current" ? (
                <Button
                  variant="ghost"
                  size="lg"
                  className="w-full"
                  disabled={pending}
                  onClick={withoutCurrent}
                >
                  Esqueci o PIN atual
                </Button>
              ) : null}
              {cancel}
            </>
          }
        >
          <div className="flex flex-col items-center gap-4 py-2">
            <PinPad
              key={step}
              value={value}
              onChange={change}
              onComplete={complete}
              disabled={pending}
              invalid={invalid}
              labelId={labelId}
              autoFocus
            />
            <FieldError id={errorId}>{error}</FieldError>
          </div>
        </SheetContent>
      )}
    </Sheet>
  );
}
