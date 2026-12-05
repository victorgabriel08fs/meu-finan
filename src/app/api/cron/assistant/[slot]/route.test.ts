import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const runAssistantJob = vi.fn();
vi.mock("@/server/jobs/assistant", () => ({
  ASSISTANT_JOB: "assistant",
  runAssistantJob: (...args: unknown[]) => runAssistantJob(...args),
}));
const recordRejectedCronCall = vi.fn(async () => {});
vi.mock("@/server/jobs/job-run-store", () => ({
  recordRejectedCronCall: (...args: unknown[]) =>
    recordRejectedCronCall(...(args as [])),
}));
const captureServerMessage = vi.fn();
const captureServerError = vi.fn();
vi.mock("@/server/observability/sentry", () => ({
  captureServerMessage: (...args: unknown[]) => captureServerMessage(...args),
  captureServerError: (...args: unknown[]) => captureServerError(...args),
}));

const SECRET = "c".repeat(40);
const { GET } = await import("./route");

const call = (
  slot: string,
  { secret = SECRET as string | null, userAgent = "vercel-cron/1.0" } = {},
) =>
  GET(
    new Request(`http://localhost/api/cron/assistant/${slot}`, {
      headers: {
        ...(secret ? { authorization: `Bearer ${secret}` } : {}),
        "user-agent": userAgent,
      },
    }),
    { params: Promise.resolve({ slot }) },
  );

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("GET /api/cron/assistant/[slot]", () => {
  it("refuses without the secret or with a wrong one, before looking at the slot", async () => {
    expect((await call("20", { secret: null })).status).toBe(401);
    expect((await call("99", { secret: "errado" })).status).toBe(401);
    expect(runAssistantJob).not.toHaveBeenCalled();
  });

  it("records a refused call from Vercel under the assistant job", async () => {
    await call("20", { secret: "errado" });
    expect(recordRejectedCronCall).toHaveBeenCalledWith("assistant");
    expect(captureServerMessage).toHaveBeenCalledWith(
      "cron.assistant.rejected",
      "error",
    );
    vi.clearAllMocks();
    await call("20", { secret: "errado", userAgent: "curl/8" });
    expect(recordRejectedCronCall).not.toHaveBeenCalled();
  });

  it("answers 404 to a slot that is not a cron's", async () => {
    for (const slot of ["15", "014", "x"]) {
      const response = await call(slot);
      expect(response.status, slot).toBe(404);
      expect(await response.json()).toEqual({
        ok: false,
        error: { code: "NOT_FOUND", message: "Não encontrado." },
      });
    }
    expect(runAssistantJob).not.toHaveBeenCalled();
  });

  it("runs the job and reports a failed step by name only", async () => {
    runAssistantJob.mockResolvedValue({
      status: "partial",
      durationMs: 1000,
      steps: [
        {
          name: "sendAssistantReminders",
          status: "partial",
          error: "2 errors",
        },
      ],
    });
    const response = await call("20");
    expect(response.status).toBe(200);
    expect(runAssistantJob).toHaveBeenCalledWith({ trigger: "cron" });
    expect(captureServerMessage).toHaveBeenCalledWith(
      "cron.assistant.step_failed",
      "warning",
      { job: "assistant", step: "sendAssistantReminders" },
    );
    await call("14", { userAgent: "curl/8" });
    expect(runAssistantJob).toHaveBeenLastCalledWith({ trigger: "manual" });
  });

  it("answers 500 when the job crashes", async () => {
    runAssistantJob.mockRejectedValue(new Error("boom"));
    const response = await call("22");
    expect(response.status).toBe(500);
    expect(captureServerError).toHaveBeenCalled();
  });
});
