"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import {
  PERSONAL_GOAL_AREAS,
  PERSONAL_GOAL_NAME_MAX,
  PERSONAL_GOAL_STEP_MAX,
  PERSONAL_GOAL_STEPS_MAX,
  PERSONAL_GOALS_ACTIVE_MAX,
} from "@/lib/personal-goals/rules";
import { getUserContext } from "@/server/domain/context";
import {
  addStep,
  archivePersonalGoal,
  completePersonalGoal,
  createPersonalGoal,
  deletePersonalGoal,
  deleteStep,
  PERSONAL_GOAL_AREA_INVALID,
  PERSONAL_GOAL_NAME_EMPTY,
  PERSONAL_GOAL_NAME_LONG,
  renameStep,
  reopenPersonalGoal,
  reorderPersonalGoals,
  reorderSteps,
  restorePersonalGoal,
  STEP_EMPTY,
  STEP_LIMIT,
  STEP_LONG,
  setStepDone,
  updatePersonalGoal,
} from "@/server/domain/personal-goals";
import { assistantAction } from "./assistant-action";
import { idSchema, isoDate } from "./schemas";

// Personal goals of the Assistente (flag `assistente_pessoal`). The session
// gives whose; every id is checked against it by the domain.

const name = z
  .string()
  .trim()
  .min(1, { error: PERSONAL_GOAL_NAME_EMPTY })
  .max(PERSONAL_GOAL_NAME_MAX, { error: PERSONAL_GOAL_NAME_LONG });

const stepTitle = z
  .string()
  .trim()
  .min(1, { error: STEP_EMPTY })
  .max(PERSONAL_GOAL_STEP_MAX, { error: STEP_LONG });

const goalFields = {
  name,
  area: z.enum(PERSONAL_GOAL_AREAS, { error: PERSONAL_GOAL_AREA_INVALID }),
  deadline: isoDate.nullable(),
  financialGoalId: idSchema.nullable(),
};

const byId = z.object({ id: idSchema });

export const createPersonalGoalAction = assistantAction
  .inputSchema(
    z.object({
      ...goalFields,
      steps: z
        .array(stepTitle)
        .max(PERSONAL_GOAL_STEPS_MAX, { error: STEP_LIMIT })
        .default([]),
    }),
  )
  .action(async ({ parsedInput, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const goal = await createPersonalGoal(ctx, parsedInput);
    refresh();
    return goal;
  });

export const updatePersonalGoalAction = assistantAction
  .inputSchema(z.object({ id: idSchema, ...goalFields }))
  .action(async ({ parsedInput: { id, ...input }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const goal = await updatePersonalGoal(ctx, id, input);
    refresh();
    return goal;
  });

export const completePersonalGoalAction = assistantAction
  .inputSchema(byId)
  .action(async ({ parsedInput: { id }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const result = await completePersonalGoal(ctx, id);
    refresh();
    return result;
  });

export const reopenPersonalGoalAction = assistantAction
  .inputSchema(byId)
  .action(async ({ parsedInput: { id }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const result = await reopenPersonalGoal(ctx, id);
    refresh();
    return result;
  });

export const archivePersonalGoalAction = assistantAction
  .inputSchema(byId)
  .action(async ({ parsedInput: { id }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const result = await archivePersonalGoal(ctx, id);
    refresh();
    return result;
  });

export const restorePersonalGoalAction = assistantAction
  .inputSchema(byId)
  .action(async ({ parsedInput: { id }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const result = await restorePersonalGoal(ctx, id);
    refresh();
    return result;
  });

/**
 * `leaving`: the goal's own detail deletes it and then navigates to the list
 * itself, so no refresh here (it would render the deleted goal's 404).
 */
export const deletePersonalGoalAction = assistantAction
  .inputSchema(z.object({ id: idSchema, leaving: z.boolean().optional() }))
  .action(async ({ parsedInput: { id, leaving }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const result = await deletePersonalGoal(ctx, id);
    if (!leaving) refresh();
    return result;
  });

export const reorderPersonalGoalsAction = assistantAction
  .inputSchema(
    z.object({ ids: z.array(idSchema).max(PERSONAL_GOALS_ACTIVE_MAX) }),
  )
  .action(async ({ parsedInput: { ids }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    await reorderPersonalGoals(ctx, ids);
    refresh();
  });

export const addStepAction = assistantAction
  .inputSchema(
    z.object({
      goalId: idSchema,
      title: stepTitle,
      position: z
        .number()
        .int()
        .min(0)
        .max(PERSONAL_GOAL_STEPS_MAX - 1)
        .optional(),
    }),
  )
  .action(async ({ parsedInput, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const result = await addStep(ctx, parsedInput);
    refresh();
    return result;
  });

export const renameStepAction = assistantAction
  .inputSchema(z.object({ id: idSchema, title: stepTitle }))
  .action(async ({ parsedInput, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const result = await renameStep(ctx, parsedInput);
    refresh();
    return result;
  });

export const deleteStepAction = assistantAction
  .inputSchema(byId)
  .action(async ({ parsedInput, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const result = await deleteStep(ctx, parsedInput);
    refresh();
    return result;
  });

/** Marks or unmarks a step: the desired state, so a retry changes nothing. */
export const setStepDoneAction = assistantAction
  .inputSchema(z.object({ id: idSchema, done: z.boolean() }))
  .action(async ({ parsedInput, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const result = await setStepDone(ctx, parsedInput);
    refresh();
    return result;
  });

export const reorderStepsAction = assistantAction
  .inputSchema(
    z.object({
      goalId: idSchema,
      ids: z.array(idSchema).max(PERSONAL_GOAL_STEPS_MAX),
    }),
  )
  .action(async ({ parsedInput, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    await reorderSteps(ctx, parsedInput);
    refresh();
  });
