import "server-only";
import { dbJobRunStore } from "./job-run-store";
import { type JobRunSummary, type JobTrigger, runJob } from "./runner";
import { sendAssistantRemindersStep } from "./steps/send-assistant-reminders";

/**
 * The Assistente's notices, run by the crons of /api/cron/assistant/[slot]
 * (vercel.json). Recorded in job_runs under its own name: Administração ›
 * Rotina diária reads only the daily job.
 */
export const ASSISTANT_JOB = "assistant";

/** No step starts after 50 s, leaving time to record the run before maxDuration (60 s). */
export const ASSISTANT_TIME_BUDGET_MS = 50_000;

export function runAssistantJob(
  options: { trigger?: JobTrigger } = {},
): Promise<JobRunSummary> {
  return runJob({
    trigger: options.trigger ?? "manual",
    job: ASSISTANT_JOB,
    steps: [sendAssistantRemindersStep],
    store: dbJobRunStore,
    budgetMs: ASSISTANT_TIME_BUDGET_MS,
  });
}
