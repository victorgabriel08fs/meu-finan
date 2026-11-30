// Server render of the "Aportar" sheet (doc 02 §6.10), with the Server
// Actions stubbed and the sheet's portal replaced by its plain content: which
// sources it offers for a goal with and without a linked account.
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  ContributeSheet,
  type ContributionGoal,
  type ContributionSource,
} from "./contribute-sheet";

vi.mock("server-only", () => ({}));
vi.mock("@/server/actions/planning", () => ({
  contributeToGoalAction: vi.fn(),
  undoGoalContributionAction: vi.fn(),
}));
vi.mock("@/server/actions/transactions", () => ({
  discardCreatedAction: vi.fn(),
}));
// The real sheet renders in a portal, which a server render leaves out.
vi.mock("@/components/ui/sheet", () => ({
  SheetContent: ({
    title,
    description,
    children,
    footer,
  }: {
    title: string;
    description?: string;
    children: ReactNode;
    footer?: ReactNode;
  }) => (
    <section>
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
      {footer}
    </section>
  ),
}));

const sources: ContributionSource[] = [
  {
    id: "checking",
    name: "Conta principal",
    icon: "landmark",
    color: "cat-1",
    balanceCents: 250_000,
  },
];

const goal = (patch: Partial<ContributionGoal> = {}): ContributionGoal => ({
  id: "g1",
  name: "Viagem ao Japão",
  linked: false,
  accountName: null,
  targetCents: 2_500_000,
  currentCents: 950_000,
  monthlyPlanCents: 80_000,
  ...patch,
});

const render = (g: ContributionGoal, list: ContributionSource[]) =>
  renderToStaticMarkup(
    <ContributeSheet
      goal={g}
      sources={list}
      today="2026-10-14"
      onDone={vi.fn()}
    />,
  );

/** The radio of one option, by its value. */
const radio = (html: string, value: string) =>
  new RegExp(`<input[^>]*type="radio"[^>]*value="${value}"[^>]*>`).exec(
    html,
  )?.[0] ?? "";

describe("ContributeSheet", () => {
  it("offers 'Não sai de conta', checked, then the accounts on a goal without one", () => {
    const html = render(goal(), sources);
    expect(html).toContain("De qual conta sai");
    expect(html).toContain("Não sai de conta");
    expect(html).toContain("Só soma ao valor guardado");
    expect(html).toContain("Conta principal");
    expect(radio(html, "")).toContain("checked");
    expect(radio(html, "checking")).not.toContain("checked");
    // No date until an account is picked, and never "Agendar aporte".
    expect(html).not.toContain('type="date"');
    expect(html).not.toContain("Agendar aporte");
    expect(html).toContain("Aportar");
  });

  it("shows only the note on a goal without an account when there are no accounts", () => {
    const html = render(goal(), []);
    expect(html).toContain(
      "Sem conta vinculada, o aporte soma ao valor já guardado.",
    );
    expect(html).not.toContain("De qual conta sai");
    expect(html).not.toContain("Criar conta");
  });

  it("keeps a linked goal as it was: the first account checked, no 'Não sai de conta'", () => {
    const html = render(
      goal({ linked: true, accountName: "Caixinha Japão" }),
      sources,
    );
    expect(html).not.toContain("Não sai de conta");
    expect(radio(html, "checking")).toContain("checked");
    expect(html).toContain('type="date"');
    expect(html).toContain("entra em Caixinha Japão");
  });
});
