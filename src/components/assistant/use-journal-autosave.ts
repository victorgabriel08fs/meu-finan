"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { JOURNAL_CONFLICT } from "@/lib/journal/messages";
import { JOURNAL_AUTOSAVE_MS, type JournalFields } from "@/lib/journal/rules";
import { SESSION_LOCKED_MESSAGE } from "@/lib/security/idle-lock";
import { saveJournalEntryAction } from "@/server/actions/journal";
import {
  type AutosaveState,
  autosaveReducer,
  initialAutosave,
  retryDelay,
  type SaveFailure,
  shouldWarnOnLeave,
} from "./journal-autosave-state";

export type JournalAutosave = {
  fields: JournalFields;
  state: AutosaveState;
  setField: (key: keyof JournalFields, value: string) => void;
  /** Sends what is pending now (blur of a field). */
  flush: () => void;
  /** Tries again after a failure ("Tentar de novo"). */
  retry: () => void;
  /** Replaces what the editor holds (deleted, or put back by "Desfazer"). */
  reset: (fields: JournalFields, revision: number, at: string | null) => void;
  /** Whether a save is on its way. */
  busy: () => boolean;
};

/**
 * Autosave of a Diário page on the server, never on the device: a pause of
 * JOURNAL_AUTOSAVE_MS after typing sends the page, one request at a time
 * (an edit during one sends again after it, with the new revision). Blur,
 * hiding the page, leaving it and unmounting send at once. A network failure
 * or a locked session retries by JOURNAL_RETRY_MS and on coming back to the
 * page; a conflict stops it. The text never goes to localStorage,
 * sessionStorage or IndexedDB.
 */
export function useJournalAutosave({
  day,
  initial,
  initialRevision,
  initialSavedAt,
}: {
  day: string;
  initial: JournalFields;
  initialRevision: number;
  initialSavedAt: string | null;
}): JournalAutosave {
  const [fields, setFields] = useState(initial);
  const [state, dispatch] = useReducer(
    autosaveReducer,
    initialAutosave(initialRevision, initialSavedAt),
  );
  const fieldsRef = useRef(initial);
  const revisionRef = useRef(initialRevision);
  const stateRef = useRef(state);
  stateRef.current = state;
  const inFlight = useRef(false);
  /** Edits not yet in a request. */
  const unsent = useRef(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failures = useRef(0);
  const sendRef = useRef<() => void>(() => {});

  const clearTimers = useCallback(() => {
    if (debounce.current) clearTimeout(debounce.current);
    if (retryTimer.current) clearTimeout(retryTimer.current);
    debounce.current = null;
    retryTimer.current = null;
  }, []);

  const send = useCallback(async () => {
    if (inFlight.current || !unsent.current) return;
    if (stateRef.current.status === "conflict") return;
    clearTimers();
    inFlight.current = true;
    unsent.current = false;
    const snapshot = fieldsRef.current;
    dispatch({ type: "start" });
    let failure: SaveFailure | null = null;
    try {
      const result = await saveJournalEntryAction({
        day,
        revision: revisionRef.current,
        ...snapshot,
      });
      if (result?.data) {
        revisionRef.current = result.data.revision;
        failures.current = 0;
        dispatch({
          type: "success",
          revision: result.data.revision,
          at: result.data.updatedAt,
        });
      } else if (result?.serverError === JOURNAL_CONFLICT) {
        failure = "conflict";
      } else if (result?.serverError === SESSION_LOCKED_MESSAGE) {
        failure = "locked";
      } else {
        failure = "validation";
      }
    } catch {
      failure = "network";
    }
    inFlight.current = false;
    if (failure) {
      unsent.current = true;
      failures.current += 1;
      dispatch({ type: "failure", kind: failure });
      const delay = retryDelay(failures.current, failure);
      if (delay !== null) {
        retryTimer.current = setTimeout(() => sendRef.current(), delay);
      }
      return;
    }
    // Typed while the request was on its way: send that too.
    if (unsent.current) sendRef.current();
  }, [day, clearTimers]);

  sendRef.current = () => void send();

  const setField = useCallback((key: keyof JournalFields, value: string) => {
    const next = { ...fieldsRef.current, [key]: value === "" ? null : value };
    fieldsRef.current = next;
    setFields(next);
    unsent.current = true;
    dispatch({ type: "edit" });
    if (stateRef.current.status === "conflict") return;
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => sendRef.current(), JOURNAL_AUTOSAVE_MS);
  }, []);

  const flush = useCallback(() => sendRef.current(), []);

  const retry = useCallback(() => {
    if (stateRef.current.status !== "error") return;
    dispatch({ type: "retry" });
    sendRef.current();
  }, []);

  const reset = useCallback(
    (next: JournalFields, revision: number, at: string | null) => {
      clearTimers();
      fieldsRef.current = next;
      revisionRef.current = revision;
      unsent.current = false;
      failures.current = 0;
      setFields(next);
      dispatch({ type: "reset", revision, at });
    },
    [clearTimers],
  );

  const busy = useCallback(() => inFlight.current, []);

  useEffect(() => {
    function onHidden() {
      if (document.visibilityState === "hidden") sendRef.current();
      else if (stateRef.current.status === "error") {
        dispatch({ type: "retry" });
        sendRef.current();
      }
    }
    function onFocus() {
      if (stateRef.current.status !== "error") return;
      dispatch({ type: "retry" });
      sendRef.current();
    }
    function onPageHide() {
      sendRef.current();
    }
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (!shouldWarnOnLeave(stateRef.current.status) && !unsent.current) {
        return;
      }
      sendRef.current();
      event.preventDefault();
    }
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, []);

  // Leaving the editor inside the app: send what is pending.
  useEffect(
    () => () => {
      clearTimers();
      sendRef.current();
    },
    [clearTimers],
  );

  return { fields, state, setField, flush, retry, reset, busy };
}
