import { sql } from "drizzle-orm";
import { check, integer, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { createdAt, localDate, updatedAt, userIdColumn } from "./columns";

/**
 * Diário of the Assistente (flag `assistente_pessoal`): one page per person
 * and local day, free text plus three optional guided answers. The most
 * sensitive data of the app: its own table, deleted with the account, outside
 * the export for now (src/server/domain/data-export.ts), never logged nor sent
 * to Sentry or analytics. `revision` is the optimistic lock of the autosave
 * (two tabs never overwrite each other in silence). No search index: the
 * search scans one person's rows (the primary key starts with user_id).
 * Limits in characters, as src/lib/journal/rules.ts.
 */
export const journalEntries = pgTable(
  "journal_entries",
  {
    userId: userIdColumn(),
    day: localDate("day").notNull(),
    body: text("body"),
    wentWell: text("went_well"),
    worried: text("worried"),
    grateful: text("grateful"),
    revision: integer("revision").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ name: "journal_entries_pkey", columns: [t.userId, t.day] }),
    check(
      "journal_entries_body_check",
      sql`${t.body} is null or char_length(${t.body}) between 1 and 5000`,
    ),
    check(
      "journal_entries_went_well_check",
      sql`${t.wentWell} is null or char_length(${t.wentWell}) between 1 and 1000`,
    ),
    check(
      "journal_entries_worried_check",
      sql`${t.worried} is null or char_length(${t.worried}) between 1 and 1000`,
    ),
    check(
      "journal_entries_grateful_check",
      sql`${t.grateful} is null or char_length(${t.grateful}) between 1 and 1000`,
    ),
    check(
      "journal_entries_not_empty_check",
      sql`coalesce(${t.body}, ${t.wentWell}, ${t.worried}, ${t.grateful}) is not null`,
    ),
    check("journal_entries_revision_check", sql`${t.revision} >= 1`),
  ],
);
