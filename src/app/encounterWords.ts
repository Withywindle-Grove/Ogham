// The encounter card's words (moved out of EncounterWaiting.tsx, which re-exports them): the row's words, the picked
// line, what "Reveal to players" starts from, and a watch choice as read and as its chip reads.
import { shownWords } from '../core/storedWords.ts';
import { rowOfHit, type EncounterCard } from '../modules/expedition/encounterPlay.ts';
import type { ReadTable } from '../modules/expedition/tables.ts';

/**
 * The row's own words, as the card's body reads them (finding 14: at body size, under the heading): the words the
 * tapped row recorded after its tables' names ("Shallow things: Bog lurkers, 1d4" reads "Bog lurkers, 1d4"); the whole
 * line where its table can't be found.
 */
export function rowWordsOf(rowText: string, table: ReadTable | null): string {
  if (!table) return rowText;
  const lead = `${table.name}: `;
  const at = rowText.indexOf(lead);
  return at >= 0 ? rowText.slice(at + lead.length) : rowText;
}

/** What the card's picked line says (sf-4, EN1 B): the table and the row's range, "Encounters in the harbour, 15–16." */
export const pickedWords = (table: ReadTable, roll: string): string => `${table.name}, ${roll}.`;

/**
 * What "Reveal to players"'s box starts from (sf-4; EN6 A): the row's words as the card shows them; with no row picked,
 * the check's own words for a hit where the card shows them; else nothing, for the GM to write.
 */
export function startWords(card: EncounterCard, tables: ReadonlyMap<string, ReadTable>, note: string | null): string {
  const found = rowOfHit(card.hit, tables);
  return card.hit.rowText ? rowWordsOf(card.hit.rowText, found?.table ?? null) : (note ?? '');
}

/**
 * A watch choice as saved on the encounter ("2nd watch · Reed, Moss", the old format kept: the sweep's review, #561)
 * as a person reads it: "2nd watch: Reed, Moss".
 */
export const shownWatch = (watch: string): string => shownWords(watch.replace(/^(\S+ watch) · /, '$1: '));

/** A watch choice as its chip reads: "2nd: Reed, Moss" (from "2nd watch · Reed, Moss"; "2nd watch: …" reads the same). */
export const watchChipWords = (watch: string): string => {
  const parts = /^(\S+) watch(?:(?::| ·)( .*))?$/.exec(watch);
  return parts ? `${parts[1]!}${parts[2] ? `:${parts[2]}` : ''}` : watch;
};
