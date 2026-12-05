import { sql } from "drizzle-orm";
import { check, pgTable, primaryKey } from "drizzle-orm/pg-core";
import {
  createdAt,
  localDate,
  timestamptz,
  updatedAt,
  userIdColumn,
} from "./columns";

/**
 * The Assistente's consent (LGPD art. 11, I; flag `assistente_pessoal`): one
 * row per person, written by /assistente/autorizar and kept after a
 * revocation (revoked_at) as the record of what was consented and when; no
 * data of the area itself. Goes with the account; in the export.
 */
export const assistantConsents = pgTable(
  "assistant_consents",
  {
    userId: userIdColumn(),
    /** ASSISTANT_CONSENT_VERSION of the text consented to. */
    version: localDate("version").notNull(),
    grantedAt: timestamptz("granted_at").notNull(),
    revokedAt: timestamptz("revoked_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ name: "assistant_consents_pkey", columns: [t.userId] }),
    check(
      "assistant_consents_revoked_check",
      sql`${t.revokedAt} is null or ${t.revokedAt} >= ${t.grantedAt}`,
    ),
  ],
);
