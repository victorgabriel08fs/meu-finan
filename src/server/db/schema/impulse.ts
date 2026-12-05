import { boolean, index, pgTable, primaryKey, uuid } from "drizzle-orm/pg-core";
import { createdAt, updatedAt, userIdColumn } from "./columns";
import { transactions } from "./transactions";

/**
 * "Foi impulso" marks of the Assistente (flag `assistente_pessoal`): one row
 * per person and expense, only for what the person chose to mark (no row =
 * not marked). `impulse = false` ("Não foi") takes the expense out of the
 * patterns. Sensitive: erased by the consent's revocation, with the account
 * and with the transaction; in the export (assistant block); never logged.
 */
export const impulseMarks = pgTable(
  "impulse_marks",
  {
    userId: userIdColumn(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    impulse: boolean("impulse").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({
      name: "impulse_marks_pkey",
      columns: [t.userId, t.transactionId],
    }),
    // The ON DELETE CASCADE of the transaction.
    index("impulse_marks_transaction_id").on(t.transactionId),
  ],
);
