// The PIN that unlocks the idle lock (doc 01 §11.3, doc 02 §6.1), pure so the
// server and the client share the rules and the messages. Six digits, one per
// account; obvious ones are refused. The hash lives in
// src/server/security/pin-hash.ts and the attempts in user_pin.

export const PIN_LENGTH = 6;
/** Wrong PINs in a row before the PIN is blocked until a sign-in. */
export const MAX_PIN_ATTEMPTS = 5;

/** Exactly six digits. */
export function isPinFormat(value: unknown): value is string {
  return typeof value === "string" && /^\d{6}$/.test(value);
}

/**
 * PINs people pick often that no pattern below covers (keypad lines and
 * columns, mirrors, pairs).
 */
const COMMON_PINS: readonly string[] = [
  "000123",
  "102030",
  "111222",
  "112233",
  "123321",
  "147258",
  "147852",
  "159753",
  "258369",
  "456123",
  "789456",
];

export type PinWeakness = "repeated" | "sequence" | "pattern" | "common";

/** Why a six-digit PIN is easy to guess, or null when it is not. */
export function pinWeakness(pin: string): PinWeakness | null {
  const digits = [...pin].map(Number);
  if (digits.every((digit) => digit === digits[0])) return "repeated";
  for (const step of [1, -1]) {
    if (digits.every((digit, i) => i === 0 || digit - digits[i - 1] === step)) {
      return "sequence";
    }
  }
  const repeats = (size: number) =>
    [...pin].every((char, i) => char === pin[i % size]);
  if (repeats(2) || repeats(3)) return "pattern";
  if (COMMON_PINS.includes(pin)) return "common";
  return null;
}

export const PIN_FORMAT_MESSAGE = "O PIN tem 6 números.";
export const PIN_WEAK_MESSAGE = "Esse PIN é fácil de adivinhar. Escolha outro.";
export const PIN_MISMATCH_MESSAGE = "Os PINs não são iguais. Digite de novo.";
export const PIN_CURRENT_WRONG = "PIN atual incorreto.";

const fallbackOf = (hasPasskey: boolean) =>
  hasPasskey ? "a passkey ou a senha" : "a senha";

/** A wrong PIN, with the attempts left (at least one). */
export function pinWrongMessage(attemptsLeft: number, hasPasskey: boolean) {
  if (attemptsLeft <= 1) {
    return `PIN incorreto. Na próxima errada, o desbloqueio vai pedir ${fallbackOf(hasPasskey)}.`;
  }
  return `PIN incorreto. Você tem mais ${attemptsLeft} tentativas.`;
}

/** The PIN was blocked after MAX_PIN_ATTEMPTS wrong ones. */
export function pinBlockedMessage(hasPasskey: boolean): string {
  return `Muitas tentativas com o PIN. Desbloqueie com ${fallbackOf(hasPasskey)}.`;
}

/** Too many attempts in a short time (the rate limit, not the counter). */
export function pinThrottledMessage(retryAfterSeconds: number): string {
  const wait =
    retryAfterSeconds >= 60
      ? `${Math.ceil(retryAfterSeconds / 60)} min`
      : `${Math.max(1, Math.ceil(retryAfterSeconds))} s`;
  return `Muitas tentativas. Espere ${wait} e tente de novo.`;
}

/** The PIN of an account, as the screens see it (never the hash). */
export type PinStatus =
  | { status: "none" }
  | { status: "ready"; attemptsLeft: number }
  | { status: "blocked" };
