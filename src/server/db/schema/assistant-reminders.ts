import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  pgTable,
  primaryKey,
  smallint,
} from "drizzle-orm/pg-core";
import { createdAt, updatedAt, userIdColumn } from "./columns";

/**
 * The Assistente's notices (flag `assistente_pessoal`, with its consent): one
 * row per person, only what they chose (no row = the defaults of
 * src/lib/notifications/assistant.ts). Erased by the revocation; goes with
 * the account; in the export. Hours are local (0–23); the offered ones are
 * checked by the action, so changing them needs no migration.
 */
export const assistantReminders = pgTable(
  "assistant_reminders",
  {
    userId: userIdColumn(),
    weeklyReview: boolean("weekly_review").notNull().default(true),
    mood: boolean("mood").notNull().default(false),
    moodHour: smallint("mood_hour").notNull().default(14),
    habits: boolean("habits").notNull().default(false),
    habitsHour: smallint("habits_hour").notNull().default(20),
    journal: boolean("journal").notNull().default(false),
    journalHour: smallint("journal_hour").notNull().default(21),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ name: "assistant_reminders_pkey", columns: [t.userId] }),
    check(
      "assistant_reminders_hours_check",
      sql`${t.moodHour} between 0 and 23 and ${t.habitsHour} between 0 and 23 and ${t.journalHour} between 0 and 23`,
    ),
  ],
);
