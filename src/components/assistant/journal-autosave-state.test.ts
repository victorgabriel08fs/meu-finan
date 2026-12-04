import { describe, expect, it } from "vitest";
import {
  autosaveReducer,
  initialAutosave,
  retryDelay,
  shouldWarnOnLeave,
} from "./journal-autosave-state";

describe("autosaveReducer", () => {
  it("goes dirty, saving and saved with the new revision", () => {
    let state = initialAutosave(0, null);
    state = autosaveReducer(state, { type: "edit" });
    expect(state.status).toBe("dirty");
    state = autosaveReducer(state, { type: "start" });
    state = autosaveReducer(state, { type: "success", revision: 1, at: "x" });
    expect(state).toMatchObject({ status: "saved", revision: 1, savedAt: "x" });
  });

  it("keeps an edit made while saving pending", () => {
    let state = autosaveReducer(initialAutosave(1, null), { type: "start" });
    state = autosaveReducer(state, { type: "edit" });
    state = autosaveReducer(state, { type: "success", revision: 2, at: null });
    expect(state.status).toBe("dirty");
  });

  it("counts failures, recovers and stops on a conflict", () => {
    let state = autosaveReducer(initialAutosave(1, null), {
      type: "failure",
      kind: "network",
    });
    expect(state).toMatchObject({ status: "error", attempt: 1 });
    state = autosaveReducer(state, { type: "success", revision: 2, at: null });
    expect(state.recovered).toBe(true);
    state = autosaveReducer(state, { type: "failure", kind: "conflict" });
    expect(autosaveReducer(state, { type: "edit" }).status).toBe("conflict");
  });

  it("retries by the table, never a refused input", () => {
    expect(retryDelay(1)).toBe(2000);
    expect(retryDelay(3, "locked")).toBe(15000);
    expect(retryDelay(4)).toBeNull();
    expect(retryDelay(1, "validation")).toBeNull();
    expect(shouldWarnOnLeave("saving")).toBe(true);
    expect(shouldWarnOnLeave("saved")).toBe(false);
  });
});
