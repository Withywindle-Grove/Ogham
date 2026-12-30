// The encounter card's words (moved out of EncounterWaiting.tsx, which re-exports them): the row's words, the picked
// line and what "Reveal to players" starts from. A watch choice's words are in encounterWatch.ts.
import { rowOfHit, type EncounterCard } from '../modules/expedition/encounterPlay.ts';
import type { ReadTable } from '../modules/expedition/tables.ts';

/**
 * The row's own words, as the card's body reads them (finding 14: at body size, under the heading): the words the
 * tapped row recorded after its tables' names ("Shallow things: Bog lurkers, 1d4" reads "Bog lurkers, 1d4"); the record
 * names a table by its title for players where the pack holds one (#2155). The whole line where no title is found.
 */
export function rowWordsOf(rowText: string, table: ReadTable | null): string {
  if (!table) return rowText;
  for (const title of [table.name, table.playersName]) {
    const at = title ? rowText.indexOf(`${title}: `) : -1;
    if (at >= 0) return rowText.slice(at + `${title}: `.length);
  }
  return rowText;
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
 * The words at which a name ends inside a row's words: a comma, a semicolon, a bracket, a dash, or a full stop before more.
 * The full stop of a title or an initial ("St. Wenna's geese", "J. Reed") is part of the name.
 */
const NAME_ENDS = /,|;|\(|(?<!\b(?:St|Ste|Mr|Mrs|Ms|Dr|Fr|Sr|Jr|Capt|Sgt|Lt|[A-Z]))\.\s|\s[–—-]\s/;

/**
 * The encounter's name on its panel, and the words under it (97-G81, 97-H3): the row's words up to where the name ends,
 * the whole row beneath where it says more ("Two tide crabs", "Two tide crabs, hungry."). No row picked: the check's own
 * name, over what it says for a hit.
 */
export function panelWords(card: EncounterCard, tables: ReadonlyMap<string, ReadTable>, note: string | null): { name: string; more: string | null } {
  const { hit } = card;
  if (!hit.rowText) return { name: hit.name, more: note ?? 'No row picked yet.' };
  const words = rowWordsOf(hit.rowText, (hit.tableId && tables.get(hit.tableId)) || null).trim();
  const name = words.split(NAME_ENDS)[0]!.replace(/\.$/, '').trim() || words;
  return { name, more: words.replace(/\.$/, '') === name ? null : words };
}
