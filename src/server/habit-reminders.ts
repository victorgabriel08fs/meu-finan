// What the habit screens know about reminders (src/lib/notifications/habit-times.ts):
// whether the flag notificacoes_push is on and whether a device of the person
// receives notifications. Here and not in the domain, which reads no flags.
import "server-only";
import type { HabitReminderAccess } from "@/components/assistant/habit-reminder-field";
import { countPushDevices } from "@/server/domain/push";
import { isFlagEnabled } from "@/server/flags";

/** Null with the flag off: the screens show no reminder at all. */
export async function habitReminderAccess(
  userId: string,
): Promise<HabitReminderAccess | null> {
  const [enabled, devices] = await Promise.all([
    isFlagEnabled("notificacoes_push", userId),
    countPushDevices(userId),
  ]);
  return enabled ? { hasDevice: devices > 0 } : null;
}
