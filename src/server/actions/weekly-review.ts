"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { WEEKLY_FOCUS_LONG } from "@/lib/weekly-review/messages";
import { WEEKLY_FOCUS_MAX } from "@/lib/weekly-review/week";
import { getUserContext } from "@/server/domain/context";
import { saveWeeklyFocus } from "@/server/domain/weekly-review";
import { assistantAction } from "./assistant-action";
import { isoDate } from "./schemas";

// Weekly review of the Assistente (flag `assistente_pessoal`). The week is
// the key of the person's own focus: the session gives whose. Never log it.

// The field already stops at the limit; normalizing only shortens it.
const focus = z.string().max(WEEKLY_FOCUS_MAX, { error: WEEKLY_FOCUS_LONG });

/**
 * Sets the focus of the current or the next week; an empty one removes it
 * and returns the removed text, which "Desfazer" saves back.
 */
export const saveWeeklyFocusAction = assistantAction
  .inputSchema(z.object({ weekStart: isoDate, focus }))
  .action(async ({ parsedInput, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const result = await saveWeeklyFocus(ctx, parsedInput);
    refresh();
    return result;
  });
