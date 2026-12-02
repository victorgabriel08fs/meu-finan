import { sql } from "drizzle-orm";
import {
  check,
  pgTable,
  primaryKey,
  smallint,
  text,
} from "drizzle-orm/pg-core";
import { createdAt, localDate, updatedAt, userIdColumn } from "./columns";

/**
 * Daily mood of the Assistente (flag `assistente_pessoal`, doc 02 §6.21): one
 * row per person and local day, level 1..5 and an optional short note.
 * Sensitive data: its own table, deleted with the account, outside the export
 * for now (src/server/domain/data-export.ts) and never sent to analytics.
 */
export const moodEntries = pgTable(
  "mood_entries",
  {
    userId: userIdColumn(),
    day: localDate("day").notNull(),
    level: smallint("level").notNull(),
    note: text("note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ name: "mood_entries_pkey", columns: [t.userId, t.day] }),
    check("mood_entries_level_check", sql`${t.level} between 1 and 5`),
    check(
      "mood_entries_note_check",
      sql`${t.note} is null or char_length(${t.note}) between 1 and 140`,
    ),
  ],
);
