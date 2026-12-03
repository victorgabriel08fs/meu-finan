/**
 * Messages of the personal goals the server sends and the screens compare
 * against (pt-BR, doc 02 §10). Pure, so client code may import them.
 */
import {
  PERSONAL_GOAL_DEADLINE_MAX_YEARS,
  PERSONAL_GOAL_NAME_MAX,
  PERSONAL_GOAL_STEP_MAX,
  PERSONAL_GOAL_STEPS_MAX,
  PERSONAL_GOALS_ACTIVE_MAX,
} from "./rules";

export const PERSONAL_GOAL_NOT_FOUND = "Meta não encontrada.";
export const PERSONAL_GOAL_LIMIT = `Você chegou a ${PERSONAL_GOALS_ACTIVE_MAX} metas ativas. Conclua ou arquive alguma para criar outra.`;
export const PERSONAL_GOAL_NAME_EMPTY = "Dê um nome à meta.";
export const PERSONAL_GOAL_NAME_LONG = `Use até ${PERSONAL_GOAL_NAME_MAX} caracteres.`;
export const PERSONAL_GOAL_AREA_INVALID = "Escolha uma área.";
export const PERSONAL_GOAL_DEADLINE_PAST = "Escolha uma data a partir de hoje.";
export const PERSONAL_GOAL_DEADLINE_FAR = `Escolha uma data nos próximos ${PERSONAL_GOAL_DEADLINE_MAX_YEARS} anos.`;
export const PERSONAL_GOAL_FINANCIAL_NOT_FOUND =
  "Meta financeira não encontrada.";
export const PERSONAL_GOAL_NOT_ACTIVE = "Reabra a meta para mudar as etapas.";
export const PERSONAL_GOAL_ORDER_CHANGED =
  "As metas mudaram enquanto você ordenava. Atualize a página e tente de novo.";
export const STEP_NOT_FOUND = "Etapa não encontrada.";
export const STEP_EMPTY = "Escreva a etapa.";
export const STEP_LONG = `Use até ${PERSONAL_GOAL_STEP_MAX} caracteres.`;
export const STEP_LIMIT = `Uma meta pode ter até ${PERSONAL_GOAL_STEPS_MAX} etapas.`;
export const STEP_ORDER_CHANGED =
  "As etapas mudaram enquanto você ordenava. Atualize a página e tente de novo.";
