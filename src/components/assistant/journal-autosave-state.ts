/**
 * State of the Diário's autosave, pure so it can be tested: what the indicator
 * shows, which revision the editor holds and when to try again. The hook
 * (use-journal-autosave.ts) owns the timers and the requests.
 */
import { JOURNAL_RETRY_MS } from "@/lib/journal/rules";

export type SaveStatus =
  | "idle"
  | "dirty"
  | "saving"
  | "saved"
  | "error"
  | "conflict";

export type SaveFailure = "network" | "locked" | "validation" | "conflict";

export type AutosaveState = {
  status: SaveStatus;
  /** The revision of the page as the server last confirmed it; 0 = none. */
  revision: number;
  /** Failed attempts in a row. */
  attempt: number;
  /** An edit came in while a save was on its way: send again after it. */
  pending: boolean;
  /** Last successful save (ISO), for "Salvo às 21:14". */
  savedAt: string | null;
  /** The last failure, while status is "error" or "conflict". */
  failure: SaveFailure | null;
  /** The last success came after a failure ("Salvo de novo."). */
  recovered: boolean;
};

export type AutosaveEvent =
  | { type: "edit" }
  | { type: "start" }
  | { type: "success"; revision: number; at: string | null }
  | { type: "failure"; kind: SaveFailure }
  | { type: "retry" }
  | { type: "reset"; revision: number; at: string | null };

export function initialAutosave(
  revision: number,
  savedAt: string | null,
): AutosaveState {
  return {
    status: "idle",
    revision,
    attempt: 0,
    pending: false,
    savedAt,
    failure: null,
    recovered: false,
  };
}

export function autosaveReducer(
  state: AutosaveState,
  event: AutosaveEvent,
): AutosaveState {
  if (event.type === "reset") return initialAutosave(event.revision, event.at);
  // A conflict stops everything until the page is reloaded.
  if (state.status === "conflict") return state;
  switch (event.type) {
    case "edit":
      return state.status === "saving"
        ? { ...state, pending: true }
        : { ...state, status: state.status === "error" ? "error" : "dirty" };
    case "start":
      return { ...state, status: "saving", pending: false };
    case "success":
      return {
        ...state,
        status: state.pending ? "dirty" : "saved",
        revision: event.revision,
        savedAt: event.at,
        attempt: 0,
        failure: null,
        recovered: state.attempt > 0,
      };
    case "failure":
      return {
        ...state,
        status: event.kind === "conflict" ? "conflict" : "error",
        attempt: state.attempt + 1,
        pending: false,
        failure: event.kind,
        recovered: false,
      };
    case "retry":
      return state.status === "error" ? { ...state, status: "dirty" } : state;
  }
}

/**
 * Milliseconds before the automatic retry after the `attempt`th failure in a
 * row, or null when only a tap tries again. A refusal of the input is never
 * retried by itself.
 */
export function retryDelay(
  attempt: number,
  failure: SaveFailure | null = "network",
): number | null {
  if (failure !== "network" && failure !== "locked") return null;
  return JOURNAL_RETRY_MS[attempt - 1] ?? null;
}

/** Whether leaving the page now would lose text. */
export function shouldWarnOnLeave(status: SaveStatus): boolean {
  return status === "dirty" || status === "saving" || status === "error";
}
