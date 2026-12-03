/**
 * Suggestions of the empty list and the sheet: a name, an area and the
 * suggested steps, all editable before creating.
 */
import type { PersonalGoalArea } from "./rules";

export type PersonalGoalTemplate = {
  name: string;
  area: PersonalGoalArea;
  steps: readonly string[];
};

export const PERSONAL_GOAL_TEMPLATES: readonly PersonalGoalTemplate[] = [
  {
    name: "Fazer um curso",
    area: "studies",
    steps: [
      "Escolher o curso",
      "Fazer a inscrição",
      "Concluir as aulas",
      "Pegar o certificado",
    ],
  },
  {
    name: "Tirar uma certificação",
    area: "professional",
    steps: [
      "Escolher a certificação",
      "Montar um plano de estudo",
      "Fazer um simulado",
      "Marcar a prova",
      "Fazer a prova",
    ],
  },
  {
    name: "Ler um livro",
    area: "personal",
    steps: ["Escolher o livro", "Ler a primeira metade", "Terminar o livro"],
  },
  {
    name: "Conseguir uma promoção",
    area: "professional",
    steps: [
      "Conversar com a liderança sobre o próximo nível",
      "Combinar o que falta",
      "Entregar o projeto de destaque",
      "Pedir a avaliação",
    ],
  },
  {
    name: "Tocar um projeto",
    area: "personal",
    steps: [
      "Definir o que é pronto",
      "Fazer a primeira versão",
      "Mostrar para alguém",
      "Terminar",
    ],
  },
];
