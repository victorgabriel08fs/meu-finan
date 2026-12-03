import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  unique,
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
import { PERSONAL_GOAL_AREAS } from "./enums";
import { goals } from "./planning";

/**
 * Personal and professional goals of the Assistente (flag
 * `assistente_pessoal`): goals without money, split into steps. Sensitive
 * data: deleted with the account, outside the export for now
 * (src/server/domain/data-export.ts) and never sent to analytics or Sentry.
 */
export const personalGoals = pgTable(
  "personal_goals",
  {
    id: idColumn(),
    userId: userIdColumn(),
    name: text("name").notNull(),
    area: text("area", { enum: PERSONAL_GOAL_AREAS }).notNull(),
    /** Optional local day. */
    deadline: localDate("deadline"),
    /** A financial goal of the same person, shown read-only. */
    financialGoalId: uuid("financial_goal_id"),
    /** Local day of the creation (the pace counts from it). */
    startedOn: localDate("started_on").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    /** Local day the goal was done. */
    completedOn: localDate("completed_on"),
    archivedAt: timestamptz("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Target of personal_goal_steps' composite foreign key.
    unique("personal_goals_id_user_id_key").on(t.id, t.userId),
    check(
      "personal_goals_name_check",
      sql`char_length(${t.name}) between 1 and 60`,
    ),
    check("personal_goals_area_check", oneOf(t.area, PERSONAL_GOAL_AREAS)),
    // MATCH SIMPLE: a null financial_goal_id is not checked. NO ACTION: goals
    // are never deleted (only archived); deleting the account removes both in
    // the same statement.
    foreignKey({
      name: "personal_goals_financial_goal_fk",
      columns: [t.financialGoalId, t.userId],
      foreignColumns: [goals.id, goals.userId],
    }),
    index("personal_goals_user_order_idx").on(t.userId, t.sortOrder),
  ],
);

/**
 * The ordered steps of a personal goal. The composite foreign key keeps a
 * step on a goal of the same person, even with a bug in the domain.
 */
export const personalGoalSteps = pgTable(
  "personal_goal_steps",
  {
    id: idColumn(),
    userId: userIdColumn(),
    goalId: uuid("goal_id").notNull(),
    title: text("title").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    doneAt: timestamptz("done_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      "personal_goal_steps_title_check",
      sql`char_length(${t.title}) between 1 and 80`,
    ),
    foreignKey({
      name: "personal_goal_steps_goal_fk",
      columns: [t.goalId, t.userId],
      foreignColumns: [personalGoals.id, personalGoals.userId],
    }).onDelete("cascade"),
    index("personal_goal_steps_user_goal_idx").on(
      t.userId,
      t.goalId,
      t.sortOrder,
    ),
  ],
);
