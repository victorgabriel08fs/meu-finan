// The Assistente's own consent (LGPD art. 11, I; flag `assistente_pessoal`),
// separate from the terms: /assistente/autorizar records it, Ajustes ›
// Assistente revokes it (and erases the records). Pure, so the client bundle
// can send the version it showed and the server can compare it.

/**
 * ISO day of the current text of the consent (the day it shipped). A relevant
 * change bumps it: everyone consents again, with their records kept.
 */
export const ASSISTANT_CONSENT_VERSION = "2026-12-07";

/** Where the Assistente sends anyone without a current consent. */
export const ASSISTANT_CONSENT_PATH = "/assistente/autorizar";

export type AssistantConsentState = {
  version: string;
  grantedAt: Date;
  revokedAt: Date | null;
} | null;

/** Consented and not revoked, whatever the version (what the export asks). */
export function hasActiveAssistantConsent(
  consent: AssistantConsentState,
): boolean {
  return consent !== null && consent.revokedAt === null;
}

/**
 * True when the Assistente must ask: never consented, revoked, or a version
 * older than the current one. ISO days compare as strings; a newer version
 * (after a rollback) counts as consented.
 */
export function needsAssistantConsent(consent: AssistantConsentState): boolean {
  return (
    !hasActiveAssistantConsent(consent) ||
    (consent?.version ?? "") < ASSISTANT_CONSENT_VERSION
  );
}

/** The word typed to confirm a revocation. */
export const ASSISTANT_REVOKE_WORD = "apagar";

/** "apagar", ignoring case and the spaces around it. */
export function matchesRevokeWord(typed: string): boolean {
  return typed.normalize("NFC").trim().toLowerCase() === ASSISTANT_REVOKE_WORD;
}

export const ASSISTANT_CONSENT_REQUIRED =
  "Autorize o Assistente para continuar.";
export const ASSISTANT_CONSENT_CHECK = "Marque a caixa para autorizar.";
export const ASSISTANT_CONSENT_OUTDATED =
  "O texto da autorização mudou. Recarregue a página e leia a nova versão.";
export const ASSISTANT_REVOKE_MISMATCH = "Digite apagar para confirmar.";
