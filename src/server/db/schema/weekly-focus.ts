import { sql } from "drizzle-orm";
import { check, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { createdAt, localDate, updatedAt, userIdColumn } from "./columns";

/**
 * The focus a person picks for a week of the Assistente (flag
 * `assistente_pessoal`): one short sentence per person and week, keyed by the
 * Monday of the week it is for. Sensitive: deleted with the account, outside
 * the export for now, never in logs, Sentry or analytics.
 */
export const weeklyFocus = pgTable(
  "weekly_focus",
  {
    userId: userIdColumn(),
    weekStart: localDate("week_start").notNull(),
    focus: text("focus").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ name: "weekly_focus_pkey", columns: [t.userId, t.weekStart] }),
    check(
      "weekly_focus_week_start_check",
      sql`extract(isodow from ${t.weekStart}) = 1`,
    ),
    check(
      "weekly_focus_focus_check",
      sql`char_length(${t.focus}) between 1 and 140`,
    ),
  ],
);
