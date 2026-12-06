// The Assistente's consent (LGPD art. 11, I; flag `assistente_pessoal`): one
// row per person, granted at /assistente/autorizar and revoked in Ajustes ›
// Assistente, which erases every record of the area in one transaction. The
// user id always comes from the session. Never log what is erased: only
// counts.
import { count, eq } from "drizzle-orm";
import {
  ASSISTANT_CONSENT_OUTDATED,
  ASSISTANT_CONSENT_VERSION,
  type AssistantConsentState,
} from "@/lib/legal/assistant-consent";
import { db, type Executor } from "@/server/db/client";
import {
  assistantConsents,
  assistantReminders,
  habitChecks,
  habits,
  impulseMarks,
  journalEntries,
  moodEntries,
  personalGoalSteps,
  personalGoals,
  sleepEntries,
  weeklyFocus,
} from "@/server/db/schema";
import { DomainError } from "./errors";
import { deleteAssistantNotifications } from "./notifications";

/** The person's consent row, or null when they never consented. */
export async function getAssistantConsent(
  userId: string,
  executor: Executor = db,
): Promise<AssistantConsentState> {
  const [row] = await executor
    .select({
      version: assistantConsents.version,
      grantedAt: assistantConsents.grantedAt,
      revokedAt: assistantConsents.revokedAt,
    })
    .from(assistantConsents)
    .where(eq(assistantConsents.userId, userId))
    .limit(1);
  return row ?? null;
}

/**
 * Records the consent to the version the screen showed. An older screen (a
 * deploy changed the text meanwhile) is refused, so nobody consents to a text
 * they did not see. Always writes the current version, never the client's
 * string; consenting again after a revocation clears it. One statement.
 */
export async function grantAssistantConsent(
  userId: string,
  version: string,
  now = new Date(),
): Promise<void> {
  if (version !== ASSISTANT_CONSENT_VERSION) {
    throw new DomainError(ASSISTANT_CONSENT_OUTDATED);
  }
  await db
    .insert(assistantConsents)
    .values({
      userId,
      version: ASSISTANT_CONSENT_VERSION,
      grantedAt: now,
    })
    .onConflictDoUpdate({
      target: assistantConsents.userId,
      set: {
        version: ASSISTANT_CONSENT_VERSION,
        grantedAt: now,
        revokedAt: null,
        updatedAt: now,
      },
    });
}

export type AssistantDataCounts = {
  moodDays: number;
  sleepNights: number;
  impulseMarks: number;
  habits: number;
  personalGoals: number;
  journalPages: number;
  weeklyFocus: number;
};

/** How many records of the Assistente the person has (archived ones too). */
export async function assistantDataCounts(
  userId: string,
  executor: Executor = db,
): Promise<AssistantDataCounts> {
  const queries = [
    () =>
      executor
        .select({ total: count() })
        .from(moodEntries)
        .where(eq(moodEntries.userId, userId)),
    () =>
      executor
        .select({ total: count() })
        .from(sleepEntries)
        .where(eq(sleepEntries.userId, userId)),
    () =>
      executor
        .select({ total: count() })
        .from(impulseMarks)
        .where(eq(impulseMarks.userId, userId)),
    () =>
      executor
        .select({ total: count() })
        .from(habits)
        .where(eq(habits.userId, userId)),
    () =>
      executor
        .select({ total: count() })
        .from(personalGoals)
        .where(eq(personalGoals.userId, userId)),
    () =>
      executor
        .select({ total: count() })
        .from(journalEntries)
        .where(eq(journalEntries.userId, userId)),
    () =>
      executor
        .select({ total: count() })
        .from(weeklyFocus)
        .where(eq(weeklyFocus.userId, userId)),
  ];
  // In parallel on the pool; one after another on a transaction's connection.
  let rows: { total: number }[][];
  if (executor === db) {
    rows = await Promise.all(queries.map((query) => query()));
  } else {
    rows = [];
    for (const query of queries) rows.push(await query());
  }
  const [
    moodDays,
    sleepNights,
    markCount,
    habitCount,
    goalCount,
    journalPages,
    focusCount,
  ] = rows.map((row) => row[0]?.total ?? 0);
  return {
    moodDays: moodDays ?? 0,
    sleepNights: sleepNights ?? 0,
    impulseMarks: markCount ?? 0,
    habits: habitCount ?? 0,
    personalGoals: goalCount ?? 0,
    journalPages: journalPages ?? 0,
    weeklyFocus: focusCount ?? 0,
  };
}

/** Whether any count is above zero. */
export function hasAssistantData(counts: AssistantDataCounts): boolean {
  return Object.values(counts).some((value) => value > 0);
}

/**
 * Revokes the consent and erases the records of the Assistente: mood, sleep
 * and energy, the "Foi impulso" marks, habits
 * (and their marks), personal goals (and their steps), the Diário, the
 * weekly focus, the Assistente's notices and their settings, children first
 * (no reliance on cascades). Finances, financial
 * goals (a personal goal only points at one), flags and tips stay. The consent
 * row stays with `revoked_at` as the record (an earlier revocation keeps its
 * date); without one, the records are erased all the same (data from before
 * the consent existed). Idempotent.
 *
 * An action of the Assistente in another tab that passed its consent check
 * just before this commits may still write: the same person, a window of
 * milliseconds; the next one is refused.
 */
export async function revokeAssistantConsent(
  userId: string,
  now = new Date(),
): Promise<{ deleted: AssistantDataCounts }> {
  return db.transaction(async (tx) => {
    // Serializes concurrent revocations of the same person.
    const [consent] = await tx
      .select({ revokedAt: assistantConsents.revokedAt })
      .from(assistantConsents)
      .where(eq(assistantConsents.userId, userId))
      .for("update");
    const deleted = await assistantDataCounts(userId, tx);

    await tx.delete(habitChecks).where(eq(habitChecks.userId, userId));
    await tx.delete(habits).where(eq(habits.userId, userId));
    await tx
      .delete(personalGoalSteps)
      .where(eq(personalGoalSteps.userId, userId));
    await tx.delete(personalGoals).where(eq(personalGoals.userId, userId));
    await tx.delete(moodEntries).where(eq(moodEntries.userId, userId));
    await tx.delete(sleepEntries).where(eq(sleepEntries.userId, userId));
    await tx.delete(impulseMarks).where(eq(impulseMarks.userId, userId));
    await tx.delete(journalEntries).where(eq(journalEntries.userId, userId));
    await tx.delete(weeklyFocus).where(eq(weeklyFocus.userId, userId));
    await tx
      .delete(assistantReminders)
      .where(eq(assistantReminders.userId, userId));
    await deleteAssistantNotifications(userId, tx);

    if (consent && consent.revokedAt === null) {
      await tx
        .update(assistantConsents)
        .set({ revokedAt: now, updatedAt: now })
        .where(eq(assistantConsents.userId, userId));
    }
    return { deleted };
  });
}
