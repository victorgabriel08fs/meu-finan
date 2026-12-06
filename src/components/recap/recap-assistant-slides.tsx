"use client";

import { Moon, Repeat, Zap } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { HabitIcon } from "@/components/assistant/habit-icon";
import { MOOD_ICONS } from "@/components/assistant/mood-levels-ui";
import { PersonalGoalIcon } from "@/components/assistant/personal-goal-icon";
import { Money } from "@/components/money/money";
import { Button } from "@/components/ui/button";
import { formatMoodAverage, MOOD_LABELS } from "@/lib/mood/levels";
import { formatCountAverage, type PatternPart } from "@/lib/mood/patterns-copy";
import { formatSleepAverage } from "@/lib/sleep/rules";
import type { RecapSlide } from "./model";
import {
  EASE_ENTER,
  RECAP_POP_MS,
  RECAP_RING_MS,
  revealEnd,
  stagger,
} from "./motion";
import { RecapBar, RecapRing } from "./recap-charts";
import {
  Body,
  Column,
  RecapCount,
  RecapEyebrow,
  Reveal,
  SlideTitle,
} from "./recap-primitives";

type SlideOf<Id extends RecapSlide["id"]> = Extract<RecapSlide, { id: Id }>;

/**
 * The Assistente's parts of the Retrospectiva (doc 02 §6.12): humor, sono e
 * energia, gastos pequenos, hábitos e metas. Same rules as the others: a
 * focusable title, a hero figure, elements that come in 100 ms apart, nothing
 * past 1 s, and nothing carried by colour alone (no colour judges a mood).
 * Money goes through <Money>, so privacy mode hides it.
 */

/** The sentence of a pattern with its values in semibold, then the note. */
function RecapPattern({
  parts,
  note,
  delay,
}: {
  parts: PatternPart[];
  note: string | null;
  delay: number;
}) {
  const sentence: ReactNode[] = parts.map((part, at) => {
    // biome-ignore lint/suspicious/noArrayIndexKey: parts never reorder
    const key = at;
    if (typeof part === "string") return part;
    if ("money" in part) {
      return (
        <strong key={key} className="font-semibold text-fg">
          <Money
            cents={part.money}
            variant="callout"
            tone="neutral"
            sign="never"
          />
        </strong>
      );
    }
    if ("strong" in part) {
      return (
        <strong key={key} className="font-semibold text-fg">
          {part.strong}
        </strong>
      );
    }
    return (
      <strong key={key} className="font-semibold text-fg tabular-nums">
        {"mood" in part
          ? formatMoodAverage(part.mood)
          : formatCountAverage(part.count)}
      </strong>
    );
  });
  return (
    <Reveal delay={delay} className="flex flex-col gap-1">
      <p className="text-callout text-pretty text-fg-2">{sentence}</p>
      {note ? <p className="text-caption text-fg-3">{note}</p> : null}
    </Reveal>
  );
}

function PartHeader({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <Reveal className="flex flex-col gap-2">
      <RecapEyebrow>{eyebrow}</RecapEyebrow>
      <SlideTitle>{title}</SlideTitle>
      {children}
    </Reveal>
  );
}

function PartLink({
  href,
  delay,
  children,
}: {
  href: string;
  delay: number;
  children: ReactNode;
}) {
  return (
    <Reveal delay={delay}>
      <Button
        asChild
        variant="ghost"
        size="sm"
        className="min-h-11 min-w-11 self-start"
      >
        <Link href={href}>{children}</Link>
      </Button>
    </Reveal>
  );
}

/** One pulse (scale up and settle) for the highlight of a part. */
function Pulse({ delay, children }: { delay: number; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <m.span
      className="flex"
      initial={reduce ? false : { scale: 0.6 }}
      animate={reduce ? undefined : { scale: [0.6, 1.08, 1] }}
      transition={{
        duration: RECAP_POP_MS / 1000,
        ease: EASE_ENTER,
        delay,
      }}
    >
      {children}
    </m.span>
  );
}

