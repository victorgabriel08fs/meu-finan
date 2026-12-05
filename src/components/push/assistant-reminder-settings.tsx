"use client";

import {
  BookOpen,
  CalendarCheck,
  ListChecks,
  type LucideIcon,
  Smile,
} from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { SectionHeader } from "@/components/app/section-header";
import { SettingRow } from "@/components/app/setting-row";
import {
  EASE_ENTER,
  EASE_EXIT,
  REDUCED_FADE_MS,
} from "@/components/assistant/motion";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import {
  anyAssistantReminderOn,
  HABITS_REMINDER_HOURS,
  JOURNAL_REMINDER_HOURS,
  MOOD_REMINDER_HOURS,
  type AssistantReminderSettings as Settings,
} from "@/lib/notifications/assistant";
import { saveAssistantRemindersAction } from "@/server/actions/assistant-reminders";

/** The "Horário" block opening and closing under a daily notice. */
export const HOUR_REVEAL_MS = 200;
export const HOUR_HIDE_MS = 160;

type DailyKey = "mood" | "habits" | "journal";

type Row = {
  key: "weeklyReview" | DailyKey;
  icon: LucideIcon;
  label: string;
  description: string;
  hours?: readonly number[];
};

export const ASSISTANT_REMINDER_ROWS: readonly Row[] = [
  {
    key: "weeklyReview",
    icon: CalendarCheck,
    label: "Revisão da semana",
    description:
      "Sábado e domingo, às 17h, enquanto o foco da próxima semana não estiver escolhido.",
  },
  {
    key: "mood",
    icon: Smile,
    label: "Humor do dia",
    description: "Se você ainda não registrou como está.",
    hours: MOOD_REMINDER_HOURS,
  },
  {
    key: "habits",
    icon: ListChecks,
    label: "Hábitos de hoje",
    description: "Se ainda falta marcar algum hábito do dia.",
    hours: HABITS_REMINDER_HOURS,
  },
  {
    key: "journal",
    icon: BookOpen,
    label: "Diário",
    description: "Se você ainda não escreveu hoje.",
    hours: JOURNAL_REMINDER_HOURS,
  },
];

/** The note below the section: when they arrive, and where. */
export function assistantRemindersNote(
  devices: number,
  settings: Settings,
  bell = false,
): string {
  if (!anyAssistantReminderOn(settings)) {
    return "Todos os avisos do Assistente estão desligados.";
  }
  const when =
    "Chegam entre o horário escolhido e a hora seguinte (horário de Brasília), só se faltar algo, e nunca mostram o que você registrou.";
  if (devices > 0) return when;
  return bell
    ? `${when} Ficam no sino do app.`
    : `${when} Nenhum aparelho recebe ainda: ligue “Receber notificações” acima.`;
}

/**
 * Saves the whole choice. Shows what went wrong, with "Tentar de novo"
 * (doc 02 §10.3) calling `retry`, and resolves to false when nothing was
 * saved.
 */
export async function persistAssistantReminders(
  settings: Settings,
  retry: () => void,
): Promise<boolean> {
  const fail = (message: string) => {
    toast.error(message, {
      action: { label: "Tentar de novo", onClick: retry },
    });
    return false;
  };
  try {
    const message = actionErrorMessage(
      await saveAssistantRemindersAction(settings),
    );
    return message ? fail(message) : true;
  } catch {
    return fail(NETWORK_ERROR);
  }
}

function isOn(settings: Settings, key: Row["key"]): boolean {
  return key === "weeklyReview" ? settings.weeklyReview : settings[key].on;
}

function withOn(settings: Settings, key: Row["key"], on: boolean): Settings {
  if (key === "weeklyReview") return { ...settings, weeklyReview: on };
  return { ...settings, [key]: { ...settings[key], on } };
}

function withHour(settings: Settings, key: DailyKey, hour: number): Settings {
  // The options on screen are the offered hours; the action checks again.
  return { ...settings, [key]: { ...settings[key], hour } } as Settings;
}

type AssistantReminderListProps = {
  settings: Settings;
  /** Devices of the person that receive notifications. */
  devices: number;
  /** The flag central_notificacoes, read on the server. */
  bell?: boolean;
  onChange: (next: Settings) => void;
};

