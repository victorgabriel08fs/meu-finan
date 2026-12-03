/**
 * The order of the habits ("Mudar a ordem"): a habit moves one place up or
 * down. Pure, shared by the order sheet and its tests.
 */
export type MoveDirection = "up" | "down";

/** Whether `id` can move one place `dir` (false at either end, or unknown). */
export function canMoveHabit(
  ids: readonly string[],
  id: string,
  dir: MoveDirection,
): boolean {
  const index = ids.indexOf(id);
  if (index === -1) return false;
  return dir === "up" ? index > 0 : index < ids.length - 1;
}

/** `ids` with `id` swapped with its neighbour; unchanged when it cannot move. */
export function moveHabit<T extends string>(
  ids: readonly T[],
  id: T,
  dir: MoveDirection,
): T[] {
  const next = [...ids];
  if (!canMoveHabit(ids, id, dir)) return next;
  const index = ids.indexOf(id);
  const other = dir === "up" ? index - 1 : index + 1;
  [next[index], next[other]] = [next[other], next[index]];
  return next;
}
