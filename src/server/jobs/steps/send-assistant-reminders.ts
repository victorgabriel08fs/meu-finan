import "server-only";
import {
  ASSISTANT_REMINDERS_DEADLINE_MS,
  type AssistantRemindersReport,
  sendAssistantReminders,
} from "@/server/assistant-reminders";
import { vapidKeys } from "@/server/push";
import type { JobStep } from "../runner";

const count = (value: number, one: string, many: string) =>
  `${value} ${value === 1 ? one : many}`;

/** What went wrong, in numbers only (the report never names anyone). */
function problems(report: AssistantRemindersReport): string[] {
  const list: string[] = [];
  if (report.notReached > 0) {
    list.push(
      `${count(report.notReached, "person", "people")} not reached before the deadline`,
    );
  }
  if (report.undelivered > 0) {
    list.push(
      `${count(report.undelivered, "notice", "notices")} not delivered to any device`,
    );
  }
  if (report.errors > 0) list.push(count(report.errors, "error", "errors"));
  return list;
}

/**
 * The Assistente's notices due now (Revisão da semana, Humor do dia, Hábitos
 * de hoje, Diário), once a day each, and the habit reminders at their own
 * hours (at most one per run and three a day). A second run sends only what
 * the earlier ones left.
 */
export const sendAssistantRemindersStep: JobStep = {
  name: "sendAssistantReminders",
  async run({ signal, startedAt }) {
    if (!vapidKeys()) {
      return { status: "skipped", reason: "Chaves VAPID não configuradas." };
    }
    const report = await sendAssistantReminders({
      now: startedAt,
      signal,
      deadline: startedAt.getTime() + ASSISTANT_REMINDERS_DEADLINE_MS,
    });
    const found = problems(report);
    return found.length === 0
      ? { status: "ok", details: report }
      : { status: "partial", error: found.join("; "), details: report };
  },
};
