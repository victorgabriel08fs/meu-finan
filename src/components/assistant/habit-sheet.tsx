"use client";

import { Archive, Minus, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { toast } from "sonner";
import { ColorPicker, IconPicker } from "@/components/planning/form/pickers";
import {
  type ActionResultLike,
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SheetContent } from "@/components/ui/sheet";
import { toastWithUndo } from "@/components/ui/toast";
import { WEEK_ORDER, WEEKDAY_NAMES, WEEKDAY_SHORT } from "@/lib/habits/labels";
import { HABIT_NAME_TAKEN } from "@/lib/habits/messages";
import {
  HABIT_COLORS,
  HABIT_ICON_NAMES,
  HABIT_NAME_MAX,
  HABIT_TIMES_MAX,
  type HabitColor,
  type HabitFrequency,
  type HabitFrequencyKind,
  type HabitIconName,
  type Weekday,
  WORKDAYS,
} from "@/lib/habits/rules";
import { cn } from "@/lib/utils";
import {
  archiveHabitAction,
  createHabitAction,
  deleteHabitAction,
  restoreHabitAction,
  updateHabitAction,
} from "@/server/actions/habits";
import type { Habit } from "@/server/domain/habits";
import { HabitIcon } from "./habit-icon";
import { HABIT_ICON_NAMES_PT } from "./habit-icons-ui";
import {
  type HabitReminderAccess,
  HabitReminderField,
  initialReminderHour,
} from "./habit-reminder-field";

const KIND_OPTIONS = [
  { value: "daily", label: "Todo dia" },
  { value: "weekdays", label: "Dias da semana" },
  { value: "weekly", label: "Vezes por semana" },
];

type Errors = Partial<Record<"name" | "days" | "form", string>>;

const habitPreview = (icon: string, color: string) => (
  <HabitIcon icon={icon} color={color} size="md" />
);

function fieldErrors(result: ActionResultLike) {
  return (
    (
      result?.validationErrors as
        | { fieldErrors?: Record<string, string[] | undefined> }
        | undefined
    )?.fieldErrors ?? {}
  );
}

/** Restores an archived habit (the toast's "Desfazer", the list's "Reativar"). */
export async function restoreHabit(id: string, name: string, quiet = false) {
  try {
    const failure = actionErrorMessage(await restoreHabitAction({ id }));
    if (failure) toast(failure);
    else if (!quiet) toast(`Hábito “${name}” reativado.`);
    return failure === null;
  } catch {
    toast(NETWORK_ERROR);
    return false;
  }
}

/**
 * "Novo hábito" / "Editar hábito": name, icon, colour, frequency and, with
 * notifications, the reminder's hour. Editing also archives (with
 * "Desfazer") and deletes, after a confirmation that replaces the form in
 * place.
 */
export function HabitSheet({
  habit,
  reminders,
  onDone,
  onSaved,
}: {
  habit: Habit | null;
  /** Null: no reminder block, and the hour saved stays as it is. */
  reminders: HabitReminderAccess | null;
  onDone: () => void;
  /** After creating or saving: the screen highlights the row. */
  onSaved?: (id: string) => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  // After the first step, each one replaces the other in place instead of
  // sliding in again.
  const [swap, setSwap] = useState(false);
  if (habit && confirmDelete) {
    return (
      <DeleteContent
        habit={habit}
        onCancel={() => setConfirmDelete(false)}
        onDeleted={onDone}
      />
    );
  }
  return (
    <FormContent
      habit={habit}
      reminders={reminders}
      swap={swap}
      onDone={onDone}
      onSaved={onSaved}
      onDelete={() => {
        setSwap(true);
        setConfirmDelete(true);
      }}
    />
  );
}

function FormContent({
  habit,
  reminders,
  swap,
  onDone,
  onSaved,
  onDelete,
}: {
  habit: Habit | null;
  reminders: HabitReminderAccess | null;
  swap: boolean;
  onDone: () => void;
  onSaved?: (id: string) => void;
  onDelete: () => void;
}) {
  const formId = useId();
  const iconLabelId = useId();
  const colorLabelId = useId();
  const kindLabelId = useId();
  const daysLabelId = useId();
  const initial = habit?.frequency ?? { kind: "daily" };
  const [name, setName] = useState(habit?.name ?? "");
  const [icon, setIcon] = useState<string>(habit?.icon ?? "droplet");
  const [color, setColor] = useState<string>(habit?.color ?? "cat-1");
  const [kind, setKind] = useState<HabitFrequencyKind>(initial.kind);
  const [days, setDays] = useState<Weekday[]>(
    initial.kind === "weekdays" ? initial.days : [...WORKDAYS],
  );
  const [times, setTimes] = useState(
    initial.kind === "weekly" ? initial.times : 3,
  );
  const [reminderHour, setReminderHour] = useState<number | null>(
    initialReminderHour(habit?.reminderHour),
  );
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState<"save" | "archive" | null>(null);

  function frequency(): HabitFrequency {
    if (kind === "weekdays") return { kind, days };
    if (kind === "weekly") return { kind, times };
    return { kind: "daily" };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: Errors = {};
    const trimmed = name.trim();
    if (trimmed === "") found.name = "Dê um nome ao hábito.";
    if (kind === "weekdays" && days.length === 0) {
      found.days = "Escolha pelo menos um dia.";
    }
    setErrors(found);
    if (Object.keys(found).length > 0) {
      requestAnimationFrame(() => {
        document
          .querySelector<HTMLElement>(
            `[data-habit-form="${formId}"] [aria-invalid="true"]`,
          )
          ?.focus();
      });
      return;
    }
    const input = {
      name: trimmed,
      icon: icon as HabitIconName,
      color: color as HabitColor,
      frequency: frequency(),
      ...(reminders ? { reminderHour } : {}),
    };
    setPending("save");
    try {
      const result = habit
        ? await updateHabitAction({ id: habit.id, ...input })
        : await createHabitAction(input);
      const failure = actionErrorMessage(result);
      if (failure) {
        const fields = fieldErrors(result);
        const nameError =
          fields.name?.[0] ??
          (failure === HABIT_NAME_TAKEN ? failure : undefined);
        setErrors({
          name: nameError,
          days: fields["frequency.days"]?.[0],
          form: nameError ? undefined : failure,
        });
        return;
      }
      toast(habit ? "Hábito salvo." : `Hábito “${input.name}” criado.`);
      const id = habit?.id ?? result?.data?.id;
      if (id) onSaved?.(id);
      onDone();
    } catch {
      setErrors({ form: NETWORK_ERROR });
    } finally {
      setPending(null);
    }
  }

  async function archive(target: Habit) {
    setPending("archive");
    try {
      const failure = actionErrorMessage(
        await archiveHabitAction({ id: target.id }),
      );
      if (failure) {
        setErrors({ form: failure });
        return;
      }
      onDone();
      toastWithUndo(`Hábito “${target.name}” arquivado.`, () => {
        void restoreHabit(target.id, target.name, true);
      });
    } catch {
      setErrors({ form: NETWORK_ERROR });
    } finally {
      setPending(null);
    }
  }

  function toggleDay(day: Weekday) {
    setDays((current) =>
      current.includes(day)
        ? current.filter((each) => each !== day)
        : [...current, day],
    );
    setErrors((current) => ({ ...current, days: undefined }));
  }

  const timesLabel =
    times === 1 ? "1 vez por semana" : `${times} vezes por semana`;
  const near = name.length >= HABIT_NAME_MAX - 10;
  const full = name.length >= HABIT_NAME_MAX;

  return (
    <SheetContent
      swap={swap}
      title={habit ? "Editar hábito" : "Novo hábito"}
      footer={
        <>
          <FieldError id={`${formId}-form-error`}>{errors.form}</FieldError>
          <Button
            type="submit"
            form={formId}
            size="lg"
            className="w-full"
            loading={pending === "save"}
            disabled={pending !== null}
          >
            {habit ? "Salvar" : "Criar hábito"}
          </Button>
          {habit && !habit.archived ? (
            <Button
              variant="secondary"
              size="lg"
              className="w-full"
              loading={pending === "archive"}
              disabled={pending !== null}
              onClick={() => void archive(habit)}
            >
              <Archive aria-hidden="true" />
              Arquivar hábito
            </Button>
          ) : null}
          {habit ? (
            <Button
              variant="ghost"
              size="lg"
              className="w-full text-danger hover:bg-danger-soft/60 active:bg-danger-soft"
              disabled={pending !== null}
              onClick={onDelete}
            >
              <Trash2 aria-hidden="true" />
              Excluir hábito
            </Button>
          ) : null}
        </>
      }
    >
      <form
        id={formId}
        data-habit-form={formId}
        onSubmit={submit}
        noValidate
        className="flex flex-col gap-6 pb-2"
      >
        <div className="flex items-end gap-3">
          <HabitIcon icon={icon} color={color} size="lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Label htmlFor={`${formId}-name`}>Nome</Label>
            <Input
              id={`${formId}-name`}
              value={name}
              maxLength={HABIT_NAME_MAX}
              autoComplete="off"
              enterKeyHint="done"
              placeholder="Ex.: Ler 10 páginas"
              onChange={(event) => {
                setName(event.target.value);
                setErrors((current) => ({ ...current, name: undefined }));
              }}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={
                cn(
                  errors.name && `${formId}-name-error`,
                  near && `${formId}-name-count`,
                ) || undefined
              }
            />
          </div>
        </div>
        {near || errors.name ? (
          <div className="-mt-4 flex flex-col gap-1">
            <FieldError id={`${formId}-name-error`}>{errors.name}</FieldError>
            {near ? (
              <p
                id={`${formId}-name-count`}
                className={cn(
                  "text-caption tabular-nums",
                  full ? "font-semibold text-warning" : "text-fg-3",
                )}
              >
                {full
                  ? `Limite de ${HABIT_NAME_MAX} caracteres.`
                  : `${name.length} de ${HABIT_NAME_MAX} caracteres`}
              </p>
            ) : null}
          </div>
        ) : null}
        {/* Said once, when the limit is reached (not on every key). */}
        <span aria-live="polite" className="sr-only">
          {full ? `Limite de ${HABIT_NAME_MAX} caracteres.` : ""}
        </span>
        <div className="flex flex-col gap-2">
          <span id={iconLabelId} className="text-callout font-semibold text-fg">
            Ícone
          </span>
          <IconPicker
            icons={HABIT_ICON_NAMES}
            value={icon}
            onChange={setIcon}
            color={color}
            labelledBy={iconLabelId}
            names={HABIT_ICON_NAMES_PT}
            renderIcon={habitPreview}
          />
        </div>
        <div className="flex flex-col gap-2">
          <span
            id={colorLabelId}
            className="text-callout font-semibold text-fg"
          >
            Cor
          </span>
          <ColorPicker
            colors={HABIT_COLORS}
            value={color}
            onChange={setColor}
            labelledBy={colorLabelId}
          />
        </div>
        <div className="flex flex-col gap-3">
          <span id={kindLabelId} className="text-callout font-semibold text-fg">
            Frequência
          </span>
          <SegmentedControl
            options={KIND_OPTIONS}
            value={kind}
            onValueChange={(value) => {
              setKind(value as HabitFrequencyKind);
              setErrors((current) => ({ ...current, days: undefined }));
            }}
            ariaLabel="Frequência"
          />
          {kind === "weekdays" ? (
            <div className="flex flex-col gap-2">
              <span id={daysLabelId} className="sr-only">
                Dias da semana
              </span>
              <fieldset
                aria-labelledby={daysLabelId}
                className="m-0 grid min-w-0 grid-cols-7 gap-1 border-0 p-0"
              >
                {WEEK_ORDER.map((day, index) => {
                  const on = days.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={on}
                      aria-label={WEEKDAY_NAMES[day]}
                      aria-invalid={
                        index === 0 && errors.days ? true : undefined
                      }
                      aria-describedby={
                        errors.days ? `${formId}-days-error` : undefined
                      }
                      onClick={() => toggleDay(day)}
                      className={cn(
                        "flex h-11 min-w-0 items-center justify-center rounded-full border text-callout font-bold transition-[background-color,border-color,color,scale] duration-100 ease-standard active:scale-94 motion-reduce:active:scale-100",
                        on
                          ? "border-primary bg-primary-soft text-on-primary-soft"
                          : "border-border bg-surface text-fg-2 hover:text-fg",
                      )}
                    >
                      {WEEKDAY_SHORT[day]}
                    </button>
                  );
                })}
              </fieldset>
              <FieldError id={`${formId}-days-error`}>{errors.days}</FieldError>
            </div>
          ) : null}
          {kind === "weekly" ? (
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Menos uma vez"
                aria-disabled={times <= 1 || undefined}
                onClick={() => setTimes((n) => Math.max(1, n - 1))}
                className="inline-flex size-11 items-center justify-center rounded-full bg-surface-2 text-fg transition-[scale,background-color] duration-100 active:scale-94 active:bg-surface-3 aria-disabled:text-fg-3/50 aria-disabled:active:scale-100 motion-reduce:active:scale-100"
              >
                <Minus aria-hidden="true" className="size-5" />
              </button>
              <output
                aria-live="polite"
                className="min-w-0 flex-1 text-center text-body font-semibold text-fg tabular-nums"
              >
                {timesLabel}
              </output>
              <button
                type="button"
                aria-label="Mais uma vez"
                aria-disabled={times >= HABIT_TIMES_MAX || undefined}
                onClick={() =>
                  setTimes((n) => Math.min(HABIT_TIMES_MAX, n + 1))
                }
                className="inline-flex size-11 items-center justify-center rounded-full bg-surface-2 text-fg transition-[scale,background-color] duration-100 active:scale-94 active:bg-surface-3 aria-disabled:text-fg-3/50 aria-disabled:active:scale-100 motion-reduce:active:scale-100"
              >
                <Plus aria-hidden="true" className="size-5" />
              </button>
            </div>
          ) : null}
        </div>
        {reminders ? (
          <HabitReminderField
            value={reminderHour}
            onChange={setReminderHour}
            hasDevice={reminders.hasDevice}
          />
        ) : null}
      </form>
    </SheetContent>
  );
}

function DeleteContent({
  habit,
  onCancel,
  onDeleted,
}: {
  habit: Habit;
  onCancel: () => void;
  onDeleted: () => void;
}) {
  const id = useId();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function remove() {
    setPending(true);
    setError(undefined);
    try {
      const failure = actionErrorMessage(
        await deleteHabitAction({ id: habit.id }),
      );
      if (failure) {
        setError(failure);
        return;
      }
      toast(`Hábito “${habit.name}” excluído.`);
      onDeleted();
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setPending(false);
    }
  }

  return (
    <SheetContent
      swap
      title={`Excluir “${habit.name}”?`}
      description="Apaga o hábito e todas as marcações. Para só tirar da lista e manter o histórico, arquive. Não dá para desfazer."
      footer={
        <>
          <FieldError id={`${id}-error`}>{error}</FieldError>
          <Button
            variant="destructive"
            size="lg"
            className="w-full"
            loading={pending}
            onClick={() => void remove()}
          >
            <Trash2 aria-hidden="true" />
            Excluir hábito
          </Button>
          <Button
            variant="secondary"
            size="lg"
            className="w-full"
            onClick={onCancel}
          >
            Cancelar
          </Button>
        </>
      }
    />
  );
}
