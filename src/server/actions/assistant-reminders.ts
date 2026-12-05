"use server";

import { refresh } from "next/cache";
import { saveAssistantReminderSettings } from "@/server/domain/assistant-reminders";
import { isFlagEnabled } from "@/server/flags";
import { ActionError } from "@/server/safe-action";
import { assistantAction } from "./assistant-action";
import { NOTIFICATIONS_OFF } from "./notifications-flag";
import { assistantReminderSettingsSchema } from "./schemas";

/**
 * The Assistente's notices of Ajustes › Notificações: the flag, a current
 * consent and notificacoes_push. The screen sends the whole choice on every
 * change, so the last one saved wins as a whole.
 */
export const saveAssistantRemindersAction = assistantAction
  .use(async ({ next, ctx }) => {
    if (!(await isFlagEnabled("notificacoes_push", ctx.user.id))) {
      throw new ActionError(NOTIFICATIONS_OFF);
    }
    return next();
  })
  .inputSchema(assistantReminderSettingsSchema)
  .action(async ({ parsedInput, ctx: { user } }) => {
    await saveAssistantReminderSettings(user.id, parsedInput);
    refresh();
  });
