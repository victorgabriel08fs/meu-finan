/**
 * Messages of the Diário the server sends and the screens compare against
 * (pt-BR, doc 02 §10). Pure, so client code may import them.
 */
import {
  JOURNAL_ANSWER_MAX,
  JOURNAL_BODY_MAX,
  JOURNAL_SEARCH_MAX,
} from "./rules";

const integer = new Intl.NumberFormat("pt-BR");

export const JOURNAL_DAY_FUTURE = "Escolha um dia até hoje.";
export const JOURNAL_DAY_TOO_OLD =
  "Dá para começar uma página só no último ano.";
export const JOURNAL_BODY_LONG = `Use até ${integer.format(JOURNAL_BODY_MAX)} caracteres.`;
export const JOURNAL_ANSWER_LONG = `Use até ${integer.format(JOURNAL_ANSWER_MAX)} caracteres em cada pergunta.`;
export const JOURNAL_CONFLICT =
  "Este dia foi alterado em outro lugar. Copie o que escreveu, se precisar, e recarregue a página.";
export const JOURNAL_SEARCH_LONG = `Use até ${integer.format(JOURNAL_SEARCH_MAX)} caracteres na busca.`;
