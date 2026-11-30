// How an `adjustment` entry presents itself (doc 02 §5.7): a contribution to
// a goal without a linked account carries the goal's id and reads "Aporte em
// meta"; any other adjustment is a balance correction.

export function adjustmentLabel(goalId: string | null | undefined): string {
  return goalId ? "Aporte em meta" : "Ajuste de saldo";
}

export function adjustmentIcon(goalId: string | null | undefined): string {
  return goalId ? "piggy-bank" : "scale";
}