export function MoodSlide({ slide }: { slide: SlideOf<"mood"> }) {
  const Icon = MOOD_ICONS[slide.level];
  return (
    <Column>
      <PartHeader eyebrow={slide.eyebrow} title={slide.title}>
        <Body>{slide.recordedLabel}</Body>
      </PartHeader>
      <Reveal index={1} className="flex items-center gap-4">
        <Pulse delay={stagger(1)}>
          <Icon
            aria-hidden="true"
            className="size-14 text-primary"
            strokeWidth={1.5}
          />
        </Pulse>
        <div className="flex flex-col">
          <RecapCount
            value={slide.average}
            decimals={1}
            spoken={slide.averageLabel}
            delay={stagger(1)}
            className="text-display leading-none text-fg"
          />
          <span className="text-callout text-fg-2">humor médio</span>
        </div>
      </Reveal>
      <ul className="flex flex-col gap-3">
        {slide.bars.map((bar, index) => (
          <Reveal
            as="li"
            key={bar.level}
            index={index + 2}
            className="flex flex-col gap-1"
          >
            <p className="text-callout text-fg-2">
              <span className="font-semibold text-fg">{bar.label}</span>:{" "}
              {bar.daysLabel}
            </p>
            <RecapBar
              share={bar.share}
              color="var(--primary)"
              height={8}
              delay={revealEnd(index + 2) - 0.2}
            />
          </Reveal>
        ))}
      </ul>
      {slide.previous ? (
        <Reveal index={5}>
          <p className="text-callout text-fg-2">{slide.previous}</p>
        </Reveal>
      ) : null}
      {slide.pattern ? (
        <RecapPattern
          parts={slide.pattern}
          note={slide.note}
          delay={stagger(5)}
        />
      ) : null}
      <PartLink href={slide.href} delay={stagger(5)}>
        Ver o humor
      </PartLink>
    </Column>
  );
}

function RingStat({
  label,
  value,
  text,
  delay,
}: {
  label: string;
  value: number;
  text: string;
  delay: number;
}) {
  return (
    <div className="flex flex-1 flex-col items-center gap-2 text-center">
      <span aria-hidden="true" className="flex">
        <RecapRing value={value} size={88} stroke={8} delay={delay} />
      </span>
      <p className="text-caption text-fg-3">{label}</p>
      <p className="text-callout font-semibold text-fg">{text}</p>
    </div>
  );
}

export function SleepSlide({ slide }: { slide: SlideOf<"sleep"> }) {
  const ringDelay = revealEnd(1) - 0.2;
  return (
    <Column>
      <PartHeader eyebrow={slide.eyebrow} title={slide.title}>
        <Body>{slide.nightsLabel}</Body>
      </PartHeader>
      <Reveal index={1} className="flex flex-col gap-1">
        <RecapCount
          value={slide.minutes}
          format={formatSleepAverage}
          spoken={slide.spoken}
          delay={stagger(1)}
          className="text-display leading-none text-fg"
        />
        <span className="text-callout text-fg-2">por noite, em média</span>
      </Reveal>
      <Reveal index={2} className="flex gap-4">
        <RingStat
          label="Qualidade"
          value={slide.quality.value}
          text={slide.quality.label}
          delay={ringDelay}
        />
        <RingStat
          label="Energia"
          value={slide.energy.value}
          text={slide.energy.label}
          delay={ringDelay + 0.1}
        />
      </Reveal>
      {slide.previous ? (
        <Reveal index={3}>
          <p className="text-callout text-fg-2">{slide.previous}</p>
        </Reveal>
      ) : null}
      {slide.pattern ? (
        <RecapPattern
          parts={slide.pattern}
          note={slide.note}
          delay={stagger(4)}
        />
      ) : null}
      <PartLink href={slide.href} delay={stagger(4)}>
        Ver o sono
      </PartLink>
    </Column>
  );
}

const LINE_ICONS = { moon: Moon, repeat: Repeat, mark: Zap } as const;

