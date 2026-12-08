import { sql } from "drizzle-orm";
import { check, pgTable, smallint, text } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { createdAt, updatedAt } from "./columns";

/**
 * The PIN that unlocks the idle lock (doc 01 §11.3), one per account. Apart
 * from user_settings, which is read on every request: the hash never travels
 * with it. `pin_hash` comes from src/server/security/pin-hash.ts (scrypt with
 * salt and a pepper derived from BETTER_AUTH_SECRET); `failed_attempts`
 * counts wrong PINs in a row, up to MAX_PIN_ATTEMPTS
 * (src/lib/security/pin.ts), when the PIN is blocked until a sign-in.
 */
export const userPin = pgTable(
  "user_pin",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    pinHash: text("pin_hash").notNull(),
    failedAttempts: smallint("failed_attempts").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      "user_pin_failed_attempts_check",
      sql`${t.failedAttempts} between 0 and 5`,
    ),
  ],
);
