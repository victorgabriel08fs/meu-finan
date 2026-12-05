import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type AssistantReminderSettings,
  DEFAULT_ASSISTANT_REMINDER_SETTINGS,
} from "@/lib/notifications/assistant";
import {
  AssistantReminderList,
  assistantRemindersNote,
  persistAssistantReminders,
} from "./assistant-reminder-settings";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  toast: Object.assign(vi.fn(), { error: vi.fn() }),
}));
// Server Actions are not available outside Next.
vi.mock("@/server/actions/assistant-reminders", () => ({
  saveAssistantRemindersAction: mocks.save,
}));
vi.mock("sonner", () => ({ toast: mocks.toast }));

beforeEach(() => {
  vi.clearAllMocks();
});

const render = (
  settings: AssistantReminderSettings = DEFAULT_ASSISTANT_REMINDER_SETTINGS,
) =>
  renderToStaticMarkup(
    <AssistantReminderList
      settings={settings}
      devices={1}
      onChange={vi.fn()}
    />,
  );

const row = (html: string, key: string) =>
  new RegExp(`<li[^>]*data-reminder="${key}"[^>]*>(.*?)</li>`).exec(
    html,
  )?.[1] ?? "";

const switchOn = (html: string) =>
  /role="switch" aria-checked="true"/.test(html);

const ALL_OFF: AssistantReminderSettings = {
  ...DEFAULT_ASSISTANT_REMINDER_SETTINGS,
  weeklyReview: false,
};

describe("AssistantReminderList", () => {
  it("shows the four notices with the defaults: only the weekly review on, no hour", () => {
    const html = render();
    expect(html).toContain('id="assistente"');
    expect(switchOn(row(html, "weeklyReview"))).toBe(true);
    for (const key of ["mood", "habits", "journal"]) {
      expect(switchOn(row(html, key)), key).toBe(false);
    }
    expect(html).not.toContain("Horário");
    expect(html).toContain("Sábado e domingo, às 17h");
  });

  it("shows the hours of a daily notice that is on, with its own picked", () => {
    const html = render({
      ...DEFAULT_ASSISTANT_REMINDER_SETTINGS,
      mood: { on: true, hour: 17 },
    });
    const mood = row(html, "mood");
    expect(mood).toContain("Horário");
    expect(mood).toContain('aria-label="Horário do aviso de Humor do dia"');
    expect(mood).toMatch(/aria-checked="true"[^>]*>(<[^>]*>)*17h/);
    for (const hour of ["14h", "20h"]) expect(mood).toContain(hour);
    expect(row(html, "journal")).not.toContain("Horário");
  });
});

describe("assistantRemindersNote", () => {
  it("says when everything is off", () => {
    expect(assistantRemindersNote(2, ALL_OFF)).toBe(
      "Todos os avisos do Assistente estão desligados.",
    );
  });

  it("says when they arrive, and where without a device", () => {
    const when = assistantRemindersNote(1, DEFAULT_ASSISTANT_REMINDER_SETTINGS);
    expect(when).toContain("nunca mostram o que você registrou");
    expect(assistantRemindersNote(0, DEFAULT_ASSISTANT_REMINDER_SETTINGS)).toBe(
      `${when} Nenhum aparelho recebe ainda: ligue “Receber notificações” acima.`,
    );
    expect(
      assistantRemindersNote(0, DEFAULT_ASSISTANT_REMINDER_SETTINGS, true),
    ).toBe(`${when} Ficam no sino do app.`);
  });
});

describe("persistAssistantReminders", () => {
  it("resolves true when saved", async () => {
    mocks.save.mockResolvedValue({ data: undefined });
    expect(
      await persistAssistantReminders(
        DEFAULT_ASSISTANT_REMINDER_SETTINGS,
        vi.fn(),
      ),
    ).toBe(true);
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });

  it("offers Tentar de novo when the server refuses or the network fails", async () => {
    const retry = vi.fn();
    mocks.save.mockResolvedValue({
      serverError: "Autorize o Assistente para continuar.",
    });
    expect(
      await persistAssistantReminders(
        DEFAULT_ASSISTANT_REMINDER_SETTINGS,
        retry,
      ),
    ).toBe(false);
    expect(mocks.toast.error).toHaveBeenLastCalledWith(
      "Autorize o Assistente para continuar.",
      { action: { label: "Tentar de novo", onClick: retry } },
    );
    mocks.save.mockRejectedValue(new Error("offline"));
    expect(
      await persistAssistantReminders(
        DEFAULT_ASSISTANT_REMINDER_SETTINGS,
        retry,
      ),
    ).toBe(false);
    expect(mocks.toast.error).toHaveBeenCalledTimes(2);
  });
});
