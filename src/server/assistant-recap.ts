// The Assistente's parts of the monthly recap, behind the same gate as its
// pages (flag `assistente_pessoal` and a current consent) but without a 404
// or a redirect: whoever has no access just gets the recap as it was.
import "server-only";
import type { PeriodRange, UserContext } from "@/server/domain/context";
import {
  type MonthAssistantRecap,
  monthAssistantRecap,
} from "@/server/domain/month-recap-assistant";
import { getAssistantAccess } from "./assistant-gate";

/** The parts only with the flag and a current consent; null for anyone else. */
export async function assistantRecapFor(
  ctx: UserContext,
  range: PeriodRange,
): Promise<MonthAssistantRecap | null> {
  const access = await getAssistantAccess(ctx.userId);
  return access.ready ? monthAssistantRecap(ctx, range) : null;
}
