"use client";

import { m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { NETWORK_ERROR } from "@/components/transactions/action-result";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { fullDateLabel } from "@/lib/format/date";
import {
  ASSISTANT_CONSENT_CHECK,
  ASSISTANT_CONSENT_VERSION,
} from "@/lib/legal/assistant-consent";
import { cn } from "@/lib/utils";
import { grantAssistantConsentAction } from "@/server/actions/assistant-consent";
import { ConsentHero } from "./consent-hero";
import {
  CHECK_DRAW_DELAY_MS,
  CHECK_DRAW_MS,
  CONSENT_GRANTED_MS,
  CONSENT_NUDGE_MS,
  CONSENT_NUDGE_PX,
  EASE_ENTER,
  nudgeKeyframes,
  REDUCED_FADE_MS,
} from "./motion";

const BOX_ID = "assistant-consent-box";
const BOX_ERROR_ID = `${BOX_ID}-error`;

/**
 * /assistente/autorizar (LGPD art. 11, I): the shield, why the law asks,
 * `children` (what is kept, how it is used, who answers for it), the
 * highlighted box and "Autorizar e começar". It sends the version of this
 * bundle: a screen from before a deploy that changed the text is refused.
 * Once authorized the button turns into "Autorizado" and the Assistente
 * opens a moment later (at once with reduced motion). "Agora não" erases
 * nothing. The box never starts ticked, nor is it remembered on the device.
 */
export function ConsentForm({
  previousVersion,
  children,
}: {
  /** The older version consented to, when the text changed since. */
  previousVersion: string | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const reduce = useReducedMotion() === true;
  const [accepted, setAccepted] = useState(false);
  const [boxError, setBoxError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [granted, setGranted] = useState(false);
  const [nudge, setNudge] = useState(0);
  const boxRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!granted) return;
    const timer = setTimeout(
      () => router.replace("/assistente"),
      reduce ? 0 : CONSENT_GRANTED_MS,
    );
    return () => clearTimeout(timer);
  }, [granted, reduce, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || granted) return;
    if (!accepted) {
      setBoxError(ASSISTANT_CONSENT_CHECK);
      setNudge((n) => n + 1);
      boxRef.current?.focus();
      return;
    }
    setPending(true);
    setFormError(undefined);
    try {
      const result = await grantAssistantConsentAction({
        version: ASSISTANT_CONSENT_VERSION,
        accepted: true,
      });
      const field = result?.validationErrors?.fieldErrors?.accepted?.[0];
      if (field) {
        setBoxError(field);
        boxRef.current?.focus();
      } else if (result?.serverError || !result?.data) {
        setFormError(
          typeof result?.serverError === "string"
            ? result.serverError
            : NETWORK_ERROR,
        );
      } else {
        setGranted(true);
      }
    } catch {
      setFormError(NETWORK_ERROR);
    }
    setPending(false);
  }

  const fade = { duration: REDUCED_FADE_MS / 1000 };
  return (
    <div className="flex flex-col gap-6">
      <ConsentHero granted={granted} />
      <div className="flex flex-col gap-3">
        <h2 className="text-title-2 text-fg">Antes de começar</h2>
        <p className="text-body text-fg-2">
          O Assistente guarda o que você registra sobre o seu dia para mostrar
          como você está e como isso se relaciona com os seus gastos. Algumas
          dessas informações, como o humor, o sono e o diário, podem dizer
          respeito à sua saúde. Por isso, a lei (LGPD, art. 11) pede a sua
          autorização específica antes de começar.
        </p>
        {previousVersion ? (
          <p className="text-body text-fg-2">
            A autorização do Assistente mudou em{" "}
            {fullDateLabel(ASSISTANT_CONSENT_VERSION)}. Leia e autorize de novo
            para continuar. Seus registros continuam guardados.
          </p>
        ) : null}
      </div>

      {children}

      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <div className="flex flex-col gap-1">
          <m.div
            initial={false}
            // Mirrored on every other try, so the same nudge plays again.
            animate={{
              x:
                nudge > 0 && !reduce
                  ? nudgeKeyframes(
                      nudge % 2 === 0 ? CONSENT_NUDGE_PX : -CONSENT_NUDGE_PX,
                    )
                  : 0,
            }}
            transition={{ duration: CONSENT_NUDGE_MS / 1000 }}
          >
            <label
              htmlFor={BOX_ID}
              className={cn(
                "flex min-h-11 cursor-pointer items-start gap-3 rounded-card border-2 bg-surface-2 p-4 text-body text-fg transition-colors duration-200",
                accepted
                  ? "border-primary"
                  : boxError
                    ? "border-danger"
                    : "border-border",
              )}
            >
              <input
                ref={boxRef}
                id={BOX_ID}
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-primary"
                checked={accepted}
                disabled={granted}
                onChange={(event) => {
                  setAccepted(event.target.checked);
                  if (event.target.checked) setBoxError(undefined);
                }}
                aria-invalid={boxError ? true : undefined}
                aria-describedby={boxError ? BOX_ERROR_ID : undefined}
              />
              <span>
                Autorizo o Prumo a guardar e usar meu humor, sono e energia,
                hábitos, metas pessoais, diário, foco da semana e as marcações
                de gasto por impulso só para me mostrar o Assistente.
              </span>
            </label>
          </m.div>
          <div className="min-h-5">
            <FieldError id={BOX_ERROR_ID}>{boxError}</FieldError>
          </div>
        </div>

        <FieldError id="assistant-consent-error">{formError}</FieldError>

        <div className="flex flex-col gap-3 sm:flex-row-reverse sm:justify-start">
          <Button
            type="submit"
            size="lg"
            className="w-full sm:w-auto"
            loading={pending}
            aria-disabled={granted || undefined}
          >
            <span className="grid [grid-template-areas:'stack']">
              <m.span
                className="flex items-center justify-center [grid-area:stack]"
                initial={false}
                animate={{ opacity: granted ? 0 : 1 }}
                transition={fade}
                aria-hidden={granted || undefined}
              >
                Autorizar e começar
              </m.span>
              <m.span
                className="flex items-center justify-center gap-2 [grid-area:stack]"
                initial={false}
                animate={{ opacity: granted ? 1 : 0 }}
                transition={fade}
                aria-hidden={!granted || undefined}
              >
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {granted ? (
                    <m.path
                      d="M5 12.5l4.5 4.5L19 7.5"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={
                        reduce
                          ? { duration: 0 }
                          : {
                              duration: CHECK_DRAW_MS / 1000,
                              delay: CHECK_DRAW_DELAY_MS / 1000,
                              ease: EASE_ENTER,
                            }
                      }
                    />
                  ) : null}
                </svg>
                Autorizado
              </m.span>
            </span>
          </Button>
          <Button
            asChild
            variant="ghost"
            size="lg"
            className="w-full sm:w-auto"
          >
            <Link href="/inicio">Agora não</Link>
          </Button>
        </div>
      </form>

      <p className="text-caption text-fg-3">
        Versão de {fullDateLabel(ASSISTANT_CONSENT_VERSION)}.
      </p>
      <output className="sr-only">
        {granted ? "Autorizado. Abrindo o Assistente." : ""}
      </output>
    </div>
  );
}
