import { eq } from "drizzle-orm";
import type { Executor } from "@/server/db/client";
import { user } from "@/server/db/schema";
import type { UserContext } from "./context";

/**
 * Locks the person's row inside a transaction: a mutex per person for the
 * limits (habits, personal goals) and the unique names.
 */
export async function lockPerson(ctx: UserContext, tx: Executor) {
  await tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, ctx.userId))
    .for("no key update");
}
