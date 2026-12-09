"use client";

import { Eye, EyeOff, LockKeyhole, LockKeyholeOpen } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import {
  type FormEvent,
  type Ref,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import {
  isPasskeyCancel,
  loginErrorMessage,
  passkeyErrorMessage,
  SIGN_IN_UNAVAILABLE,
} from "@/app/(auth)/entrar/login-errors";
import { GoogleMark } from "@/components/auth/google-mark";
import { signOutTo } from "@/components/auth/sign-out";
import { BrandMark } from "@/components/brand/brand-mark";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SOCIAL_SIGN_IN_OFF,
  SOCIAL_SIGN_IN_OFF_MESSAGE,
} from "@/lib/auth/social";
import { authClient } from "@/lib/auth-client";
import { idleLockLabel, unlockPath } from "@/lib/security/idle-lock";
import {
  PIN_MISMATCH_MESSAGE,
  PIN_WEAK_MESSAGE,
  type PinStatus,
  pinBlockedMessage,
  pinThrottledMessage,
  pinWeakness,
  pinWrongMessage,
} from "@/lib/security/pin";
import { cn } from "@/lib/utils";
import {
  setPinAction,
  unlockWithPinAction,
} from "@/server/actions/session-lock";
import {
  EASE_STANDARD,
  ICON_ENTER_SCALE,
  ICON_SWAP_MS,
  ICON_UNLOCK_SCALE,
  REDUCED_FADE_MS,
} from "./motion";
import { PinPad } from "./pin-pad";

export const WRONG_PASSWORD = "Senha incorreta.";
export const EMPTY_PASSWORD = "Digite a senha.";
export const PASSKEY_FAILED =
  "Não foi possível confirmar com a passkey. Tente de novo.";
export const PIN_UNLOCK_FAILED = "Não foi possível desbloquear. Tente de novo.";
export const PIN_SAVE_FAILED = "Não foi possível criar o PIN. Tente de novo.";

type Pending =
  | "passkey"
  | "password"
  | "google"
  | "sign-out"
  | "pin"
  | "new-pin"
  | null;

/**
 * pin: the PIN pad (the account has one); fallback: the passkey, the
 * password or Google (no PIN, "Esqueci o PIN", or the PIN blocked); new-pin:
 * right after a fallback sign-in that came from "Esqueci o PIN" or a blocked
 * PIN, the person creates another one.
 */
type Mode = "pin" | "fallback" | "new-pin";

const initialMode = (pin: PinStatus): Mode =>
  pin.status === "ready" ? "pin" : "fallback";

export type UnlockPanelProps = {
  userId: string;
  name: string;
  email: string;
  /** The time that applies, for the sentence ("15 minutos"). */
  minutes: number;
  hasPasskey: boolean;
  /** Offers "Continuar com o Google" (linked, env and flag checked on the server). */
  google: boolean;
  /** The account's unlock PIN: with one, the pad comes first. */
  pin?: PinStatus;
  /** The page variant: where to go once unlocked (a same-origin path). */
  returnTo?: string;
  /** The overlay variant: the same person unlocked; the layer closes. */
  onUnlocked?: () => void;
  variant: "page" | "overlay";
  /** Google's `?error=`, already worded (page variant). */
  initialError?: string | null;
  /** The heading, focused when the overlay opens. */
  headingRef?: Ref<HTMLHeadingElement>;
  headingId?: string;
  /** The padlock closes as it appears (the timer locked a visible screen). */
  animateLock?: boolean;
};

/**
 * "Prumo bloqueado" (doc 02 §6.1, Desbloquear): the PIN, when the account
 * has one, keeps the same session (unlockWithPinAction); otherwise, or after
 * "Esqueci o PIN", confirm with a passkey, the password or Google that it is
 * still you. Signing in again creates a new session (Better Auth), and the
 * server ends the locked one. Another account's passkey goes to Início with
 * a full page load; the same person on the page variant goes back with a
 * full load too, and on the overlay stays, with everything typed under it
 * (the data in memory is theirs).
 */
