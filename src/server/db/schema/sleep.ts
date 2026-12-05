import { sql } from "drizzle-orm";
import { check, pgTable, primaryKey, smallint } from "drizzle-orm/pg-core";
import { createdAt, localDate, updatedAt, userIdColumn } from "./columns";

/**
 * Sleep and energy of the Assistente (flag `assistente_pessoal`): one row per
 * person and local day (the day the night ended), hours slept, quality 1..5
 * and the day's energy 1..5. Sensitive data: its own table, erased by the
 * consent's revocation and with the account, in the export (assistant block),
 * never logged nor sent to analytics.
 */
export const sleepEntries = pgTable(
  "sleep_entries",
  {
    userId: userIdColumn(),
    day: localDate("day").notNull(),
    sleepMinutes: smallint("sleep_minutes").notNull(),
    sleepQuality: smallint("sleep_quality").notNull(),
    energy: smallint("energy").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ name: "sleep_entries_pkey", columns: [t.userId, t.day] }),
    check(
      "sleep_entries_minutes_check",
      sql`${t.sleepMinutes} between 0 and 1440`,
    ),
    check(
      "sleep_entries_quality_check",
      sql`${t.sleepQuality} between 1 and 5`,
    ),
    check("sleep_entries_energy_check", sql`${t.energy} between 1 and 5`),
  ],
);
