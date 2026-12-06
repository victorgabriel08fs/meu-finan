import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  createdAt,
  idColumn,
  localDate,
  oneOf,
  timestamptz,
  updatedAt,
  userIdColumn,
} from "./columns";
import {
  COLOR_TOKENS,
  HABIT_COLOR_TOKENS,
  HABIT_FREQUENCY_KINDS,
} from "./enums";

/**
 * Habits of the Assistente (flag `assistente_pessoal`): what a person wants
 * to do every day, on chosen weekdays or N times a week. Sensitive data:
 * deleted with the account, outside the export for now
 * (src/server/domain/data-export.ts) and never sent to analytics or Sentry.
 */
export const habits = pgTable(
  "habits",
  {
    id: idColumn(),
    userId: userIdColumn(),
    name: text("name").notNull(),
    /** Lucide name from HABIT_ICON_NAMES (src/lib/habits/rules.ts). */
    icon: text("icon").notNull(),
    color: text("color", { enum: COLOR_TOKENS }).notNull(),
    frequency: text("frequency", { enum: HABIT_FREQUENCY_KINDS }).notNull(),
    /** "weekdays": bit d = weekday d (0 = Sunday). */
    weekdays: smallint("weekdays"),
    /** "weekly": 1..6 times a week. */
    timesPerWeek: smallint("times_per_week"),
    /** Local day of the creation. */
    startsOn: localDate("starts_on").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    /**
     * Local hour (0–23) of the habit's reminder; null = no reminder. The
     * hours offered (HABIT_REMINDER_HOURS) are checked by the action, so
     * changing that list needs no migration; an hour no longer offered still
     * reminds, and the sheet shows it as off (saving then clears it).
     */
    reminderHour: smallint("reminder_hour"),
    archivedAt: timestamptz("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Target of habit_checks' composite foreign key.
    unique("habits_id_user_id_key").on(t.id, t.userId),
    check("habits_name_check", sql`char_length(${t.name}) between 1 and 40`),
    check("habits_frequency_check", oneOf(t.frequency, HABIT_FREQUENCY_KINDS)),
    check("habits_color_check", oneOf(t.color, HABIT_COLOR_TOKENS)),
    check(
      "habits_reminder_hour_check",
      sql`${t.reminderHour} is null or ${t.reminderHour} between 0 and 23`,
    ),
    check(
      "habits_schedule_check",
      sql`(${t.frequency} = 'daily' and ${t.weekdays} is null and ${t.timesPerWeek} is null)
        or (${t.frequency} = 'weekdays' and ${t.weekdays} between 1 and 127 and ${t.timesPerWeek} is null)
        or (${t.frequency} = 'weekly' and ${t.timesPerWeek} between 1 and 6 and ${t.weekdays} is null)`,
    ),
    // One active name per person ignoring case and accents. f_unaccent comes
    // from the custom migration (0000_extensions).
    uniqueIndex("habits_user_active_name_key")
      .on(t.userId, sql`f_unaccent(lower(${t.name}))`)
      .where(sql`${t.archivedAt} is null`),
    index("habits_user_order_idx").on(t.userId, t.sortOrder),
  ],
);

/**
 * One row per habit and local day done. The composite foreign key keeps a
 * mark on a habit of the same person, even with a bug in the domain.
 */
export const habitChecks = pgTable(
  "habit_checks",
  {
    userId: userIdColumn(),
    habitId: uuid("habit_id").notNull(),
    day: localDate("day").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({
      name: "habit_checks_pkey",
      columns: [t.userId, t.habitId, t.day],
    }),
    foreignKey({
      name: "habit_checks_habit_fk",
      columns: [t.habitId, t.userId],
      foreignColumns: [habits.id, habits.userId],
    }).onDelete("cascade"),
    index("habit_checks_user_day_idx").on(t.userId, t.day),
  ],
);