/** The section "Assistente" as it looks for a given choice. */
export function AssistantReminderList({
  settings,
  devices,
  bell = false,
  onChange,
}: AssistantReminderListProps) {
  const ids = useId();
  const reduce = useReducedMotion();
  const fade = { duration: REDUCED_FADE_MS / 1000 };

  return (
    <section id="assistente" aria-labelledby="notificacoes-assistente">
      <SectionHeader id="notificacoes-assistente" title="Assistente" />
      <ul
        aria-labelledby="notificacoes-assistente"
        className="overflow-hidden rounded-2xl bg-surface shadow-card"
      >
        {ASSISTANT_REMINDER_ROWS.map(
          ({ key, icon, label, description, hours }) => {
            const on = isOn(settings, key);
            const id = `${ids}-${key}`;
            const daily = key === "weeklyReview" ? null : key;
            return (
              <li
                key={key}
                data-reminder={key}
                className="border-border not-first:border-t"
              >
                <SettingRow
                  id={id}
                  icon={icon}
                  label={label}
                  description={description}
                  control={
                    <Switch
                      checked={on}
                      onCheckedChange={(next) =>
                        onChange(withOn(settings, key, next))
                      }
                      labelledBy={`${id}-label`}
                      describedBy={`${id}-hint`}
                    />
                  }
                />
                <AnimatePresence initial={false}>
                  {daily && hours && on ? (
                    <m.div
                      key="hour"
                      className="overflow-hidden"
                      // The same values with reduced motion (the first render
                      // never depends on it): only the timing changes, so the
                      // height jumps and the opacity fades.
                      initial={{ height: 0, opacity: 0 }}
                      animate={{
                        height: "auto",
                        opacity: 1,
                        transition: reduce
                          ? { opacity: fade, height: { duration: 0 } }
                          : {
                              duration: HOUR_REVEAL_MS / 1000,
                              ease: EASE_ENTER,
                            },
                      }}
                      exit={{
                        height: 0,
                        opacity: 0,
                        transition: reduce
                          ? {
                              opacity: fade,
                              height: { duration: 0, delay: fade.duration },
                            }
                          : {
                              duration: HOUR_HIDE_MS / 1000,
                              ease: EASE_EXIT,
                            },
                      }}
                    >
                      <m.div
                        className="flex flex-col gap-2 px-4 pb-3 sm:max-w-md sm:pl-15"
                        initial={{ y: 4 }}
                        animate={{ y: 0 }}
                        transition={
                          reduce
                            ? { duration: 0 }
                            : {
                                duration: HOUR_REVEAL_MS / 1000,
                                ease: EASE_ENTER,
                              }
                        }
                      >
                        <span className="text-caption text-fg-2">Horário</span>
                        <SegmentedControl
                          ariaLabel={`Horário do aviso de ${label}`}
                          options={hours.map((hour) => ({
                            value: String(hour),
                            label: `${hour}h`,
                          }))}
                          value={String(settings[daily].hour)}
                          onValueChange={(value) =>
                            onChange(withHour(settings, daily, Number(value)))
                          }
                        />
                      </m.div>
                    </m.div>
                  ) : null}
                </AnimatePresence>
              </li>
            );
          },
        )}
      </ul>
      <p className="mt-3 px-4 text-caption text-fg-3">
        {assistantRemindersNote(devices, settings, bell)}
      </p>
    </section>
  );
}

/**
 * Ajustes › Notificações › Assistente: the Assistente's notices, only with
 * its flag and a current consent. Saved on every tap, for every device of
 * the person; if a change is not saved, the screen goes back to the last
 * saved choice.
 */
export function AssistantReminderSettings({
  initial,
  devices,
  bell = false,
}: {
  initial: Settings;
  devices: number;
  bell?: boolean;
}) {
  const [settings, setSettings] = useState(initial);
  const saved = useRef(initial);
  const latest = useRef(0);

  async function change(next: Settings) {
    setSettings(next);
    latest.current += 1;
    const attempt = latest.current;
    if (await persistAssistantReminders(next, () => void change(next))) {
      saved.current = next;
    } else if (attempt === latest.current) {
      setSettings(saved.current);
    }
  }

  return (
    <AssistantReminderList
      settings={settings}
      devices={devices}
      bell={bell}
      onChange={(next) => void change(next)}
    />
  );
}
