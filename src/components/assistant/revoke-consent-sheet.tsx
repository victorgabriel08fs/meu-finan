"use client";

import { Download, Trash2 } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { RecentSignInContent } from "@/components/settings/recent-sign-in-sheet";
import { useDataExport } from "@/components/settings/use-data-export";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import {
  ASSISTANT_REVOKE_WORD,
  matchesRevokeWord,
} from "@/lib/legal/assistant-consent";
import { revokeAssistantConsentAction } from "@/server/actions/assistant-consent";
import type { AssistantCountRow } from "./consent-counts";

/**
 * "Revogar a autorização?" (doc 02 §6.14, danger zone): what is erased, a way
 * to download a copy first (which may ask for a recent sign-in) and the word
 * to type. The server checks the word again.
 */
export function RevokeConsentSheet({
  open,
  onOpenChange,
  rows,
  onRevoked,
  onCloseAutoFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The counts above zero. */
  rows: AssistantCountRow[];
  onRevoked: () => void;
  /** Where the focus goes once the sheet closed after a revocation. */
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const [step, setStep] = useState<"confirm" | "reauth">("confirm");
  const [opening, setOpening] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setStep("confirm");
      setOpening((n) => n + 1);
    }
  }
  const close = () => onOpenChange(false);
  const reauth = useCallback(() => setStep("reauth"), []);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {step === "reauth" ? (
        <RecentSignInContent swap onCancel={close} />
      ) : (
        <ConfirmContent
          key={opening}
          rows={rows}
          onReauth={reauth}
          onCancel={close}
          onRevoked={onRevoked}
          onCloseAutoFocus={onCloseAutoFocus}
        />
      )}
    </Sheet>
  );
}

function ConfirmContent({
  rows,
  onReauth,
  onCancel,
  onRevoked,
  onCloseAutoFocus,
}: {
  rows: AssistantCountRow[];
  onReauth: () => void;
  onCancel: () => void;
  onRevoked: () => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const matches = matchesRevokeWord(typed);
  const exporter = useDataExport(onReauth);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!error) return;
    document
      .getElementById(`${id}-error`)
      ?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [error, id]);

  async function revoke() {
    if (!matches || pending) return;
    setPending(true);
    setError(undefined);
    try {
      const result = await revokeAssistantConsentAction({ confirm: typed });
      const message = actionErrorMessage(result);
      if (message) {
        setError(message);
        setPending(false);
        return;
      }
    } catch {
      setError(NETWORK_ERROR);
      setPending(false);
      return;
    }
    onRevoked();
  }

  return (
    <SheetContent
      onCloseAutoFocus={onCloseAutoFocus}
      // The field first: the sheet is there to type the word.
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        inputRef.current?.focus({ preventScroll: true });
      }}
      title="Revogar a autorização?"
      description="Os seus registros do Assistente serão apagados na hora, sem como desfazer."
      footer={
        <>
          <Button
            variant="destructive"
            size="lg"
            className="w-full"
            disabled={!matches}
            loading={pending}
            onClick={revoke}
          >
            <Trash2 aria-hidden="true" />
            Revogar e apagar
          </Button>
          <Button
            variant="ghost"
            size="lg"
            className="w-full"
            onClick={onCancel}
          >
            Cancelar
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4 pb-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void revoke();
        }}
      >
        {rows.length > 0 ? (
          <ul className="flex flex-col gap-1 rounded-card bg-surface-2 p-4 text-body text-fg">
            {rows.map((row) => (
              <li key={row.key} className="flex justify-between gap-3">
                <span>{row.label}</span>
                <span className="tabular-nums text-fg-2">{row.text}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-body text-fg-2">
          Suas finanças não mudam, e os avisos do Assistente param.
        </p>
        <div className="flex flex-col items-start">
          <Button
            variant="secondary"
            loading={exporter.busy}
            onClick={exporter.start}
          >
            <Download aria-hidden="true" />
            Baixar uma cópia antes
          </Button>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-confirm`}>
            Para confirmar, digite{" "}
            <span className="font-bold">{ASSISTANT_REVOKE_WORD}</span>
          </Label>
          <Input
            ref={inputRef}
            id={`${id}-confirm`}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              setError(undefined);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
          />
          <FieldError id={`${id}-error`}>{error}</FieldError>
        </div>
      </form>
    </SheetContent>
  );
}
