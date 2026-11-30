"use client";

import { CircleCheck, Clock, Pencil, Repeat, Trash, Users } from "lucide-react";
import Link from "next/link";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { CategoryIcon } from "@/components/finance/category-icon";
import { Money } from "@/components/money/money";
import { DivideForm } from "@/components/sharing/divide-form";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { categoryLabel } from "@/lib/categories/hierarchy";
import { isInGrace } from "@/lib/finance/business-days";
import { fullDateLabel, relativeDayLabel } from "@/lib/format/date";
import { graceLabel, nonBusinessDetail } from "@/lib/format/due-day";
import { adjustmentIcon, adjustmentLabel } from "@/lib/transactions/kind-label";
import type { ShareTarget } from "@/server/domain/sharing/groups";
import type { TagItem } from "@/server/domain/tags";
import {
  type EditScope,
  editScopeOptions,
  editScopePrompt,
  recurrenceLabel,
  type StatementItem,
  transferEnds,
} from "./statement-data";
import type { FilterCategory } from "./statement-filters";
import { TransactionEditForm } from "./transaction-edit-form";

export type DeleteScope = "this" | "future" | "all";

type Mode = "view" | "edit" | "delete" | "divide";

type TransactionDetailSheetProps = {
  /** Entry on screen; kept while the sheet animates out. */
  item: StatementItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: string;
  categories: FilterCategory[];
  /** Every tag of the person (archived ones too), for the edit form. */
  tags?: TagItem[];
  onSetPaid: (item: StatementItem, paid: boolean) => void;
  onDelete: (item: StatementItem, scope: DeleteScope) => void;
  /** Row that opened the sheet: the focus goes back to it. */
  returnFocusRef: RefObject<HTMLElement | null>;
  /**
   * The groups an expense can be divided in ("Dividir"); null while
   * financas_compartilhadas is off.
   */
  sharing?: ShareTarget[] | null;
};

const KIND_LABEL: Record<StatementItem["kind"], string> = {
  income: "Receita",
  expense: "Despesa",
  transfer: "Transferência",
  adjustment: "Ajuste de saldo",
};

/**
 * "Pago", "Agendado", "Vence hoje", "Vencido" (expenses) or "Pendente"; an
 * expense due on a non-business day reads "Prazo até seg, 16 nov" up to the
 * next business day, instead of "Vencido".
 */
export function statusOf(
  item: StatementItem,
  today: string,
): { label: string; tone: BadgeTone } {
  if (item.status === "paid") return { label: "Pago", tone: "primary" };
  if (item.occurredOn > today) return { label: "Agendado", tone: "neutral" };
  if (item.kind !== "expense") return { label: "Pendente", tone: "warning" };
  if (isInGrace(item.occurredOn, item.nonBusinessDue, today)) {
    return {
      label: graceLabel(item.nonBusinessDue.nextBusinessDay, today),
      tone: "warning",
    };
  }
  return item.occurredOn === today
    ? { label: "Vence hoje", tone: "warning" }
    : { label: "Vencido", tone: "danger" };
}

/**
 * Detail of an entry (doc 02 §6.6) in a sheet over the statement: icon,
 * amount, status and the grouped facts, with Marcar como pago/pendente,
 * Editar (inline form) and Excluir (with a scope for installments and
 * recurrences; undone from the toast).
 */
