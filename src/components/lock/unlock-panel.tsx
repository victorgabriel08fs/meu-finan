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
import { cn } from "@/lib/utils";
import {
  EASE_STANDARD,
  ICON_ENTER_SCALE,
  ICON_SWAP_MS,
  ICON_UNLOCK_SCALE,
  REDUCED_FADE_MS,
} from "./motion";

export const WRONG_PASSWORD = "Senha incorreta.";
export const EMPTY_PASSWORD = "Digite a senha.";
export const PASSKEY_FAILED =
  "Não foi possível confirmar com a passkey. Tente de novo.";

type Pending = "passkey" | "password" | "google" | "sign-out" | null;

export type UnlockPanelProps = {
  userId: string;
  name: string;
  email: string;
  /** The time that applies, for the sentence ("15 minutos"). */
  minutes: number;
  hasPasskey: boolean;
  /** Offers "Continuar com o Google" (linked, env and flag checked on the server). */
  google: boolean;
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
 * "Prumo bloqueado" (doc 02 §6.1, Desbloquear): confirm with a passkey, the
 * password or Google that it is still you. Signing in again creates a new
 * session (Better Auth), and the server ends the locked one. Another
 * account's passkey goes to Início with a full page load; the same person
 * on the page variant goes back with a full load too, and on the overlay
 * stays, with everything typed under it (the only sign-in without a reload:
 * the data in memory is theirs).
 */
export function UnlockPanel({
  userId,
  name,
  email,
  minutes,
  hasPasskey,
  google,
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

  const finish = (signedInId: string | undefined) => {
    if (done.current) return;
    done.current = true;
    if (signedInId !== userId) {
      // Another account: nothing of this one may stay in memory.
      window.location.replace("/inicio");
      return;
    }
    if (variant === "page") {
      window.location.replace(returnTo);
      return;
    }
    setUnlocked(true);
    setPending(null);
    onUnlocked?.();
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

  return (
    <div className="flex flex-col gap-6 rounded-card bg-surface p-6 shadow-card">
      <div className="flex flex-col items-start gap-4">
        <PadlockIcon open={unlocked || !closed} />
        <h1
          ref={headingRef}
          id={headingId}
          tabIndex={-1}
          className={cn(
            "w-full break-words pe-2 text-balance text-fg outline-none",
            variant === "page" ? "text-title-1" : "text-title-2",
          )}
        >
          Prumo bloqueado
        </h1>
        <p className="text-body text-fg-2">
          Por segurança, o Prumo bloqueia depois de {idleLockLabel(minutes)} sem
          uso. Confirme que é você para continuar.
        </p>
        <div className="flex w-full min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 font-semibold text-fg text-headline"
          >
            {(name.trim()[0] ?? email[0] ?? "?").toUpperCase()}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="break-words text-fg text-headline">{name}</span>
            <span className="break-words text-caption text-fg-3" title={email}>
              <BreakableEmail email={email} />
            </span>
          </span>
        </div>
      </div>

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
              aria-describedby={passkeyError ? `${errorId}-passkey` : undefined}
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
            <FieldError id={`${errorId}-passkey`}>{passkeyError}</FieldError>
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

      <div className="flex flex-col gap-3 border-border border-t pt-4">
        <Button
          type="button"
          variant="ghost"
          size="lg"
          className="w-full"
          loading={pending === "sign-out"}
          disabled={busy}
          onClick={signOut}
        >
          Não é você? Sair
        </Button>
        <p className="text-caption text-fg-3">
          Sem como confirmar? Saia e peça a quem administra o app um link para
          redefinir o acesso.
        </p>
      </div>

      <output className="sr-only" aria-live="polite">
        {unlocked ? "Desbloqueado." : ""}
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

/** The padlock in its --primary-soft disc: closes as it locks, opens as it unlocks. */
function PadlockIcon({ open }: { open: boolean }) {
  const reduce = useReducedMotion() === true;
  const swap = {
    duration: (reduce ? REDUCED_FADE_MS : ICON_SWAP_MS) / 1000,
    ease: EASE_STANDARD,
  };
  return (
    <span
      aria-hidden="true"
      className="grid size-14 place-items-center rounded-full bg-primary-soft text-on-primary-soft [&_svg]:size-7"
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
