/**
 * Messages of the habits the server sends and the screens compare against
 * (pt-BR, doc 02 §10). Pure, so client code may import them.
 */
import { HABIT_NAME_MAX, HABITS_ACTIVE_MAX } from "./rules";

export const HABIT_NOT_FOUND = "Hábito não encontrado.";
export const HABIT_LIMIT = `Você chegou a ${HABITS_ACTIVE_MAX} hábitos ativos. Arquive algum para criar outro.`;
export const HABIT_NAME_TAKEN = "Você já tem um hábito com esse nome.";
export const HABIT_NAME_EMPTY = "Dê um nome ao hábito.";
export const HABIT_NAME_LONG = `Use até ${HABIT_NAME_MAX} caracteres.`;
export const HABIT_WEEKDAYS_EMPTY = "Escolha pelo menos um dia.";
export const HABIT_TIMES_INVALID = "Escolha de 1 a 6 vezes por semana.";
export const HABIT_DAY_OUT = "Dá para marcar só os últimos 7 dias.";
export const HABIT_DAY_OFF = "Esse hábito não é para esse dia.";
export const HABIT_DAY_BEFORE_START = "Esse hábito começou depois desse dia.";
export const HABIT_ARCHIVED = "Reative o hábito para marcar.";
export const HABIT_ORDER_CHANGED =
  "Os hábitos mudaram enquanto você ordenava. Atualize a página e tente de novo.";
export const HABIT_ICON_INVALID = "Escolha um ícone.";
export const HABIT_COLOR_INVALID = "Escolha uma cor.";
export const HABIT_REMINDER_HOUR_INVALID = "Escolha um dos horários da lista.";