export function TransactionDetailSheet({
  item,
  open,
  onOpenChange,
  today,
  categories,
  tags = [],
  onSetPaid,
  onDelete,
  returnFocusRef,
  sharing = null,
}: TransactionDetailSheetProps) {
  const [mode, setMode] = useState<Mode>("view");
  const [saving, setSaving] = useState(false);
  const [divideError, setDivideError] = useState<string | null>(null);
  // Saving a series asks where the edit applies; the footer holds the choices.
  const [askingScope, setAskingScope] = useState(false);
  const scopeAnswer = useRef<((scope: EditScope | null) => void) | null>(null);
  const formId = useId();
  const itemId = item?.id;

  // Every opening (or another entry) starts on the details.
  useEffect(() => {
    if (open && itemId) {
      setMode("view");
      setSaving(false);
      setDivideError(null);
    }
  }, [open, itemId]);

  // Closing the sheet drops a pending question.
  useEffect(() => {
    if (open) return;
    const answer = scopeAnswer.current;
    scopeAnswer.current = null;
    setAskingScope(false);
    answer?.(null);
  }, [open]);

  function chooseScope(): Promise<EditScope | null> {
    scopeAnswer.current?.(null);
    return new Promise((resolve) => {
      scopeAnswer.current = resolve;
      setAskingScope(true);
    });
  }

  function answerScope(scope: EditScope | null) {
    const answer = scopeAnswer.current;
    scopeAnswer.current = null;
    setAskingScope(false);
    answer?.(scope);
  }

  if (!item) {
    return <Sheet open={false} onOpenChange={onOpenChange} />;
  }

  const pending = item.status === "pending";
  const transfer = item.kind === "transfer";
  const adjustment = item.kind === "adjustment";
  // A contribution to a goal without a linked account (doc 02 §6.10).
  const goalId = adjustment ? item.goalId : null;
  const status = statusOf(item, today);
  const nonBusiness =
    pending && item.kind === "expense" ? (item.nonBusinessDue ?? null) : null;

  function requestDelete(target: StatementItem) {
    if (target.installment || target.recurring) setMode("delete");
    else onDelete(target, "this");
  }

  let footer: ReactNode;
  if (mode === "edit" && askingScope) {
    footer = (
      <>
        <p className="pb-1 text-callout text-fg-2">{editScopePrompt(item)}</p>
        {editScopeOptions(item).map((option) => (
          <Button
            key={option.value}
            variant="secondary"
            size="lg"
            className="w-full"
            onClick={() => answerScope(option.value)}
          >
            {option.label}
          </Button>
        ))}
        <Button
          variant="ghost"
          className="w-full"
          onClick={() => answerScope(null)}
        >
          Voltar
        </Button>
      </>
    );
  } else if (mode === "edit") {
    footer = (
      <>
        <Button
          type="submit"
          form={formId}
          size="lg"
          className="w-full"
          loading={saving}
        >
          Salvar alterações
        </Button>
        <Button
          variant="ghost"
          className="w-full"
          disabled={saving}
          onClick={() => setMode("view")}
        >
          Cancelar
        </Button>
      </>
    );
  } else if (mode === "divide") {
    footer = (
      <>
        <FieldError id={`${formId}-divide-error`}>{divideError}</FieldError>
        <Button
          type="submit"
          form={formId}
          size="lg"
          className="w-full"
          loading={saving}
        >
          Dividir
        </Button>
        <Button
          variant="ghost"
          className="w-full"
          disabled={saving}
          onClick={() => setMode("view")}
        >
          Cancelar
        </Button>
      </>
    );
  } else if (mode === "delete") {
    const installment = item.installment;
    footer = (
      <>
        <p className="pb-1 text-callout text-fg-2">
          {installment
            ? `Esta é a parcela ${installment.number} de ${installment.count}. O que você quer excluir?`
            : "Este lançamento se repete. O que você quer excluir?"}
        </p>
        <Button
          variant="secondary"
          size="lg"
          className="w-full text-danger"
          onClick={() => onDelete(item, "this")}
        >
          {installment ? "Só esta parcela" : "Só este"}
        </Button>
        <Button
          variant="destructive"
          size="lg"
          className="w-full"
          onClick={() => onDelete(item, installment ? "all" : "future")}
        >
          {installment ? "Todas as parcelas" : "Este e os próximos"}
        </Button>
        <Button
          variant="ghost"
          className="w-full"
          onClick={() => setMode("view")}
        >
          Cancelar
        </Button>
      </>
    );
  } else {
    const canDivide =
      sharing !== null &&
      sharing.length > 0 &&
      item.kind === "expense" &&
      item.amountCents < 0 &&
      !item.sharedIn;
    footer = (
      <>
        {canDivide ? (
          <Button
            variant="secondary"
            size="lg"
            className="w-full"
            onClick={() => setMode("divide")}
          >
            <Users aria-hidden="true" />
            Dividir
          </Button>
        ) : null}
        {adjustment ? null : (
          <Button
            variant={pending ? "tonal" : "secondary"}
            size="lg"
            className="w-full"
            onClick={() => onSetPaid(item, pending)}
          >
            {pending ? (
              <CircleCheck aria-hidden="true" />
            ) : (
              <Clock aria-hidden="true" />
            )}
            {pending ? "Marcar como pago" : "Marcar como pendente"}
          </Button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => setMode("edit")}>
            <Pencil aria-hidden="true" />
            Editar
          </Button>
          <Button
            variant="ghost"
            className="text-danger hover:bg-danger-soft active:bg-danger-soft"
            onClick={() => requestDelete(item)}
          >
            <Trash aria-hidden="true" />
            Excluir
          </Button>
        </div>
      </>
    );
  }

  const ends = transfer ? transferEnds(item) : null;
  // "Mercado › Padaria", with "(arquivada)" as the edit select shows it.
  const itemCategory = item.categoryId
    ? categories.find((category) => category.id === item.categoryId)
    : undefined;
  const categoryText = itemCategory
    ? `${categoryLabel(itemCategory, categories)}${itemCategory.archived ? " (arquivada)" : ""}`
    : item.categoryName;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title={
          mode === "edit"
            ? "Editar lançamento"
            : mode === "divide"
              ? "Dividir despesa"
              : item.description
        }
        footer={footer}
        className="md:max-w-120"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const target = returnFocusRef.current;
          if (target?.isConnected) target.focus({ preventScroll: true });
        }}
      >
        {mode === "divide" && sharing ? (
          <DivideForm
            key={item.id}
            formId={formId}
            transaction={item}
            groups={sharing}
            onPendingChange={setSaving}
            onError={setDivideError}
            onDone={() => setMode("view")}
          />
        ) : mode === "edit" ? (
          <TransactionEditForm
            key={item.id}
            item={item}
            categories={categories}
            tags={tags}
            formId={formId}
            onPendingChange={setSaving}
            onDone={() => setMode("view")}
            chooseScope={chooseScope}
            today={today}
          />
        ) : (
          <div className="flex flex-col gap-5 pb-2">
            <div className="flex flex-col items-center gap-2 pt-1 text-center">
              <CategoryIcon
                icon={
                  transfer
                    ? "arrow-left-right"
                    : (item.categoryIcon ??
                      (adjustment ? adjustmentIcon(goalId) : "ellipsis"))
                }
                color={
                  transfer ? "transfer" : (item.categoryColor ?? "neutral")
                }
                size="lg"
                dashed={pending}
              />
              <Money
                cents={item.amountCents}
                variant="display"
                tone={transfer ? "transfer" : adjustment ? "neutral" : "auto"}
                sign={adjustment ? "always" : "auto"}
                className={transfer ? "text-fg" : undefined}
              />
              <div className="flex flex-wrap justify-center gap-1.5">
                <Badge tone={status.tone}>{status.label}</Badge>
                <Badge tone={transfer ? "transfer" : "neutral"}>
                  {adjustment ? adjustmentLabel(goalId) : KIND_LABEL[item.kind]}
                </Badge>
                {item.installment ? (
                  <Badge>
                    {item.installment.number}/{item.installment.count}
                  </Badge>
                ) : null}
                {item.recurring ? (
                  <Badge>
                    <Repeat aria-hidden="true" />
                    Recorrente
                  </Badge>
                ) : null}
              </div>
            </div>

            <dl className="overflow-hidden rounded-card bg-surface-2/60 [&>div+div]:border-t [&>div+div]:border-border">
              {ends ? (
                <>
                  <Fact label="De">{ends.from}</Fact>
                  <Fact label="Para">{ends.to}</Fact>
                </>
              ) : (
                <>
                  {/* A goal contribution has no category; its goal's name
                      would need another read, so the line is left out. */}
                  {goalId ? null : (
                    <Fact label="Categoria">
                      {categoryText ??
                        (adjustment
                          ? adjustmentLabel(goalId)
                          : "Sem categoria")}
                    </Fact>
                  )}
                  <Fact label="Conta">{item.accountName}</Fact>
                </>
              )}
              <Fact label="Data">
                {fullDateLabel(item.occurredOn)}
                <span className="text-fg-3">
                  {" "}
                  · {relativeDayLabel(item.occurredOn, today)}
                </span>
              </Fact>
              {nonBusiness ? (
                <Fact label="Dia não útil" stacked>
                  {nonBusinessDetail(nonBusiness, item.occurredOn, today)}
                </Fact>
              ) : null}
              <Fact label="Status">{status.label}</Fact>
              {item.tags.length > 0 ? (
                <Fact label="Etiquetas">
                  <span className="flex flex-wrap justify-end gap-1.5">
                    {item.tags.map((tag, index) => (
                      <Badge key={tag.id}>
                        {tag.archived ? `${tag.name} (arquivada)` : tag.name}
                        {index < item.tags.length - 1 ? (
                          <span className="sr-only">,</span>
                        ) : null}
                      </Badge>
                    ))}
                  </span>
                </Fact>
              ) : null}
              {item.installment ? (
                <Fact label="Parcela">
                  {item.installment.number} de {item.installment.count}
                  <span className="font-normal text-fg-3">
                    {" "}
                    · total{" "}
                    <Money
                      cents={item.installment.totalCents}
                      variant="callout"
                      sign="never"
                      tone="neutral"
                      className="text-fg-3"
                    />
                  </span>
                </Fact>
              ) : null}
              {item.recurring ? (
                <Fact label="Repetição">
                  {item.recurrence
                    ? recurrenceLabel(item.recurrence, item.occurredOn)
                    : "Lançamento recorrente"}
                </Fact>
              ) : null}
              {item.sharedIn ? (
                <Fact label="Dividida em">
                  <Link
                    href={`/compartilhado/${item.sharedIn.groupId}`}
                    className="text-primary underline-offset-2 hover:underline"
                  >
                    {item.sharedIn.groupName}
                  </Link>
                </Fact>
              ) : null}
              {item.notes ? (
                <Fact label="Nota" stacked>
                  <span className="whitespace-pre-wrap">{item.notes}</span>
                </Fact>
              ) : null}
            </dl>
            {goalId ? (
              <div className="flex flex-col items-start gap-1">
                <p className="text-caption text-fg-3">
                  Excluir este lançamento tira o valor do guardado da meta.
                </p>
                <Button asChild variant="ghost" className="-ml-5">
                  <Link href={`/planejar/metas/${goalId}`}>Ver meta</Link>
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Fact({
  label,
  stacked = false,
  children,
}: {
  label: string;
  stacked?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={
        stacked
          ? "flex flex-col gap-1 px-4 py-3"
          : "flex min-h-12 items-baseline justify-between gap-4 px-4 py-3"
      }
    >
      <dt className="shrink-0 text-callout text-fg-2">{label}</dt>
      <dd
        className={
          stacked
            ? "text-body text-fg"
            : "min-w-0 text-right text-body font-semibold text-fg"
        }
      >
        {children}
      </dd>
    </div>
  );
}
