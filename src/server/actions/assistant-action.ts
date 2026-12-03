// The action client of the Assistente (flag `assistente_pessoal`, doc 02
// §6.21). Its own file: a "use server" file may only export async functions.
import "server-only";
import { flaggedAction } from "@/server/safe-action";

export const ASSISTANT_OFF = "O Assistente não está disponível.";
export const assistantAction = flaggedAction(
  "assistente_pessoal",
  ASSISTANT_OFF,
);
