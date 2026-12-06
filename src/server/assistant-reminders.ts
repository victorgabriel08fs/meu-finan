// The Assistente's notices (flag `assistente_pessoal`, with its consent):
// Revisão da semana, Humor do dia, Hábitos de hoje and Diário. The crons of
// /api/cron/assistant/[slot] run at each hour a person can choose; the slot
// decides nothing: every run sends, by each person's own clock and time
// zone, what is due and not yet sent today, so a late or failed run is made
// up by the next one, and nothing goes out from 23h on. The job has no
// session: each person gets a context of their own, and only their own
// devices.
//
// Order per notice (as src/server/reminders.ts): check there is something to
// remind, claim it in the notifications table (the unique key turns away a
// second run), send it, and give the claim back when no device got it and
// the bell did not keep it, so the next run retries. The texts are fixed:
// nothing the person recorded goes into a payload, a log or the report.
//
// A habit with a reminder hour of its own (src/lib/notifications/habit-times.ts)
// gets its reminder in the same runs: only on the habit's days and while it
// is unmarked today, at most one notice per run grouping every habit due by
// then (keyed by the latest hour, so a late run makes up the earlier ones at
// once), and at most three a day. "Hábitos de hoje" leaves those habits out.
//
// A revocation that commits while a run already holds the list of people may
// still let one generic notice through: it shows only with the flag, and the
// next revocation erases it.
import "server-only";
import {
  ASSISTANT_REMINDER_MESSAGES,
  ASSISTANT_REMINDERS,
  type AssistantReminder,
  assistantReminderUrl,
  dueAssistantReminders,
  localHourIn,
} from "@/lib/notifications/assistant";
import {
  dueHabitTime,
  HABIT_TIME_NOTICE,
  HABIT_TIME_NOTICES_PER_DAY,
  HABIT_TIME_URL,
  habitTimeDedupeKey,
  habitTimeMessage,
} from "@/lib/notifications/habit-times";
import {
  type AssistantReminderRecipient,
  assistantReminderPending,
  isAssistantReminderRecipient,
  listAssistantReminderRecipients,
} from "@/server/domain/assistant-reminders";
import { getUserContext, type UserContext } from "@/server/domain/context";
import { habitTimeCandidates } from "@/server/domain/habits";
import {
  claimNotification,
  releaseNotification,
  reminderDedupeKey,
  todaysAssistantKeys,
  todaysHabitTimeHours,
} from "@/server/domain/notifications";
import { loadFlagsForUsers } from "@/server/flags";
import { describeError } from "@/server/jobs/runner";
import { sendPush } from "@/server/push";

/** The step stops starting people this long after the job started. */
export const ASSISTANT_REMINDERS_DEADLINE_MS = 45_000;

/** People reminded at the same time. */
const BATCH_SIZE = 4;

const HOUR_SECONDS = 60 * 60;

/**
 * Notices with the same tag replace each other on the device. Three hours of
 * life: an evening reminder never arrives the next morning.
 */
const PUSH_OPTIONS: Record<
  AssistantReminder,
  { tag: string; ttlSeconds: number }
> = {
  assistant_weekly_review: {
    tag: "assistente-semana",
    ttlSeconds: 3 * HOUR_SECONDS,
  },
  assistant_mood: { tag: "assistente-humor", ttlSeconds: 3 * HOUR_SECONDS },
  assistant_habits: { tag: "assistente-habitos", ttlSeconds: 3 * HOUR_SECONDS },
  assistant_journal: { tag: "assistente-diario", ttlSeconds: 3 * HOUR_SECONDS },
};

/**
 * A habit's reminder: a tag of its own (so it does not replace "Hábitos de
 * hoje" on the device) and two hours of life, so it never arrives too late.
 */
const HABIT_TIME_PUSH = {
  tag: "assistente-habito-hora",
  ttlSeconds: 2 * HOUR_SECONDS,
};

