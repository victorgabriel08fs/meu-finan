"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getUserContext } from "@/server/domain/context";
import { setImpulseMark } from "@/server/domain/impulse";
import { assistantAction } from "./assistant-action";
import { idSchema } from "./schemas";

// Quando você gasta (Assistente, flag `assistente_pessoal`): the person marks
// one of their own expenses as "Foi impulso", "Não foi" or clears it. The
// session gives whose; the domain checks the expense is theirs.

export const setImpulseMarkAction = assistantAction
  .inputSchema(
    z.object({ transactionId: idSchema, impulse: z.boolean().nullable() }),
  )
  .action(async ({ parsedInput, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const result = await setImpulseMark(ctx, parsedInput);
    refresh();
    return result;
  });
