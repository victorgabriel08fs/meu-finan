"use client";

import { Archive, Check, Plus, Trash2, X } from "lucide-react";
import { type FormEvent, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { CategoryIcon } from "@/components/finance/category-icon";
import { useRovingRadios } from "@/components/planning/form/pickers";
import {
  type ActionResultLike,
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetContent } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { toastWithUndo } from "@/components/ui/toast";
import { addMonthsToDate, iso, parse } from "@/lib/finance/dates";
import { shortDateLabel } from "@/lib/format/date";
import {
  PERSONAL_GOAL_DEADLINE_FAR,
  PERSONAL_GOAL_DEADLINE_PAST,
  PERSONAL_GOAL_NAME_EMPTY,
  STEP_LIMIT,
} from "@/lib/personal-goals/messages";
import {
  AREA_META,
  normalizeGoalText,
  PERSONAL_GOAL_AREAS,
  PERSONAL_GOAL_DEADLINE_MAX_YEARS,
  PERSONAL_GOAL_NAME_MAX,
  PERSONAL_GOAL_STEP_MAX,
  PERSONAL_GOAL_STEPS_MAX,
  type PersonalGoalArea,
} from "@/lib/personal-goals/rules";
import type { PersonalGoalTemplate } from "@/lib/personal-goals/templates";
import { cn } from "@/lib/utils";
import {
  archivePersonalGoalAction,
  createPersonalGoalAction,
  deletePersonalGoalAction,
  restorePersonalGoalAction,
  updatePersonalGoalAction,
} from "@/server/actions/personal-goals";
import type { GoalOption } from "@/server/domain/goals";
import type { PersonalGoal } from "@/server/domain/personal-goals";
import { PersonalGoalIcon } from "./personal-goal-icon";

type Errors = Partial<
  Record<"name" | "deadline" | "financial" | "steps" | "form", string>
>;

function fieldErrors(result: ActionResultLike) {
  return (
    (
      result?.validationErrors as
        | { fieldErrors?: Record<string, string[] | undefined> }
        | undefined
    )?.fieldErrors ?? {}
  );
}

/** Restores an archived goal (the toast's "Desfazer", the list's "Reativar"). */
export async function restorePersonalGoal(
  id: string,
  name: string,
  quiet = false,
) {
  try {
    const failure = actionErrorMessage(await restorePersonalGoalAction({ id }));
    if (failure) toast(failure);
    else if (!quiet) toast(`Meta “${name}” reativada.`);
    return failure === null;
  } catch {
    toast(NETWORK_ERROR);
    return false;
  }
}

/** Everything a sheet that creates or edits a goal needs from the screen. */
export type PersonalGoalSheetProps = {
  today: string;
  /** null creates. */
  goal: PersonalGoal | null;
  /** A suggestion to start from (create only). */
  template?: PersonalGoalTemplate | null;
  financialOptions: readonly GoalOption[];
  onDone: () => void;
  /** After creating or saving: the screen highlights the goal. */
  onSaved?: (id: string) => void;
  /**
   * After deleting, when the screen leaves (the detail goes to the list):
   * the action then skips its refresh. Defaults to onDone.
   */
  onDeleted?: () => void;
};

/**
 * "Nova meta" / "Editar meta": name, area, an optional deadline, the steps
 * (create only) and an optional financial goal. Editing also archives (with
 * "Desfazer") and deletes, after a confirmation that replaces the form in
 * place.
 */
export function PersonalGoalSheet(props: PersonalGoalSheetProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [swap, setSwap] = useState(false);
  if (props.goal && confirmDelete) {
    return (
      <DeleteContent
        goal={props.goal}
        leaving={props.onDeleted !== undefined}
        onCancel={() => setConfirmDelete(false)}
        onDeleted={props.onDeleted ?? props.onDone}
      />
    );
  }
  return (
    <FormContent
      today={props.today}
      goal={props.goal}
      template={props.template}
      financialOptions={props.financialOptions}
      onDone={props.onDone}
      onSaved={props.onSaved}
      swap={swap}
      onDelete={() => {
        setSwap(true);
        setConfirmDelete(true);
      }}
    />
  );
}

let stepKey = 0;
const draftStep = (value = "") => ({ key: ++stepKey, value });

function FormContent({
  today,
  goal,
  template,
  financialOptions,
  onDone,
  onSaved,
  swap,
  onDelete,
}: Omit<PersonalGoalSheetProps, "onDeleted"> & {
  swap: boolean;
  onDelete: () => void;
}) {
  const formId = useId();
  const areaLabelId = useId();
  const deadlineLabelId = useId();
  const stepsLabelId = useId();
  const financialLabelId = useId();
  const [name, setName] = useState(goal?.name ?? template?.name ?? "");
  const [area, setArea] = useState<PersonalGoalArea>(
    goal?.area ?? template?.area ?? "personal",
  );
  const [hasDeadline, setHasDeadline] = useState(goal?.deadline != null);
  const [deadline, setDeadline] = useState(goal?.deadline ?? "");
  const [steps, setSteps] = useState(() =>
    (template?.steps ?? [""]).map((value) => draftStep(value)),
  );
  const [financialId, setFinancialId] = useState<string>(
    goal?.financialGoalId ?? "",
  );
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState<"save" | "archive" | null>(null);
  const stepInputs = useRef(new Map<number, HTMLInputElement>());
  const focusStep = useRef<number | null>(null);

  const maxDeadline = iso(
    addMonthsToDate(parse(today), PERSONAL_GOAL_DEADLINE_MAX_YEARS * 12),
  );
  const near = name.length >= PERSONAL_GOAL_NAME_MAX - 10;
  const full = name.length >= PERSONAL_GOAL_NAME_MAX;
  // Picking a financial goal archived since then is kept, never offered anew.
  const options = financialOptions;
  const keptArchived =
    goal?.financialGoalId &&
    !options.some((option) => option.id === goal.financialGoalId);

  function validate(): Errors {
    const found: Errors = {};
    if (normalizeGoalText(name) === "") found.name = PERSONAL_GOAL_NAME_EMPTY;
    if (hasDeadline && deadline !== (goal?.deadline ?? "")) {
      if (deadline === "" || deadline < today) {
        found.deadline = PERSONAL_GOAL_DEADLINE_PAST;
      } else if (deadline > maxDeadline) {
        found.deadline = PERSONAL_GOAL_DEADLINE_FAR;
      }
    }
    return found;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      requestAnimationFrame(() => {
        document
          .querySelector<HTMLElement>(
            `[data-goal-form="${formId}"] [aria-invalid="true"]`,
          )
          ?.focus();
      });
      return;
    }
    const fields = {
      name: normalizeGoalText(name),
      area,
      deadline: hasDeadline && deadline !== "" ? deadline : null,
      financialGoalId: financialId === "" ? null : financialId,
    };
    setPending("save");
    try {
      const result = goal
        ? await updatePersonalGoalAction({ id: goal.id, ...fields })
        : await createPersonalGoalAction({
            ...fields,
            steps: steps
              .map((step) => normalizeGoalText(step.value))
              .filter((step) => step !== ""),
          });
      const failure = actionErrorMessage(result);
      if (failure) {
        const byField = fieldErrors(result);
        const next: Errors = {
          name: byField.name?.[0],
          deadline:
            byField.deadline?.[0] ??
            (failure === PERSONAL_GOAL_DEADLINE_PAST ||
            failure === PERSONAL_GOAL_DEADLINE_FAR
              ? failure
              : undefined),
          steps: byField.steps?.[0],
        };
        if (!next.name && !next.deadline && !next.steps) next.form = failure;
        setErrors(next);
        return;
      }
      toast(goal ? "Meta salva." : `Meta “${fields.name}” criada.`);
      const id = goal?.id ?? result?.data?.id;
      if (id) onSaved?.(id);
      onDone();
    } catch {
      setErrors({ form: NETWORK_ERROR });
    } finally {
      setPending(null);
    }
  }

  async function archive(target: PersonalGoal) {
    setPending("archive");
    try {
      const failure = actionErrorMessage(
        await archivePersonalGoalAction({ id: target.id }),
      );
      if (failure) {
        setErrors({ form: failure });
        return;
      }
      onDone();
      toastWithUndo(`Meta “${target.name}” arquivada.`, () => {
        void restorePersonalGoal(target.id, target.name, true);
      });
    } catch {
      setErrors({ form: NETWORK_ERROR });
    } finally {
      setPending(null);
    }
  }

  function addStepField() {
    const step = draftStep();
    focusStep.current = step.key;
    setSteps((current) => [...current, step]);
    requestAnimationFrame(() => {
      if (focusStep.current === null) return;
      stepInputs.current.get(focusStep.current)?.focus();
      focusStep.current = null;
    });
  }

  function removeStepField(index: number) {
    setSteps((current) => current.filter((_, i) => i !== index));
    setErrors((current) => ({ ...current, steps: undefined }));
  }

  const areaRadios = useRovingRadios(PERSONAL_GOAL_AREAS, area, setArea);
  const financialValues = ["", ...options.map((option) => option.id)];
  if (keptArchived && goal?.financialGoalId) {
    financialValues.push(goal.financialGoalId);
  }
  const financialRadios = useRovingRadios(
    financialValues,
    financialId,
    setFinancialId,
  );

  return (
    <SheetContent
      swap={swap}
      title={goal ? "Editar meta" : "Nova meta"}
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
            {goal ? "Salvar" : "Criar meta"}
          </Button>
          {goal ? (
            // Archive and delete share one row of 44px buttons (they wrap
            // with large text), so the footer stays short.
            <div className="flex flex-wrap gap-2">
              {goal.status !== "archived" ? (
                <Button
                  variant="secondary"
                  className="max-w-full flex-[1_1_7rem]"
                  aria-label="Arquivar meta"
                  loading={pending === "archive"}
                  disabled={pending !== null}
                  onClick={() => void archive(goal)}
                >
                  <Archive aria-hidden="true" />
                  Arquivar
                </Button>
              ) : null}
              <Button
                variant="ghost"
                className="max-w-full flex-[1_1_7rem] text-danger hover:bg-danger-soft/60 active:bg-danger-soft"
                aria-label="Excluir meta"
                disabled={pending !== null}
                onClick={onDelete}
              >
                <Trash2 aria-hidden="true" />
                Excluir
              </Button>
            </div>
          ) : null}
        </>
      }
    >
      <form
        id={formId}
        data-goal-form={formId}
        onSubmit={submit}
        noValidate
        className="flex flex-col gap-6 pb-2"
      >
        <div className="flex items-end gap-3">
          <PersonalGoalIcon area={area} size="lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Label htmlFor={`${formId}-name`}>Nome</Label>
            <Input
              id={`${formId}-name`}
              value={name}
              maxLength={PERSONAL_GOAL_NAME_MAX}
              autoComplete="off"
              enterKeyHint="done"
              placeholder="Ex.: Tirar a certificação de nuvem"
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
                  ? `Limite de ${PERSONAL_GOAL_NAME_MAX} caracteres.`
                  : `${name.length} de ${PERSONAL_GOAL_NAME_MAX} caracteres`}
              </p>
            ) : null}
          </div>
        ) : null}
        <span aria-live="polite" className="sr-only">
          {full ? `Limite de ${PERSONAL_GOAL_NAME_MAX} caracteres.` : ""}
        </span>

        <div className="@container flex flex-col gap-2">
          <span id={areaLabelId} className="text-callout font-semibold text-fg">
            Área
          </span>
          <div
            role="radiogroup"
            aria-labelledby={areaLabelId}
            onKeyDown={areaRadios.onKeyDown}
            className="grid grid-cols-2 gap-2 @min-[30rem]:grid-cols-4"
          >
            {PERSONAL_GOAL_AREAS.map((value, index) => {
              const selected = value === area;
              return (
                // biome-ignore lint/a11y/useSemanticElements: styled radio; keyboard handled by the group
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setArea(value)}
                  {...areaRadios.bind(index)}
                  className={cn(
                    // "Relacionamentos" takes a whole row of 2 (2 of 4).
                    value === "relationships" && "col-span-2",
                    "flex min-h-11 min-w-0 items-center gap-2 rounded-control border px-2 py-1.5 text-left text-callout font-semibold transition-[background-color,border-color,color,scale] duration-100 ease-standard active:scale-97 motion-reduce:active:scale-100",
                    selected
                      ? "border-primary bg-primary-soft text-on-primary-soft"
                      : "border-border bg-surface text-fg-2 hover:text-fg",
                  )}
                >
                  <PersonalGoalIcon area={value} size="sm" />
                  <span className="min-w-0 break-words hyphens-auto">
                    {AREA_META[value].label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <span
              id={deadlineLabelId}
              className="min-w-0 text-callout font-semibold text-fg"
            >
              Definir um prazo
            </span>
            <Switch
              checked={hasDeadline}
              labelledBy={deadlineLabelId}
              onCheckedChange={(on) => {
                setHasDeadline(on);
                setErrors((current) => ({ ...current, deadline: undefined }));
              }}
            />
          </div>
          {hasDeadline ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${formId}-deadline`}>Prazo</Label>
              <Input
                id={`${formId}-deadline`}
                type="date"
                value={deadline}
                min={today}
                max={maxDeadline}
                onChange={(event) => {
                  setDeadline(event.target.value);
                  setErrors((current) => ({
                    ...current,
                    deadline: undefined,
                  }));
                }}
                aria-invalid={errors.deadline ? true : undefined}
                aria-describedby={
                  errors.deadline ? `${formId}-deadline-error` : undefined
                }
              />
              <FieldError id={`${formId}-deadline-error`}>
                {errors.deadline}
              </FieldError>
              {deadline && !errors.deadline ? (
                <p className="text-caption text-fg-2">
                  {`Até ${shortDateLabel(deadline, deadline.slice(0, 4) !== today.slice(0, 4))}`}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        {goal ? null : (
          <div className="flex flex-col gap-2">
            <span
              id={stepsLabelId}
              className="text-callout font-semibold text-fg"
            >
              Etapas
            </span>
            <ol aria-labelledby={stepsLabelId} className="flex flex-col gap-2">
              {steps.map((step, index) => (
                <li key={step.key} className="flex items-center gap-1">
                  <Input
                    ref={(node) => {
                      if (node) stepInputs.current.set(step.key, node);
                      else stepInputs.current.delete(step.key);
                    }}
                    aria-label={`Etapa ${index + 1}`}
                    placeholder={`Etapa ${index + 1}`}
                    value={step.value}
                    maxLength={PERSONAL_GOAL_STEP_MAX}
                    autoComplete="off"
                    onChange={(event) => {
                      const value = event.target.value;
                      setSteps((current) =>
                        current.map((each) =>
                          each.key === step.key ? { ...each, value } : each,
                        ),
                      );
                    }}
                  />
                  <IconButton
                    label={`Remover etapa ${index + 1}`}
                    onClick={() => removeStepField(index)}
                    className="[&_svg]:size-5"
                  >
                    <X aria-hidden="true" />
                  </IconButton>
                </li>
              ))}
            </ol>
            {steps.length < PERSONAL_GOAL_STEPS_MAX ? (
              <Button
                variant="ghost"
                className="max-w-full shrink self-start"
                onClick={addStepField}
              >
                <Plus aria-hidden="true" />
                Adicionar etapa
              </Button>
            ) : (
              <p className="text-caption text-fg-2">{STEP_LIMIT}</p>
            )}
            <FieldError id={`${formId}-steps-error`}>{errors.steps}</FieldError>
            <p className="text-caption text-fg-2">
              Você pode mudar as etapas depois.
            </p>
          </div>
        )}

        {options.length > 0 || keptArchived ? (
          <div className="flex flex-col gap-2">
            <span
              id={financialLabelId}
              className="text-callout font-semibold text-fg"
            >
              Meta financeira
            </span>
            <div
              role="radiogroup"
              aria-labelledby={financialLabelId}
              aria-describedby={`${formId}-financial-hint`}
              onKeyDown={financialRadios.onKeyDown}
              className="overflow-hidden rounded-2xl border border-border [&>*+*]:border-t [&>*+*]:border-border"
            >
              {financialValues.map((value, index) => {
                const option = options.find((each) => each.id === value);
                const selected = value === financialId;
                const label =
                  value === ""
                    ? "Nenhuma"
                    : (option?.name ?? "Meta financeira arquivada");
                return (
                  // biome-ignore lint/a11y/useSemanticElements: styled radio; keyboard handled by the group
                  <button
                    key={value || "none"}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setFinancialId(value)}
                    {...financialRadios.bind(index)}
                    className={cn(
                      "flex min-h-13 w-full items-center gap-3 px-3 py-2 text-left text-body transition-colors duration-100 ease-standard",
                      selected
                        ? "bg-primary-soft text-on-primary-soft"
                        : "bg-surface text-fg",
                    )}
                  >
                    {option ? (
                      <CategoryIcon icon={option.icon} color={option.color} />
                    ) : null}
                    <span className="min-w-0 flex-1 break-words">{label}</span>
                    <Check
                      aria-hidden="true"
                      className={cn(
                        "size-5 shrink-0",
                        selected ? "opacity-100" : "opacity-0",
                      )}
                    />
                  </button>
                );
              })}
            </div>
            <p
              id={`${formId}-financial-hint`}
              className="text-caption text-fg-2"
            >
              Mostra quanto você já juntou para ela. Não muda nada na meta
              financeira.
            </p>
          </div>
        ) : null}
      </form>
    </SheetContent>
  );
}

function DeleteContent({
  goal,
  leaving,
  onCancel,
  onDeleted,
}: {
  goal: PersonalGoal;
  /** The screen leaves after deleting (no refresh of the current page). */
  leaving: boolean;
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
        await deletePersonalGoalAction({ id: goal.id, leaving }),
      );
      if (failure) {
        setError(failure);
        return;
      }
      toast(`Meta “${goal.name}” excluída.`);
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
      title={`Excluir “${goal.name}”?`}
      description="Apaga a meta e as etapas. Para só tirar da lista e manter o histórico, arquive. Não dá para desfazer."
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
            Excluir meta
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