/** job_runs details of the step: counts only. */
export type AssistantRemindersReport = {
  /** People with the flags, a current consent, a notice on, a device or the bell. */
  recipients: number;
  processed: number;
  /** Left for the next run: the deadline came first. */
  notReached: number;
  sent: Record<AssistantReminder, number>;
  /** Already sent today (an earlier or a simultaneous run). */
  alreadySent: number;
  /** Nothing to remind (mood recorded, page written, habits done, focus chosen). */
  nothingToSend: number;
  /** Kept only in the bell: no device got it (or there is none). */
  bellOnly: number;
  /** No device got it and the bell did not keep it; given back for the next run. */
  undelivered: number;
  /** Devices the push service said were gone (forgotten). */
  devicesRemoved: number;
  /** The habit reminders (alreadySent, undelivered and errors count above). */
  habitTimes: {
    sent: number;
    bellOnly: number;
    /** A habit was due but the day's limit was reached. */
    capped: number;
    /** A habit's hour had come but it was done or not for today. */
    nothingToSend: number;
  };
  errors: number;
};

function emptyReport(): AssistantRemindersReport {
  return {
    recipients: 0,
    processed: 0,
    notReached: 0,
    sent: Object.fromEntries(
      ASSISTANT_REMINDERS.map((reminder) => [reminder, 0]),
    ) as Record<AssistantReminder, number>,
    alreadySent: 0,
    nothingToSend: 0,
    bellOnly: 0,
    undelivered: 0,
    devicesRemoved: 0,
    habitTimes: { sent: 0, bellOnly: 0, capped: 0, nothingToSend: 0 },
    errors: 0,
  };
}

/** One notice for one person: check, claim, send, give back if nobody got it. */
async function sendOne(
  ctx: UserContext,
  reminder: AssistantReminder,
  bell: boolean,
  report: AssistantRemindersReport,
): Promise<void> {
  if (!(await assistantReminderPending(ctx, reminder))) {
    report.nothingToSend += 1;
    return;
  }
  const message = ASSISTANT_REMINDER_MESSAGES[reminder];
  const url = assistantReminderUrl(reminder, ctx.todayIso);
  const id = await claimNotification(ctx.userId, {
    type: reminder,
    date: ctx.todayIso,
    title: message.title,
    body: message.body,
    url,
    amounts: false,
  });
  if (!id) {
    report.alreadySent += 1;
    return;
  }
  let delivered = false;
  try {
    const { tag, ttlSeconds } = PUSH_OPTIONS[reminder];
    const outcome = await sendPush(
      ctx.userId,
      { title: message.title, body: message.body, url, tag },
      { ttlSeconds, noticeId: bell ? id : undefined },
    );
    report.devicesRemoved += outcome.removed;
    delivered = outcome.sent > 0;
  } finally {
    if (!delivered && !bell) await releaseNotification(id, ctx.userId);
  }
  if (delivered) report.sent[reminder] += 1;
  else if (bell) report.bellOnly += 1;
  else report.undelivered += 1;
}

/**
 * The habit reminder due now for one person, if any: every habit due by now
 * in one notice, claimed under the latest hour's key.
 */
