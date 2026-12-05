"use client";

import { ShieldCheck, ShieldOff } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { InsetList } from "@/components/app/inset-list";
import { SectionHeader } from "@/components/app/section-header";
import { DataExportListItem } from "@/components/settings/data-export-list-item";
import { Button } from "@/components/ui/button";
import { fullDateLabel } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import {
  type AssistantCounts,
  assistantCountRows,
  NO_ASSISTANT_COUNTS,
} from "./consent-counts";
import {
  COUNTER_RISE_PX,
  COUNTER_TICK_MS,
  EASE_ENTER,
  LIST_RISE_PX,
  REDUCED_FADE_MS,
  REVOKE_COUNT_STAGGER_MS,
  REVOKE_SWAP_MS,
  staggerDelay,
} from "./motion";
import { RevokeConsentSheet } from "./revoke-consent-sheet";

export type AssistantConsentStatus =
  | { kind: "active"; grantedDay: string; version: string; outdated: boolean }
  | { kind: "none"; revokedDay: string | null };

/** Rows of the counts: at most five, all staggered. */
const ROWS_MAX = 5;

/**
 * Ajustes › Assistente (LGPD art. 11, I and art. 18): whether the person
 * authorized the Assistente, what of it is kept (with the full export), and
 * the danger zone that revokes and erases. After a revocation the counts
 * roll to zero, then the status crossfades to "revogada" in the same grid
 * cell (no jump), announced; the server's refresh then brings the new state.
 */
