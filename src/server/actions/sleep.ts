"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { SLEEP_MAX_MINUTES, SLEEP_STEP_MINUTES } from "@/lib/sleep/rules";
import { getUserContext } from "@/server/domain/context";
import { deleteSleepEntry, saveSleepEntry } from "@/server/domain/sleep";
import { assistantAction } from "./assistant-action";
import { isoDate } from "./schemas";

// Sleep and energy of the Assistente (flag `assistente_pessoal`). The day is
// the key of the person's own entry: the session gives whose.

/** Creates or replaces the sleep of a day (also the toast's "Desfazer"). */
export const saveSleepAction = assistantAction
  .inputSchema(
    z.object({
      day: isoDate,
      minutes: z
        .number()
        .int()
        .min(0)
        .max(SLEEP_MAX_MINUTES)
        .multipleOf(SLEEP_STEP_MINUTES),
      quality: z.number().int().min(1).max(5),
      energy: z.number().int().min(1).max(5),
    }),
  )
  .action(async ({ parsedInput, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const entry = await saveSleepEntry(ctx, parsedInput);
    refresh();
    return entry;
  });

export const deleteSleepAction = assistantAction
  .inputSchema(z.object({ day: isoDate }))
  .action(async ({ parsedInput: { day }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const entry = await deleteSleepEntry(ctx, day);
    refresh();
    return entry;
  });
