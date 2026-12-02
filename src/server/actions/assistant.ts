"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { MOOD_NOTE_MAX } from "@/lib/mood/levels";
import { getUserContext } from "@/server/domain/context";
import { deleteMoodEntry, saveMoodEntry } from "@/server/domain/mood";
import { flaggedAction } from "@/server/safe-action";
import { isoDate } from "./schemas";

// Assistente (flag `assistente_pessoal`, doc 02 §6.21). The day is the key of
// the person's own entry: the session gives whose.
const ASSISTANT_OFF = "O Assistente não está disponível.";
const assistantAction = flaggedAction("assistente_pessoal", ASSISTANT_OFF);

/** Creates or replaces the mood of a day (also the toast's "Desfazer"). */
export const saveMoodAction = assistantAction
  .inputSchema(
    z.object({
      day: isoDate,
      level: z.number().int().min(1).max(5),
      note: z
        .string()
        .max(MOOD_NOTE_MAX, { error: `Use até ${MOOD_NOTE_MAX} caracteres.` })
        .optional(),
    }),
  )
  .action(async ({ parsedInput, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const entry = await saveMoodEntry(ctx, parsedInput);
    refresh();
    return entry;
  });

export const deleteMoodAction = assistantAction
  .inputSchema(z.object({ day: isoDate }))
  .action(async ({ parsedInput: { day }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const entry = await deleteMoodEntry(ctx, day);
    refresh();
    return entry;
  });
