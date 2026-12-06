import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  HabitReminderField,
  initialReminderHour,
} from "./habit-reminder-field";

// The hours' timing comes from Ajustes' block, which imports its action.
vi.mock("@/server/actions/assistant-reminders", () => ({
  saveAssistantRemindersAction: vi.fn(),
}));

const reduced = vi.hoisted(() => ({ value: false }));
vi.mock("motion/react", async (original) => ({
  ...(await original<typeof import("motion/react")>()),
  useReducedMotion: () => reduced.value,
}));

const render = (value: number | null, hasDevice = true) =>
  renderToStaticMarkup(
    <HabitReminderField
      value={value}
      onChange={() => {}}
      hasDevice={hasDevice}
    />,
  );

describe("HabitReminderField", () => {
  it("off: the switch only, with its name and description", () => {
    const html = render(null);
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="false"');
    expect(html).toContain('aria-label="Lembrete deste hábito"');
    expect(html).toContain("Um aviso no horário, só nos dias do hábito.");
    expect(html).not.toContain('role="radiogroup"');
    expect(html).not.toContain("ative as notificações");
  });

  it("on: the crons' six hours as radios, the chosen one checked, and the hint", () => {
    const html = render(20);
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('aria-label="Horário do lembrete"');
    expect(html.match(/role="radio"/g)).toHaveLength(6);
    for (const hour of ["14h", "17h", "19h", "20h", "21h", "22h"]) {
      expect(html).toContain(`>${hour}<`);
    }
    // The switch and one radio are checked; one tab stop in the group.
    expect(html.match(/role="radio" aria-checked="true"/g)).toHaveLength(1);
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html).toContain(
      "Chega entre 20h e 21h, se o hábito ainda não estiver marcado.",
    );
    expect(render(22)).toContain("Chega entre 22h e 23h");
  });

  it("without a device, says where to turn notifications on, with no link", () => {
    const html = render(19, false);
    expect(html).toContain("ative as notificações em Ajustes");
    expect(html).not.toContain("<a ");
    expect(render(19, true)).not.toContain("ative as notificações");
  });

  it("renders the same with reduced motion", () => {
    const normal = render(21);
    reduced.value = true;
    expect(render(21)).toBe(normal);
    reduced.value = false;
  });

  it("starts an hour no longer offered as off", () => {
    expect(initialReminderHour(19)).toBe(19);
    expect(initialReminderHour(15)).toBeNull();
    expect(initialReminderHour(null)).toBeNull();
    expect(initialReminderHour(undefined)).toBeNull();
  });
});
