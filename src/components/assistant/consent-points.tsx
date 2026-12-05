"use client";

import {
  Ban,
  BookOpen,
  CalendarCheck,
  Download,
  Eye,
  ListChecks,
  Lock,
  type LucideIcon,
  Moon,
  Server,
  Smile,
  Target,
  Undo2,
  Zap,
} from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import {
  CONSENT_ITEM_RISE_PX,
  CONSENT_ITEM_STAGGER_MAX,
  CONSENT_ITEM_STAGGER_MS,
  EASE_ENTER,
  INSIGHT_ENTER_MS,
  REDUCED_FADE_MS,
  staggerDelay,
} from "./motion";

type Point = { icon: LucideIcon; text: string };

const GROUPS: { title: string; points: Point[] }[] = [
  {
    title: "O que fica guardado",
    points: [
      { icon: Smile, text: "O humor de cada dia e as anotações dele" },
      {
        icon: Moon,
        text: "As horas e a qualidade do sono e a energia de cada dia",
      },
      {
        icon: Zap,
        text: "Os gastos que você marcar como impulso, se quiser marcar",
      },
      {
        icon: ListChecks,
        text: "Seus hábitos e os dias em que você os cumpriu",
      },
      { icon: Target, text: "Suas metas pessoais e as etapas delas" },
      { icon: BookOpen, text: "As páginas do diário" },
      { icon: CalendarCheck, text: "O foco de cada semana" },
    ],
  },
  {
    title: "Como usamos",
    points: [
      {
        icon: Eye,
        text: "Só para mostrar o Assistente a você, inclusive cruzando com os seus próprios gastos.",
      },
      {
        icon: Lock,
        text: "Ninguém mais vê: nem quem administra o app, nem os grupos do Compartilhado.",
      },
      {
        icon: Ban,
        text: "Sem publicidade, sem venda e sem inteligência artificial sobre esses dados.",
      },
      {
        icon: Server,
        text: "Ficam guardados com o resto da sua conta até você revogar esta autorização ou excluir a conta.",
      },
    ],
  },
  {
    title: "Você decide",
    points: [
      {
        icon: Undo2,
        text: "Revogue quando quiser em Ajustes › Assistente: tudo isso é apagado na hora.",
      },
      {
        icon: Download,
        text: "Baixe uma cópia em Ajustes › Dados › Exportar todos os dados.",
      },
    ],
  },
];

/**
 * What /assistente/autorizar tells before asking (LGPD art. 9º): what is
 * kept, how it is used and what the person decides, as three lists whose
 * items rise one after the other. The first render is the same with reduced
 * motion (only the transitions change).
 */
export function ConsentPoints() {
  const reduce = useReducedMotion() === true;
  let index = 0;
  return (
    <div className="flex flex-col gap-5">
      {GROUPS.map((group) => (
        <section key={group.title} className="flex flex-col gap-2">
          <h3 className="text-headline text-fg">{group.title}</h3>
          <ul className="flex flex-col gap-3 rounded-card bg-surface p-4">
            {group.points.map(({ icon: Icon, text }) => {
              const delay = staggerDelay(
                index++,
                CONSENT_ITEM_STAGGER_MS,
                CONSENT_ITEM_STAGGER_MAX,
              );
              return (
                <m.li
                  key={text}
                  className="flex items-start gap-3 text-body text-fg"
                  initial={{ opacity: 0, y: CONSENT_ITEM_RISE_PX }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    reduce
                      ? { duration: REDUCED_FADE_MS / 1000 }
                      : {
                          duration: INSIGHT_ENTER_MS / 1000,
                          ease: EASE_ENTER,
                          delay,
                        }
                  }
                >
                  <Icon
                    aria-hidden="true"
                    className="mt-0.5 size-5 shrink-0 text-primary"
                  />
                  <span>{text}</span>
                </m.li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
