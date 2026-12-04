// Dates of the demo that the e2e specs need to find again (e2e/demo.ts), kept
// pure so both sides use one formula and a unit test can pin it.
import { addDays, dayOfWeek, iso, type LocalDate } from "../src/lib/finance";

/** The Condomínio of the demo: the next Saturday, 1 to 7 days ahead. */
export function condominioDate(today: LocalDate): LocalDate {
  return addDays(today, (6 - dayOfWeek(today) + 7) % 7 || 7);
}

/** `YYYY-MM` of the Extrato that lists the Condomínio (month day 1). */
export function condominioMonth(today: LocalDate): string {
  return iso(condominioDate(today)).slice(0, 7);
}

/**
 * Days of Ana's Diário that the e2e reads again: yesterday, the meeting, the
 * walk and the bad night (the same offsets as the mood notes of the demo).
 */
export function journalDemoDays(today: LocalDate): {
  yesterday: string;
  meeting: string;
  walk: string;
  badNight: string;
} {
  return {
    yesterday: iso(addDays(today, -1)),
    meeting: iso(addDays(today, -3)),
    walk: iso(addDays(today, -10)),
    badNight: iso(addDays(today, -19)),
  };
}
