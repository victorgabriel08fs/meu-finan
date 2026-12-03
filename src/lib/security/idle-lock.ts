// Idle lock ("Bloqueio automático", doc 01 §11.3), pure so the server and the
// client share the rules. A session unused for longer than the chosen time is
// locked: the cookie stays valid, but nothing answers until the person signs
// in again (passkey, password or Google). Measured on the server from
// `session.last_active_at`; the client only anticipates it.

/** The choices in Ajustes › Segurança, in minutes. */
export const IDLE_LOCK_MINUTES = [5, 15, 30, 60] as const;
export type IdleLockMinutes = (typeof IDLE_LOCK_MINUTES)[number];
export const DEFAULT_IDLE_LOCK_MINUTES: IdleLockMinutes = 15;

/** The server writes the session's activity at most this often. */
export const ACTIVITY_TOUCH_INTERVAL_MS = 30_000;
/** The client reports an interaction at most this often. */
export const PULSE_INTERVAL_MS = 60_000;

/**
 * How often the server writes the activity for a lock of `minutes` (null:
 * no lock): every 30 s at most, and at least four times per window, so a
 * short window (IDLE_LOCK_SECONDS) still sees every pulse.
 */
export function touchIntervalMs(minutes: number | null): number {
  if (minutes === null || !(minutes > 0)) return ACTIVITY_TOUCH_INTERVAL_MS;
  return Math.min(ACTIVITY_TOUCH_INTERVAL_MS, (minutes * 60_000) / 4);
}

/**
 * How often the client reports interactions: once a minute at most, and at
 * least three times per window. Always longer than touchIntervalMs, so every
 * pulse is written and someone using the app never locks, whatever the window.
 */
export function pulseIntervalMs(minutes: number): number {
  if (!(minutes > 0)) return PULSE_INTERVAL_MS;
  return Math.min(PULSE_INTERVAL_MS, (minutes * 60_000) / 3);
}
/** An activity up to this far in the future (clock skew) counts as now. */
export const FUTURE_TOLERANCE_MS = 60_000;

const MINUTE_MS = 60_000;

type ActivityInput = {
  lastActiveAt: Date | string | null | undefined;
  createdAt: Date | string;
};

const toTime = (value: Date | string): number =>
  value instanceof Date ? value.getTime() : new Date(value).getTime();

/** The session's last activity: its creation when it never wrote one. */
export function lastActivityOf({
  lastActiveAt,
  createdAt,
}: ActivityInput): Date {
  return new Date(toTime(lastActiveAt ?? createdAt));
}

/**
 * Milliseconds left before the session locks; zero or less means locked. An
 * activity slightly in the future counts as now, so the time left never goes
 * beyond `minutes`; an invalid date, or one further in the future, is locked
 * (fails closed).
 */
export function idleRemainingMs(
  input: ActivityInput & { now: Date; minutes: number },
): number {
  const last = lastActivityOf(input).getTime();
  const now = input.now.getTime();
  const windowMs = input.minutes * MINUTE_MS;
  if (Number.isNaN(last) || Number.isNaN(now) || !(windowMs > 0)) return 0;
  const age = now - last;
  if (age < -FUTURE_TOLERANCE_MS) return 0;
  return windowMs - Math.max(age, 0);
}

/**
 * Whether the server should write the activity again (every 30 s at most, or
 * `intervalMs` from touchIntervalMs).
 */
export function shouldTouchActivity(
  lastActiveAt: Date | string | null | undefined,
  now: Date,
  intervalMs: number = ACTIVITY_TOUCH_INTERVAL_MS,
): boolean {
  if (!lastActiveAt) return true;
  const last = toTime(lastActiveAt);
  if (Number.isNaN(last)) return true;
  return now.getTime() - last >= intervalMs;
}

export function isIdleLockMinutes(value: unknown): value is IdleLockMinutes {
  return IDLE_LOCK_MINUTES.some((minutes) => minutes === value);
}

/** A stored or submitted value; anything unknown becomes the default. */
export function toIdleLockMinutes(value: unknown): IdleLockMinutes {
  return isIdleLockMinutes(value) ? value : DEFAULT_IDLE_LOCK_MINUTES;
}

/**
 * The time that applies, in (possibly fractional) minutes: the person's
 * choice, shortened by the environment's cap (IDLE_LOCK_SECONDS, for the e2e
 * tests). The cap never lengthens it.
 */
export function effectiveIdleMinutes(
  chosen: IdleLockMinutes,
  capSeconds: number | null,
): number {
  if (capSeconds === null || !(capSeconds > 0)) return chosen;
  return Math.min(chosen, capSeconds / 60);
}

/** "5 minutos", "1 hora": the time in a sentence. */
export function idleLockLabel(minutes: number): string {
  if (minutes === 60) return "1 hora";
  if (minutes >= 1) {
    const whole = Math.round(minutes);
    return `${whole} ${whole === 1 ? "minuto" : "minutos"}`;
  }
  const seconds = Math.round(minutes * 60);
  return `${seconds} segundos`;
}

/**
 * Request header with the page being requested (pathname + search), set by
 * src/proxy.ts (always overwritten: the client's value never reaches the
 * page) and read by the DAL for the way back from /desbloquear.
 */
export const REQUEST_PATH_HEADER = "x-meu-finan-path";

/** The unlock screen, returning to `returnTo` (a same-origin path). */
export function unlockPath(returnTo: string): string {
  return `/desbloquear?voltar=${encodeURIComponent(returnTo)}`;
}

export const SESSION_LOCKED = "SESSION_LOCKED";
export const SESSION_LOCKED_MESSAGE =
  "Por segurança, o Prumo foi bloqueado. Desbloqueie para continuar.";
/** What the Route Handlers answer (401) with a locked session. */
export const SESSION_LOCKED_ROUTE_MESSAGE = "Prumo bloqueado por inatividade.";

/**
 * The Better Auth endpoints that still answer with a locked session: reading
 * it, signing out and signing in again. Everything else (adding a passkey,
 * changing the password, linking Google, listing or ending sessions) is
 * refused, and a new endpoint is refused until it is listed here.
 */
export const LOCK_ALLOWED_AUTH_PATHS: readonly string[] = [
  "/get-session",
  "/sign-out",
  "/sign-in/email",
  "/passkey/generate-authenticate-options",
  "/passkey/verify-authentication",
  "/sign-in/social",
  "/callback/:id",
  "/ok",
];

/** A passkey sign-in without user verification (Face ID, digital, PIN). */
export const PASSKEY_UV_REQUIRED = "PASSKEY_USER_VERIFICATION_REQUIRED";
export const PASSKEY_UV_REQUIRED_MESSAGE =
  "Essa passkey não pediu Face ID, digital ou PIN. Use outra passkey ou a senha.";

/** The device's copy of the deadline (one per account on the device). */
export function idleLockStorageKey(userId: string): string {
  return `meu-finan:bloqueio:${userId}`;
}
