"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import {
  JOURNAL_ANSWER_LONG,
  JOURNAL_BODY_LONG,
  JOURNAL_SEARCH_LONG,
} from "@/lib/journal/messages";
import {
  JOURNAL_ANSWER_MAX,
  JOURNAL_BODY_MAX,
  JOURNAL_SEARCH_MAX,
} from "@/lib/journal/rules";
import { getUserContext } from "@/server/domain/context";
import {
  deleteJournalEntry,
  listJournalEntries,
  saveJournalEntry,
  searchJournal,
} from "@/server/domain/journal";
import { assistantAction } from "./assistant-action";
import { isoDate } from "./schemas";

// Diário of the Assistente (flag `assistente_pessoal`). The day is the key of
// the person's own page: the session gives whose. Never log the text.

const body = z
  .string()
  .max(JOURNAL_BODY_MAX, { error: JOURNAL_BODY_LONG })
  .nullable();
const answer = z
  .string()
  .max(JOURNAL_ANSWER_MAX, { error: JOURNAL_ANSWER_LONG })
  .nullable();

/**
 * The autosave (also the toast's "Desfazer", with revision 0). The refresh
 * keeps the router cache from bringing a stale editor back on "voltar"; the
 * editor ignores new props once mounted.
 */
export const saveJournalEntryAction = assistantAction
  .inputSchema(
    z.object({
      day: isoDate,
      revision: z.number().int().min(0),
      body,
      wentWell: answer,
      worried: answer,
      grateful: answer,
    }),
  )
  .action(async ({ parsedInput, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const result = await saveJournalEntry(ctx, parsedInput);
    refresh();
    return {
      revision: result.revision,
      deleted: result.deleted,
      updatedAt: result.updatedAt?.toISOString() ?? null,
    };
  });

/** Deletes the page of a day; returns it so "Desfazer" can put it back. */
export const deleteJournalEntryAction = assistantAction
  .inputSchema(z.object({ day: isoDate }))
  .action(async ({ parsedInput: { day }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const entry = await deleteJournalEntry(ctx, day);
    refresh();
    return entry
      ? {
          day: entry.day,
          body: entry.body,
          wentWell: entry.wentWell,
          worried: entry.worried,
          grateful: entry.grateful,
        }
      : null;
  });

/**
 * The search, by action and not by `?q=`: the term stays out of the URL (the
 * browser's history on a shared device, request logs). Read only, so no
 * refresh(): nothing on screen besides the results changes.
 */
export const searchJournalAction = assistantAction
  .inputSchema(
    z.object({
      q: z.string().max(JOURNAL_SEARCH_MAX, { error: JOURNAL_SEARCH_LONG }),
    }),
  )
  .action(async ({ parsedInput: { q }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    return searchJournal(ctx, q);
  });

/** "Mostrar páginas anteriores". Read only, so no refresh(). */
export const moreJournalEntriesAction = assistantAction
  .inputSchema(z.object({ before: isoDate }))
  .action(async ({ parsedInput: { before }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    return listJournalEntries(ctx, { before });
  });
