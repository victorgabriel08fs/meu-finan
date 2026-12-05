import { isAssistantCronSlot } from "@/lib/notifications/assistant";
import { readServerEnv } from "@/server/env";
import { ASSISTANT_JOB, runAssistantJob } from "@/server/jobs/assistant";
import { isAuthorizedCronRequest } from "@/server/jobs/cron-auth";
import { recordRejectedCronCall } from "@/server/jobs/job-run-store";
import { logEvent } from "@/server/observability/log";
import {
  captureServerError,
  captureServerMessage,
} from "@/server/observability/sentry";

export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * The Assistente's notices, called by Vercel Cron in production at each hour
 * a person can choose (vercel.json, ASSISTANT_CRON_SLOTS) with
 * `Authorization: Bearer <CRON_SECRET>`. Outside the session check on
 * purpose: the cron secret is its only credential, and it fails closed. The
 * slot only validates the call: every run sends what is due by each
 * person's own clock (src/server/assistant-reminders.ts). No
 * generateStaticParams: the handler reads the request first, so it is
 * never prerendered.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/cron/assistant/[slot]">,
): Promise<Response> {
  const authorization = request.headers.get("authorization");
  // Only a label of who called (the secret is the credential).
  const fromVercel = (request.headers.get("user-agent") ?? "").startsWith(
    "vercel-cron/",
  );
  if (!isAuthorizedCronRequest(authorization, cronSecret())) {
    if (fromVercel) {
      await recordRejectedCronCall(ASSISTANT_JOB);
      logEvent("cron.assistant.rejected", {}, "error");
      captureServerMessage("cron.assistant.rejected", "error");
    }
    return Response.json(
      {
        ok: false,
        error: { code: "UNAUTHORIZED", message: "Não autorizado." },
      },
      { status: 401, headers: NO_STORE },
    );
  }

  const { slot } = await params;
  if (!isAssistantCronSlot(slot)) {
    return Response.json(
      { ok: false, error: { code: "NOT_FOUND", message: "Não encontrado." } },
      { status: 404, headers: NO_STORE },
    );
  }

  try {
    const trigger = fromVercel ? "cron" : "manual";
    const summary = await runAssistantJob({ trigger });
    const failed = summary.status === "failed";
    const failedSteps = summary.steps.filter(
      (step) => step.status === "failed" || step.status === "partial",
    );
    // Only the step name goes out; the error text stays in job_runs.
    for (const step of failedSteps) {
      captureServerMessage(
        "cron.assistant.step_failed",
        failed ? "error" : "warning",
        { job: ASSISTANT_JOB, step: step.name },
      );
    }
    logEvent(
      "cron.assistant.finished",
      {
        status: summary.status,
        durationMs: summary.durationMs,
        trigger,
        slot: Number(slot),
      },
      summary.status === "ok" ? "info" : "error",
    );
    return Response.json(
      { ok: !failed, ...summary },
      { status: failed ? 500 : 200, headers: NO_STORE },
    );
  } catch (error) {
    console.error("[cron] the assistant job crashed", error);
    captureServerError(error, { job: ASSISTANT_JOB });
    return Response.json(
      {
        ok: false,
        error: {
          code: "INTERNAL",
          message: "Os avisos do Assistente falharam.",
        },
      },
      { status: 500, headers: NO_STORE },
    );
  }
}

function cronSecret(): string | undefined {
  try {
    const secret = readServerEnv("CRON_SECRET");
    if (secret === undefined)
      console.warn("[cron] CRON_SECRET is not set; refusing the request");
    return secret;
  } catch (error) {
    console.error("[cron]", error instanceof Error ? error.message : error);
    return undefined;
  }
}
