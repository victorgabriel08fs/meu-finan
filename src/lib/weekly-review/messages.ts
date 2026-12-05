/**
 * Messages of the weekly review the server sends and the screens compare
 * against (pt-BR, doc 02 §10). Pure, so client code may import them.
 */
import { WEEKLY_FOCUS_MAX } from "./week";

export const WEEKLY_FOCUS_LONG = `Use até ${WEEKLY_FOCUS_MAX} caracteres.`;
export const WEEKLY_FOCUS_WEEK_INVALID = "Escolha uma semana válida.";
export const WEEKLY_FOCUS_CLOSED =
  "Dá para escolher o foco só desta semana ou da próxima.";