async function remindHabitTime(
  ctx: UserContext,
  localHour: number,
  bell: boolean,
  report: AssistantRemindersReport,
): Promise<void> {
  const candidates = await habitTimeCandidates(ctx);
  const reached = candidates.filter((candidate) => candidate.hour <= localHour);
  if (reached.length === 0) return;
  const open = reached.filter(
    (candidate) => candidate.dueToday && !candidate.doneToday,
  );
  if (open.length === 0) {
    report.habitTimes.nothingToSend += 1;
    return;
  }
  const sentHours = await todaysHabitTimeHours(ctx.userId, ctx.todayIso);
  const due = dueHabitTime(candidates, { localHour, sentHours });
  if (!due) {
    // Otherwise every open habit was already in an earlier notice today.
    const lastSent = Math.max(-1, ...sentHours);
    if (
      sentHours.length >= HABIT_TIME_NOTICES_PER_DAY &&
      open.some((candidate) => candidate.hour > lastSent)
    ) {
      report.habitTimes.capped += 1;
    }
    return;
  }
  const message = habitTimeMessage(due.count);
  const id = await claimNotification(
    ctx.userId,
    {
      type: HABIT_TIME_NOTICE,
      date: ctx.todayIso,
      title: message.title,
      body: message.body,
      url: HABIT_TIME_URL,
      amounts: false,
    },
    undefined,
    habitTimeDedupeKey(ctx.todayIso, due.hour),
  );
  if (!id) {
    report.alreadySent += 1;
    return;
  }
  let delivered = false;
  try {
    const outcome = await sendPush(
      ctx.userId,
      {
        title: message.title,
        body: message.body,
        url: HABIT_TIME_URL,
        tag: HABIT_TIME_PUSH.tag,
      },
      {
        ttlSeconds: HABIT_TIME_PUSH.ttlSeconds,
        noticeId: bell ? id : undefined,
      },
    );
    report.devicesRemoved += outcome.removed;
    delivered = outcome.sent > 0;
  } finally {
    if (!delivered && !bell) await releaseNotification(id, ctx.userId);
  }
  if (delivered) report.habitTimes.sent += 1;
  else if (bell) report.habitTimes.bellOnly += 1;
  else report.undelivered += 1;
}

async function remindPerson(
  { userId, settings, hasHabitTimes }: AssistantReminderRecipient,
  bell: boolean,
  now: Date,
  report: AssistantRemindersReport,
): Promise<void> {
  try {
    // A new context per person: the per-request reads are keyed on it.
    const ctx = await getUserContext(userId, { now: now.getTime() });
    const localHour = localHourIn(now.getTime(), ctx.timeZone);
    const due = dueAssistantReminders(settings, {
      localHour,
      todayIso: ctx.todayIso,
    });
    const done =
      due.length > 0
        ? await todaysAssistantKeys(userId, ctx.todayIso)
        : new Set<string>();
    for (const reminder of due) {
      if (done.has(reminderDedupeKey(reminder, ctx.todayIso))) {
        report.alreadySent += 1;
        continue;
      }
      try {
        await sendOne(ctx, reminder, bell, report);
      } catch (error) {
        report.errors += 1;
        // Never the notice's type next to anything about the person.
        console.error(
          "[assistant-reminders] a notice failed for a person:",
          describeError(error),
        );
      }
    }
    if (hasHabitTimes) {
      try {
        await remindHabitTime(ctx, localHour, bell, report);
      } catch (error) {
        report.errors += 1;
        console.error(
          "[assistant-reminders] a habit reminder failed for a person:",
          describeError(error),
        );
      }
    }
  } catch (error) {
    report.errors += 1;
    console.error(
      "[assistant-reminders] could not remind a person:",
      describeError(error),
    );
  } finally {
    report.processed += 1;
  }
}

export type SendAssistantRemindersOptions = {
  /** The job's start: every person's hour and "today" come from it. */
  now: Date;
  signal?: AbortSignal;
  /** Epoch ms after which no one else is started. */
  deadline: number;
};

/**
 * Sends the Assistente's notices due now to everyone. Safe to run again: it
 * sends only what is missing today.
 */
export async function sendAssistantReminders({
  now,
  signal,
  deadline,
}: SendAssistantRemindersOptions): Promise<AssistantRemindersReport> {
  const report = emptyReport();
  const candidates = await listAssistantReminderRecipients();
  const flags = await loadFlagsForUsers(
    candidates.map((candidate) => candidate.userId),
  );
  const recipients = candidates.filter((candidate) =>
    isAssistantReminderRecipient(candidate, flags.get(candidate.userId)),
  );
  report.recipients = recipients.length;

  for (let start = 0; start < recipients.length; start += BATCH_SIZE) {
    if (signal?.aborted || Date.now() >= deadline) {
      report.notReached = recipients.length - start;
      break;
    }
    await Promise.all(
      recipients
        .slice(start, start + BATCH_SIZE)
        .map((recipient) =>
          remindPerson(
            recipient,
            flags.get(recipient.userId)?.central_notificacoes ?? false,
            now,
            report,
          ),
        ),
    );
  }
  return report;
}