export function AssistantPrivacyPanel({
  status,
  counts,
  flag,
}: {
  status: AssistantConsentStatus;
  counts: AssistantCounts;
  /** assistente_pessoal: "Abrir o Assistente" only with it. */
  flag: boolean;
}) {
  const reduce = useReducedMotion() === true;
  const [sheetOpen, setSheetOpen] = useState(false);
  // idle → rolling (counts go to zero) → done (status says revoked).
  const [phase, setPhase] = useState<"idle" | "rolling" | "done">("idle");
  useEffect(() => {
    if (phase !== "rolling") return;
    const wait = reduce
      ? REDUCED_FADE_MS
      : COUNTER_TICK_MS + REVOKE_COUNT_STAGGER_MS * (ROWS_MAX - 1);
    const timer = setTimeout(() => setPhase("done"), wait);
    return () => clearTimeout(timer);
  }, [phase, reduce]);

  const shown = phase === "idle" ? counts : NO_ASSISTANT_COUNTS;
  const rows = assistantCountRows(shown);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const hasData =
    phase === "idle"
      ? assistantCountRows(counts).some((row) => row.value > 0)
      : phase === "rolling";
  const revoked = phase === "done";
  // The status as it was before revoking: the server's refresh must not
  // resize the card while it crossfades (each state is a layer of one grid
  // cell, so the card keeps the tallest one's height).
  const [frozen, setFrozen] = useState(status);
  if (phase === "idle" && frozen !== status) setFrozen(status);
  const before = phase === "idle" ? status : frozen;
  const layer = revoked ? "revoked" : before.kind;
  const statusRef = useRef<HTMLElement>(null);
  // Back from the sheet, the focus lands on the status that says what happened.
  const focusStatus = (event: Event) => {
    event.preventDefault();
    statusRef.current?.focus({ preventScroll: true });
  };
  const canRevoke = phase === "idle" && (status.kind === "active" || total > 0);
  const fade = { duration: REDUCED_FADE_MS / 1000 };

  function onRevoked() {
    setSheetOpen(false);
    toast("Autorização revogada.");
    setPhase("rolling");
  }

  return (
    <div className="flex flex-col gap-7">
      <section
        ref={statusRef}
        tabIndex={-1}
        aria-label="Situação da autorização"
        className="grid rounded-card bg-surface p-4 [grid-template-areas:'stack']"
      >
        <m.div
          className="flex items-start gap-3 [grid-area:stack]"
          initial={false}
          animate={{ opacity: layer === "active" ? 1 : 0 }}
          transition={reduce ? fade : { duration: REVOKE_SWAP_MS / 1000 }}
          aria-hidden={layer !== "active" || undefined}
        >
          {before.kind === "active" ? (
            <>
              <ShieldCheck
                aria-hidden="true"
                className="mt-0.5 size-6 shrink-0 text-primary"
              />
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-body text-fg">
                  Você autorizou o Assistente em{" "}
                  {fullDateLabel(before.grantedDay)}.
                </p>
                <p className="text-caption text-fg-3">
                  Versão de {fullDateLabel(before.version)}
                </p>
                {before.outdated ? (
                  <p className="text-caption text-fg-3">
                    O texto mudou. Abra o Assistente para autorizar de novo.
                  </p>
                ) : null}
              </div>
            </>
          ) : null}
        </m.div>
        <m.div
          className="flex items-start gap-3 [grid-area:stack]"
          initial={false}
          animate={{ opacity: layer === "none" ? 1 : 0 }}
          transition={reduce ? fade : { duration: REVOKE_SWAP_MS / 1000 }}
          aria-hidden={layer !== "none" || undefined}
        >
          {before.kind === "none" ? (
            <>
              <ShieldOff
                aria-hidden="true"
                className="mt-0.5 size-6 shrink-0 text-fg-3"
              />
              <div className="flex min-w-0 flex-col items-start gap-1">
                <p className="text-body text-fg">
                  Você não autorizou o Assistente.
                </p>
                {before.revokedDay ? (
                  <p className="text-caption text-fg-3">
                    Autorização revogada em {fullDateLabel(before.revokedDay)}.
                  </p>
                ) : null}
                {flag && layer === "none" ? (
                  <Button asChild variant="secondary" className="mt-2">
                    <Link href="/assistente/autorizar">
                      Autorizar o Assistente
                    </Link>
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
        </m.div>
        <m.div
          className="flex items-start gap-3 [grid-area:stack]"
          initial={false}
          animate={{ opacity: layer === "revoked" ? 1 : 0 }}
          transition={reduce ? fade : { duration: REVOKE_SWAP_MS / 1000 }}
          aria-hidden={layer !== "revoked" || undefined}
        >
          <ShieldOff
            aria-hidden="true"
            className="mt-0.5 size-6 shrink-0 text-fg-3"
          />
          <p className="text-body text-fg">
            Autorização revogada. Seus registros do Assistente foram apagados.
          </p>
        </m.div>
        <output className="sr-only">
          {revoked
            ? "Autorização revogada. Seus registros do Assistente foram apagados."
            : ""}
        </output>
      </section>

      <AnimatePresence initial={false}>
        {hasData ? (
          <m.section
            key="kept"
            aria-labelledby="assistente-guardado"
            exit={{ opacity: 0 }}
            transition={reduce ? fade : { duration: REVOKE_SWAP_MS / 1000 }}
          >
            <SectionHeader
              id="assistente-guardado"
              title="O que está guardado"
            />
            <ul
              aria-labelledby="assistente-guardado"
              className="overflow-hidden rounded-2xl bg-surface"
            >
              {rows.map((row, index) => (
                <m.li
                  key={row.key}
                  className={cn(
                    "flex min-h-13 items-center justify-between gap-3 px-4 py-2",
                    index > 0 && "border-t border-border",
                  )}
                  initial={{ opacity: 0, y: LIST_RISE_PX }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    reduce
                      ? fade
                      : {
                          duration: COUNTER_TICK_MS / 1000,
                          ease: EASE_ENTER,
                          delay: staggerDelay(
                            index,
                            REVOKE_COUNT_STAGGER_MS,
                            ROWS_MAX,
                          ),
                        }
                  }
                >
                  <span className="text-body font-semibold text-fg">
                    {row.label}
                  </span>
                  <span className="relative grid overflow-hidden text-body text-fg-2 tabular-nums">
                    <AnimatePresence initial={false} mode="popLayout">
                      <m.span
                        key={row.text}
                        className="[grid-area:1/1]"
                        initial={{ opacity: 0, y: COUNTER_RISE_PX }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -COUNTER_RISE_PX }}
                        transition={
                          reduce
                            ? fade
                            : {
                                duration: COUNTER_TICK_MS / 1000,
                                delay: staggerDelay(
                                  index,
                                  REVOKE_COUNT_STAGGER_MS,
                                  ROWS_MAX,
                                ),
                              }
                        }
                      >
                        {row.text}
                      </m.span>
                    </AnimatePresence>
                  </span>
                </m.li>
              ))}
            </ul>
            {/* An action, apart from the counts. */}
            <InsetList className="mt-3">
              <DataExportListItem />
            </InsetList>
          </m.section>
        ) : null}
      </AnimatePresence>

      {canRevoke ? (
        <section aria-label="Revogar">
          <Button
            variant="destructive"
            size="lg"
            className="w-full"
            onClick={() => setSheetOpen(true)}
          >
            Revogar e apagar dados
          </Button>
        </section>
      ) : null}

      <RevokeConsentSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        rows={assistantCountRows(counts).filter((row) => row.value > 0)}
        onRevoked={onRevoked}
        onCloseAutoFocus={phase === "idle" ? undefined : focusStatus}
      />
    </div>
  );
}
