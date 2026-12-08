"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { idleLockStorageKey, pulseIntervalMs } from "@/lib/security/idle-lock";
import type { PinStatus } from "@/lib/security/pin";
import { sessionPulseAction } from "@/server/actions/session-lock";
import { LockOverlay } from "./lock-overlay";
import { ICON_SWAP_MS, type LockEntrance } from "./motion";

/** setTimeout's longest delay. */
const MAX_DELAY_MS = 2 ** 31 - 1;
const INTERACTIONS = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

type Phase = "open" | "locked" | "leaving";

export type IdleLockGuardProps = {
  userId: string;
  name: string;
  email: string;
  minutes: number;
  /** Time left, as the server measured it (the device's clock never decides). */
  initialRemainingMs: number;
  hasPasskey: boolean;
  google: boolean;
  /** The account's unlock PIN (read when the page loaded). */
  pin: PinStatus;
};

function readDeadline(key: string): number | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const value = (JSON.parse(raw) as { deadline?: unknown }).deadline;
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function writeDeadline(key: string, deadline: number): void {
  try {
    window.localStorage.setItem(key, JSON.stringify({ deadline }));
  } catch {
    // Private mode or blocked storage: other tabs just learn it later.
  }
}

/**
 * Anticipates the idle lock on the device (doc 01 §11.3): the server decides,
 * this only covers the screen in time. The deadline always comes from the
 * time left the server answered; interactions report use at most once a
 * minute, more often for a short window (the pulse, pulseIntervalMs); coming back after the deadline covers the screen at
 * once; the tabs of the same account share the deadline (localStorage, by
 * user id), so unlocking one closes the others.
 */
export function IdleLockGuard({
  userId,
  name,
  email,
  minutes: initialMinutes,
  initialRemainingMs,
  hasPasskey,
  google,
  pin,
}: IdleLockGuardProps) {
  const router = useRouter();
  const storageKey = idleLockStorageKey(userId);
  const [phase, setPhase] = useState<Phase>("open");
  const [entrance, setEntrance] = useState<LockEntrance>("timer");
  const [minutes, setMinutes] = useState(initialMinutes);
  const deadline = useRef(Number.POSITIVE_INFINITY);
  const timer = useRef<number | undefined>(undefined);
  const lastPulse = useRef(0);
  const locked = useRef(false);
  const pulsing = useRef(false);
  // Read by the listeners without re-subscribing them.
  const pulseEvery = useRef(pulseIntervalMs(initialMinutes));
  pulseEvery.current = pulseIntervalMs(minutes);

  const clearTimer = useCallback(() => {
    if (timer.current !== undefined) window.clearTimeout(timer.current);
    timer.current = undefined;
  }, []);

  const lock = useCallback(
    (how: LockEntrance) => {
      if (locked.current) return;
      locked.current = true;
      clearTimer();
      if (how === "return") {
        // Covered before the browser paints the screen it is coming back to.
        flushSync(() => {
          setEntrance("return");
          setPhase("locked");
        });
      } else {
        setEntrance("timer");
        setPhase("locked");
      }
    },
    [clearTimer],
  );

  const arm = useCallback(() => {
    clearTimer();
    if (locked.current || !Number.isFinite(deadline.current)) return;
    const delay = Math.min(
      Math.max(deadline.current - Date.now(), 0),
      MAX_DELAY_MS,
    );
    timer.current = window.setTimeout(() => {
      if (Date.now() >= deadline.current) lock("timer");
      else arm();
    }, delay);
  }, [clearTimer, lock]);

  const setDeadline = useCallback(
    (next: number, share: boolean) => {
      deadline.current = next;
      if (share && Number.isFinite(next)) writeDeadline(storageKey, next);
      arm();
    },
    [arm, storageKey],
  );

  const unlockHere = useCallback(() => {
    // The heading's padlock opens first, then the layer leaves.
    window.setTimeout(() => setPhase("leaving"), ICON_SWAP_MS);
  }, []);

  const pulse = useCallback(async () => {
    if (pulsing.current) return;
    pulsing.current = true;
    lastPulse.current = Date.now();
    try {
      const result = (await sessionPulseAction())?.data;
      if (!result) return;
      if (result.status === "signed-out") {
        window.location.replace("/entrar");
        return;
      }
      if (result.status === "locked") {
        lock("timer");
        return;
      }
      if (!result.lock) {
        // The flag was turned off: nothing locks any more.
        setDeadline(Number.POSITIVE_INFINITY, false);
      } else {
        setMinutes(result.lock.minutes);
        setDeadline(Date.now() + result.lock.remainingMs, true);
      }
      // Unlocked in another tab (the cookie is shared): this one opens too.
      if (locked.current) unlockHere();
    } catch {
      // Offline: the server decides on the next request.
    } finally {
      pulsing.current = false;
    }
  }, [lock, setDeadline, unlockHere]);

  // The deadline the server measured while rendering (which counted as use).
  useEffect(() => {
    lastPulse.current = Date.now();
    setDeadline(Date.now() + initialRemainingMs, true);
    return clearTimer;
  }, [initialRemainingMs, setDeadline, clearTimer]);

  useEffect(() => {
    const visible = () => document.visibilityState === "visible";
    const onInteraction = () => {
      if (!visible() || locked.current) return;
      if (Date.now() >= deadline.current) {
        lock("return");
        return;
      }
      if (Date.now() - lastPulse.current >= pulseEvery.current) void pulse();
    };
    const onReturn = () => {
      if (!visible()) return;
      if (!locked.current && Date.now() >= deadline.current) {
        lock("return");
        return;
      }
      if (Date.now() - lastPulse.current >= pulseEvery.current) void pulse();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== storageKey || !event.newValue) return;
      const next = readDeadline(storageKey);
      if (next === null || next <= deadline.current) return;
      if (locked.current) {
        // Another tab may have unlocked: ask the server.
        void pulse();
        return;
      }
      setDeadline(next, false);
    };
    for (const type of INTERACTIONS) {
      window.addEventListener(type, onInteraction, {
        passive: true,
        capture: true,
      });
    }
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("pageshow", onReturn);
    window.addEventListener("focus", onReturn);
    window.addEventListener("storage", onStorage);
    return () => {
      for (const type of INTERACTIONS) {
        window.removeEventListener(type, onInteraction, { capture: true });
      }
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("pageshow", onReturn);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("storage", onStorage);
    };
  }, [lock, pulse, setDeadline, storageKey]);

  // The layer left: the same person, in the same session after the PIN or a
  // new one after signing in. The loaders read again; what was typed stays.
  const onClosed = () => {
    locked.current = false;
    lastPulse.current = Date.now();
    setPhase("open");
    setDeadline(Date.now() + minutes * 60_000, true);
    router.refresh();
  };

  if (phase === "open") return null;
  return (
    <LockOverlay
      userId={userId}
      name={name}
      email={email}
      minutes={minutes}
      hasPasskey={hasPasskey}
      google={google}
      pin={pin}
      entrance={entrance}
      leaving={phase === "leaving"}
      onUnlocked={unlockHere}
      onClosed={onClosed}
    />
  );
}