export function SmallSlide({ slide }: { slide: SlideOf<"small"> }) {
  return (
    <Column>
      <PartHeader eyebrow={slide.eyebrow} title={slide.title} />
      <Reveal index={1} className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <RecapCount
            value={slide.count}
            spoken={String(slide.count)}
            delay={stagger(1)}
            className="text-display leading-none text-fg"
          />
          <span className="text-title-3 text-fg-2">{slide.countLabel}</span>
        </div>
        <p className="text-callout text-fg-2">
          Somaram{" "}
          <Money
            cents={slide.totalCents}
            variant="callout"
            sign="never"
            tone="neutral"
          />
          .
        </p>
      </Reveal>
      <Reveal index={2}>
        <p className="text-caption text-fg-3">
          {slide.limit.map((part, at) =>
            typeof part === "string" ? (
              part
            ) : "money" in part ? (
              <Money
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed parts
                key={at}
                cents={part.money}
                variant="caption"
                sign="never"
                tone="neutral"
              />
            ) : null,
          )}
        </p>
      </Reveal>
      {slide.lines.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {slide.lines.map((line, index) => {
            const Icon = LINE_ICONS[line.icon];
            return (
              <Reveal
                as="li"
                key={line.icon}
                index={index + 3}
                className="flex items-center gap-3"
              >
                <Pulse delay={stagger(index + 3)}>
                  <span
                    aria-hidden="true"
                    className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-fg-2"
                  >
                    <Icon className="size-5" strokeWidth={1.75} />
                  </span>
                </Pulse>
                <span className="min-w-0 flex-1 text-callout text-fg">
                  {line.text}
                </span>
              </Reveal>
            );
          })}
        </ul>
      ) : null}
      {slide.previous ? (
        <Reveal index={5}>
          <p className="text-callout text-fg-2">{slide.previous}</p>
        </Reveal>
      ) : null}
      {slide.pattern ? (
        <RecapPattern
          parts={slide.pattern}
          note={slide.note}
          delay={stagger(5)}
        />
      ) : null}
      <PartLink href={slide.href} delay={stagger(5)}>
        Ver quando você gasta
      </PartLink>
    </Column>
  );
}

export function RoutineSlide({ slide }: { slide: SlideOf<"routine"> }) {
  const { habits, goals } = slide;
  const ringDelay = revealEnd(1) - 0.2;
  return (
    <Column>
      <PartHeader eyebrow={slide.eyebrow} title={slide.title} />
      {habits ? (
        <>
          <Reveal index={1} className="flex items-center gap-4">
            <RecapRing
              value={habits.ratio}
              size={96}
              stroke={8}
              delay={ringDelay}
            >
              <span className="sr-only">
                {habits.done} de {habits.target}
              </span>
              <RecapCount
                value={habits.done}
                spoken=""
                delay={ringDelay}
                className="text-title-2 text-fg"
              />
              <span aria-hidden="true" className="text-caption text-fg-2">
                de {habits.target}
              </span>
            </RecapRing>
            <p className="min-w-0 flex-1 text-callout text-fg-2">
              {habits.sentence}
            </p>
          </Reveal>
          <ul className="flex flex-col gap-3">
            {habits.items.map((item, index) => (
              <Reveal
                as="li"
                key={item.name}
                index={index + 2}
                className="flex items-center gap-3"
              >
                <HabitIcon icon={item.icon} color={item.color} size="sm" />
                <span className="min-w-0 flex-1 break-words text-callout font-semibold text-fg">
                  {item.name}
                </span>
                <span className="shrink-0 text-callout text-fg-2 tabular-nums">
                  {item.label}
                </span>
              </Reveal>
            ))}
          </ul>
        </>
      ) : null}
      {goals ? (
        <div className="flex flex-col gap-3">
          {goals.completed.length > 0 ? (
            <ul className="flex flex-col gap-3">
              {goals.completed.map((goal, index) => (
                <Reveal
                  as="li"
                  key={`${goal.name}-${goal.dateLabel}`}
                  index={index + 4}
                  className="flex items-center gap-3"
                >
                  {index === 0 ? (
                    <Pulse delay={stagger(index + 4)}>
                      <PersonalGoalIcon area={goal.area} size="sm" />
                    </Pulse>
                  ) : (
                    <PersonalGoalIcon area={goal.area} size="sm" />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="break-words text-callout font-semibold text-fg">
                      {goal.name}
                    </span>
                    <span className="text-caption text-fg-3">
                      {goal.dateLabel}
                    </span>
                  </div>
                </Reveal>
              ))}
            </ul>
          ) : null}
          {goals.more ? (
            <Reveal index={5}>
              <p className="text-callout text-fg-2">{goals.more}</p>
            </Reveal>
          ) : null}
          {goals.steps ? (
            <Reveal index={5}>
              <p className="text-callout text-fg-2">{goals.steps}</p>
            </Reveal>
          ) : null}
        </div>
      ) : null}
      <PartLink href={slide.href} delay={stagger(5)}>
        {habits ? "Ver os hábitos" : "Ver as metas"}
      </PartLink>
    </Column>
  );
}