export function UnlockPanel({
  userId,
  name,
  email,
  minutes,
  hasPasskey,
  google,
  pin = { status: "none" },
  returnTo = "/inicio",
  onUnlocked,
  variant,
  initialError = null,
  headingRef,
  headingId,
  animateLock = false,
}: UnlockPanelProps) {
  const ids = useId();
  const passwordId = `${ids}-password`;
  const errorId = `${ids}-error`;
  const [passkeySupported, setPasskeySupported] = useState(true);
  const passkeyFirst = hasPasskey && passkeySupported;
  const [showPassword, setShowPassword] = useState(!passkeyFirst);
  const [reveal, setReveal] = useState(false);
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<string | null>(null);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);
  const [socialError, setSocialError] = useState<string | null>(initialError);
  const [unlocked, setUnlocked] = useState(false);
  // The padlock starts open and closes, only when the timer locked a
  // visible screen; never on the server's first render.
  const [closed, setClosed] = useState(!animateLock);
  const passwordRef = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const [mode, setMode] = useState<Mode>(() => initialMode(pin));
  // The fallback came from "Esqueci o PIN" or a blocked PIN: a sign-in of
  // the same person then offers a new PIN.
  const [forgot, setForgot] = useState(pin.status === "blocked");
  const [pinUsable, setPinUsable] = useState(pin.status === "ready");
  const [pinNotice, setPinNotice] = useState<string | null>(
    pin.status === "blocked" ? pinBlockedMessage(hasPasskey) : null,
  );
  const [pinValue, setPinValue] = useState("");
  const [pinInvalid, setPinInvalid] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [newPinStep, setNewPinStep] = useState<"first" | "confirm">("first");
  const [firstPin, setFirstPin] = useState("");
  const [announce, setAnnounce] = useState("Desbloqueado.");
  const localHeading = useRef<HTMLHeadingElement | null>(null);
  const modeChanged = useRef(false);
  const setHeading = (element: HTMLHeadingElement | null) => {
    localHeading.current = element;
    if (typeof headingRef === "function") headingRef(element);
    else if (headingRef) headingRef.current = element;
  };

  // A new mode takes the focus to its heading (never on the first render).
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on each mode change
  useEffect(() => {
    if (!modeChanged.current) {
      modeChanged.current = true;
      return;
    }
    localHeading.current?.focus();
  }, [mode]);

  useEffect(() => {
    if (typeof window !== "undefined" && !window.PublicKeyCredential) {
      setPasskeySupported(false);
      setShowPassword(true);
    }
  }, []);

  useEffect(() => {
    if (closed) return;
    const timer = window.setTimeout(() => setClosed(true), 0);
    return () => window.clearTimeout(timer);
  }, [closed]);

  /** The same person is unlocked: back to the page, or the layer closes. */
  const complete = () => {
    if (done.current) return;
    done.current = true;
    if (variant === "page") {
      window.location.replace(returnTo);
      return;
    }
    setUnlocked(true);
    setPending(null);
    onUnlocked?.();
  };

  /** A sign-in (passkey, password) succeeded for `signedInId`. */
  const finish = (signedInId: string | undefined) => {
    if (done.current) return;
    if (signedInId !== userId) {
      done.current = true;
      // Another account: nothing of this one may stay in memory.
      window.location.replace("/inicio");
      return;
    }
    if (forgot && mode === "fallback") {
      // The sign-in cleared the wrong attempts; now a new PIN.
      setPending(null);
      setPinValue("");
      setPinError(null);
      setPinInvalid(false);
      setNewPinStep("first");
      setMode("new-pin");
      return;
    }
    complete();
  };

  const pinWrong = (message: string) => {
    setPinError(message);
    setPinInvalid(true);
  };

  const changePin = (next: string) => {
    setPinValue(next);
    if (next !== "") {
      setPinInvalid(false);
      setPinError(null);
    }
  };

  const toFallback = (options: { forgot: boolean; notice?: string | null }) => {
    clearErrors();
    setPinError(null);
    setPinValue("");
    setPinInvalid(false);
    setForgot(options.forgot);
    setPinNotice(options.notice ?? null);
    setMode("fallback");
  };

  const unlockWithPin = async (value: string) => {
    if (pending) return;
    setPinError(null);
    setPending("pin");
    try {
      const result = (await unlockWithPinAction({ pin: value }))?.data;
      if (!result) {
        setPinError(PIN_UNLOCK_FAILED);
        setPinValue("");
        return;
      }
      switch (result.status) {
        case "unlocked":
        case "active":
          complete();
          return;
        case "signed-out":
          done.current = true;
          window.location.replace("/entrar");
          return;
        case "wrong":
          pinWrong(pinWrongMessage(result.attemptsLeft, hasPasskey));
          return;
        case "blocked":
          setPinUsable(false);
          toFallback({ forgot: true, notice: pinBlockedMessage(hasPasskey) });
          return;
        case "no-pin":
          setPinUsable(false);
          toFallback({ forgot: false });
          return;
        case "throttled":
          setPinError(pinThrottledMessage(result.retryAfterSeconds));
          setPinValue("");
          return;
      }
    } catch {
      setPinError(PIN_UNLOCK_FAILED);
      setPinValue("");
    } finally {
      if (!done.current) setPending(null);
    }
  };

  const completeNewPin = async (value: string) => {
    if (pending) return;
    if (newPinStep === "first") {
      if (pinWeakness(value)) {
        pinWrong(PIN_WEAK_MESSAGE);
        return;
      }
      setFirstPin(value);
      setPinValue("");
      setPinError(null);
      setNewPinStep("confirm");
      return;
    }
    if (value !== firstPin) {
      setFirstPin("");
      setNewPinStep("first");
      pinWrong(PIN_MISMATCH_MESSAGE);
      return;
    }
    setPending("new-pin");
    try {
      const result = await setPinAction({ pin: value });
      if (result?.data?.status === "saved") {
        setAnnounce("PIN criado. Desbloqueado.");
        complete();
        return;
      }
      setFirstPin("");
      setNewPinStep("first");
      setPinValue("");
      setPinError(result?.serverError ?? PIN_SAVE_FAILED);
    } catch {
      setFirstPin("");
      setNewPinStep("first");
      setPinValue("");
      setPinError(PIN_SAVE_FAILED);
    } finally {
      if (!done.current) setPending(null);
    }
  };

  const clearErrors = () => {
    setError(null);
    setPasskeyError(null);
    setSocialError(null);
  };

  const unlockWithPasskey = async () => {
    clearErrors();
    setPending("passkey");
    try {
      const result = await authClient.signIn.passkey();
      if (result?.error) {
        const { status, name: errorName } = result.error as {
          status?: number;
          name?: string;
        };
        const code = "code" in result.error ? result.error.code : undefined;
        if (isPasskeyCancel({ name: errorName, code })) return;
        const message = passkeyErrorMessage({ status, code });
        setPasskeyError(
          message === SIGN_IN_UNAVAILABLE ? PASSKEY_FAILED : message,
        );
        return;
      }
      finish(result?.data?.user.id);
    } catch (thrown) {
      if (!isPasskeyCancel(thrown as { name?: string })) {
        setPasskeyError(PASSKEY_FAILED);
      }
    } finally {
      if (!done.current) setPending(null);
    }
  };

  const unlockWithPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearErrors();
    if (!password) {
      setError(EMPTY_PASSWORD);
      passwordRef.current?.focus();
      return;
    }
    setPending("password");
    try {
      const { data, error: signInError } = await authClient.signIn.email({
        email,
        password,
      });
      if (signInError) {
        setError(
          signInError.status === 401
            ? WRONG_PASSWORD
            : (loginErrorMessage(signInError) ?? SIGN_IN_UNAVAILABLE),
        );
        passwordRef.current?.focus();
        return;
      }
      setPassword("");
      finish(data?.user.id);
    } catch {
      setError(SIGN_IN_UNAVAILABLE);
    } finally {
      if (!done.current) setPending(null);
    }
  };

  // Leaves for Google with a full page load, and comes back to where it
  // was (or to the unlock screen with the error).
  const unlockWithGoogle = async () => {
    clearErrors();
    setPending("google");
    const target =
      variant === "page"
        ? returnTo
        : `${window.location.pathname}${window.location.search}`;
    let leaving = false;
    try {
      const { error: startError } = await authClient.signIn.social({
        provider: "google",
        callbackURL: target,
        errorCallbackURL: unlockPath(target),
      });
      if (startError) {
        setSocialError(
          startError.status === 429
            ? loginErrorMessage({ status: 429 })
            : startError.code === SOCIAL_SIGN_IN_OFF
              ? SOCIAL_SIGN_IN_OFF_MESSAGE
              : SIGN_IN_UNAVAILABLE,
        );
        return;
      }
      leaving = true;
    } catch {
      setSocialError(SIGN_IN_UNAVAILABLE);
    } finally {
      if (!leaving) setPending(null);
    }
  };

  const signOut = async () => {
    clearErrors();
    setPending("sign-out");
    if (await signOutTo("/entrar")) return;
    setError("Não foi possível sair. Tente de novo.");
    setPending(null);
  };

  const openPassword = () => {
    setShowPassword(true);
    // After it renders.
    window.setTimeout(() => passwordRef.current?.focus(), 0);
  };

  const busy = pending !== null || unlocked;
  const passkeyAvailable = hasPasskey && passkeySupported;
  const lead =
    mode === "pin"
      ? "Digite seu PIN."
      : forgot
        ? `Confirme com ${passkeyAvailable ? "a passkey ou a senha" : "a senha"}. Depois, você cria um PIN novo.`
        : "Confirme que é você.";

  const pinStatus =
    pending === "pin" || pending === "new-pin" ? (
      <span className="text-callout text-fg-2" aria-hidden="true">
        {pending === "pin" ? "Verificando…" : "Salvando…"}
      </span>
    ) : (
      <FieldError id={`${errorId}-pin`} className="justify-center">
        {pinError}
      </FieldError>
    );

  return (
    <div className="flex min-h-full flex-1 flex-col gap-6 sm:min-h-0 sm:flex-none sm:rounded-card sm:bg-surface sm:p-8 sm:shadow-card [@media(max-height:800px)]:gap-4 [@media(max-height:700px)]:gap-3">
      <div
        aria-hidden="true"
        className="flex items-center justify-center gap-2 [@media(max-height:700px)]:hidden"
      >
        <BrandMark />
        <span className="font-bold text-[17px] text-fg">Prumo</span>
      </div>
      <header className="flex flex-col items-center gap-1 text-center">
        {mode === "new-pin" ? (
          <PadlockIcon open={unlocked || !closed} />
        ) : (
          <div className="relative grid size-16 place-items-center rounded-full bg-surface-2 font-semibold text-fg text-title-2 [@media(max-height:800px)]:size-12">
            <span aria-hidden="true">
              {(name.trim()[0] ?? email[0] ?? "?").toUpperCase()}
            </span>
            <PadlockIcon badge open={unlocked || !closed} />
          </div>
        )}
        {mode === "new-pin" ? null : (
          <>
            <span className="mt-2 break-words text-fg text-headline">
              {name}
            </span>
            <span className="break-words text-caption text-fg-3" title={email}>
              <BreakableEmail email={email} />
            </span>
          </>
        )}
        <h1
          ref={setHeading}
          id={headingId}
          tabIndex={-1}
          className={cn(
            "mt-4 w-full break-words text-balance text-fg outline-none",
            variant === "page"
              ? "text-title-2 sm:text-title-1"
              : "text-title-2",
          )}
        >
          {mode === "new-pin" ? "Crie um PIN novo" : "Prumo bloqueado"}
        </h1>
        {mode === "new-pin" ? (
          <p
            id={`${ids}-pin-label`}
            className="text-balance text-body text-fg-2"
          >
            {newPinStep === "first"
              ? "São 6 números para desbloquear o Prumo."
              : "Digite o PIN de novo."}
          </p>
        ) : (
          <>
            <p className="text-balance text-body text-fg-2">{lead}</p>
            <p className="text-caption text-fg-3 [@media(max-height:700px)]:hidden">
              Bloqueado após {idleLockLabel(minutes)} sem uso.
            </p>
          </>
        )}
      </header>

      {mode === "pin" ? (
        <section className="mt-auto flex flex-col items-center gap-3 [@media(max-height:800px)]:gap-2">
          <span id={`${ids}-pin-label`} className="sr-only">
            PIN
          </span>
          <PinPad
            value={pinValue}
            onChange={changePin}
            onComplete={unlockWithPin}
            disabled={busy}
            invalid={pinInvalid}
            labelId={`${ids}-pin-label`}
            status={pinStatus}
            verifying={pending === "pin"}
            autoFocus
          />
          <FieldError id={`${errorId}-passkey`}>{passkeyError}</FieldError>
          <div className="flex flex-wrap justify-center gap-x-2">
            {passkeyAvailable ? (
              <Button
                type="button"
                variant="ghost"
                size="md"
                loading={pending === "passkey"}
                disabled={busy}
                onClick={unlockWithPasskey}
              >
                Usar passkey
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={busy}
              onClick={() => toFallback({ forgot: true })}
            >
              Esqueci o PIN
            </Button>
          </div>
        </section>
      ) : mode === "new-pin" ? (
        <section className="mt-auto flex flex-col items-center gap-4">
          <PinPad
            key={newPinStep}
            value={pinValue}
            onChange={changePin}
            onComplete={completeNewPin}
            disabled={busy}
            invalid={pinInvalid}
            labelId={`${ids}-pin-label`}
            status={pinStatus}
            verifying={pending === "new-pin"}
          />
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="w-full"
            disabled={busy}
            onClick={complete}
          >
            Agora não
          </Button>
        </section>
      ) : (
        <>
          {pinNotice ? (
            <output className="block rounded-control bg-warning-soft p-3 text-callout text-fg">
              {pinNotice}
            </output>
          ) : null}
          <div className="flex flex-col gap-3">
            <FieldError id={`${errorId}-social`}>{socialError}</FieldError>
            {passkeyFirst ? (
              <>
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  loading={pending === "passkey"}
                  disabled={busy}
                  onClick={unlockWithPasskey}
                  aria-describedby={
                    passkeyError ? `${errorId}-passkey` : undefined
                  }
                >
                  <svg
                    aria-hidden="true"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M2 18v3c0 .6.4 1 1 1h4v-3h3v-3h2l1.4-1.4a6.5 6.5 0 1 0-4-4Z" />
                    <circle cx="16.5" cy="7.5" r=".5" fill="currentColor" />
                  </svg>
                  Desbloquear com passkey
                </Button>
                <FieldError id={`${errorId}-passkey`}>
                  {passkeyError}
                </FieldError>
              </>
            ) : null}
            {google ? (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full"
                loading={pending === "google"}
                disabled={busy}
                onClick={unlockWithGoogle}
              >
                <GoogleMark />
                Continuar com o Google
              </Button>
            ) : null}
            {passkeyFirst && !showPassword ? (
              <Button
                type="button"
                variant="ghost"
                size="lg"
                className="w-full"
                disabled={busy}
                onClick={openPassword}
              >
                Usar senha
              </Button>
            ) : null}
          </div>

          {showPassword ? (
            <form
              className="flex flex-col gap-4"
              onSubmit={unlockWithPassword}
              noValidate
            >
              {/* For the password manager: the account is the session's. */}
              <input
                type="email"
                name="username"
                autoComplete="username"
                value={email}
                readOnly
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
              />
              <div className="flex flex-col gap-2">
                <Label htmlFor={passwordId}>Senha</Label>
                <div className="relative">
                  <Input
                    ref={passwordRef}
                    id={passwordId}
                    name="password"
                    type={reveal ? "text" : "password"}
                    autoComplete="current-password"
                    enterKeyHint="go"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    className="pr-13"
                  />
                  <button
                    type="button"
                    onClick={() => setReveal((value) => !value)}
                    aria-label={reveal ? "Ocultar senha" : "Mostrar senha"}
                    aria-pressed={reveal}
                    className="absolute inset-y-0 right-1 my-auto flex size-11 items-center justify-center rounded-full text-fg-2 hover:bg-surface-2 [&_svg]:size-5"
                  >
                    {reveal ? (
                      <EyeOff aria-hidden="true" />
                    ) : (
                      <Eye aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
              <FieldError id={errorId}>{error}</FieldError>
              <Button
                type="submit"
                variant={passkeyFirst ? "secondary" : "primary"}
                size="lg"
                className="w-full"
                loading={pending === "password"}
                disabled={busy}
              >
                Desbloquear
              </Button>
            </form>
          ) : (
            <FieldError id={errorId}>{error}</FieldError>
          )}
          {forgot && pinUsable ? (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              className="w-full"
              disabled={busy}
              onClick={() => {
                clearErrors();
                setForgot(false);
                setMode("pin");
              }}
            >
              Voltar para o PIN
            </Button>
          ) : null}
        </>
      )}

      {mode === "new-pin" ? null : (
        <footer className="flex flex-col items-center gap-2 pt-2 sm:border-border sm:border-t sm:pt-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            loading={pending === "sign-out"}
            disabled={busy}
            onClick={signOut}
          >
            Não é você? Sair
          </Button>
          {mode === "fallback" ? (
            <p className="text-balance text-center text-caption text-fg-3">
              Sem como confirmar? Saia e peça a quem administra o app um link
              para redefinir o acesso.
            </p>
          ) : null}
        </footer>
      )}

      <output className="sr-only" aria-live="polite">
        {unlocked ? announce : ""}
      </output>
    </div>
  );
}

/**
 * The e-mail with line-break opportunities before "@" and each dot, so a long
 * one wraps there (large text, narrow screens) and not mid-word; a single part
 * longer than the line still breaks (overflow-wrap).
 */
function BreakableEmail({ email }: { email: string }) {
  const parts = email.split(/(?=[@.])/);
  return (
    <>
      {parts.map((part, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the parts are static text
        <span key={index}>
          {index > 0 ? <wbr /> : null}
          {part}
        </span>
      ))}
    </>
  );
}

/** The padlock in its --primary-soft disc (a badge on the avatar, or alone in new-pin): closes as it locks, opens as it unlocks. */
function PadlockIcon({
  open,
  badge = false,
}: {
  open: boolean;
  badge?: boolean;
}) {
  const reduce = useReducedMotion() === true;
  const swap = {
    duration: (reduce ? REDUCED_FADE_MS : ICON_SWAP_MS) / 1000,
    ease: EASE_STANDARD,
  };
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid place-items-center rounded-full bg-primary-soft text-on-primary-soft",
        badge
          ? "absolute -right-1 -bottom-1 size-6 ring-2 ring-bg sm:ring-surface [&_svg]:size-3.5"
          : "size-12 [&_svg]:size-6",
      )}
    >
      <AnimatePresence initial={false}>
        <m.span
          key={open ? "open" : "closed"}
          className="flex [grid-area:1/1]"
          initial={
            reduce
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  scale: open ? ICON_UNLOCK_SCALE : ICON_ENTER_SCALE,
                }
          }
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, transition: swap }}
          transition={swap}
        >
          {open ? <LockKeyholeOpen /> : <LockKeyhole />}
        </m.span>
      </AnimatePresence>
    </span>
  );
}
