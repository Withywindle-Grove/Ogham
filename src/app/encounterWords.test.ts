// The encounter card's words (src/app/encounterWords.ts). Names invented.
import { expect, it } from 'vitest';
import { readTable } from '../modules/expedition/tables.ts';
import type { EncounterCard } from '../modules/expedition/encounterPlay.ts';
import { panelWords, rowWordsOf } from './encounterWords.ts';

const tableOf = (more: Record<string, unknown>) => readTable('night', 'What the warden left', { rows: [{ min: 1, max: 4, result: 'A wet boot' }], ...more });

// Purpose: a hit's record names its table by the title players read (#2155), so the GM's card must find the row's own
// words after either title, and give the whole line where the record holds no title.
it("reads a row's own words after the table's printed title and after its title for players", () => {
  const night = tableOf({ playerView: { name: ' Night on the [[rule:water|water]] ' } });
  expect(rowWordsOf('What the warden left: A wet boot', night)).toBe('A wet boot');
  expect(rowWordsOf('Reed birds › Night on the water: A wet boot', night)).toBe('A wet boot');
  expect(rowWordsOf('A wet boot', night)).toBe('A wet boot');
  for (const playerView of [undefined, null, 'A word', { name: 7 }, { name: ' ' }]) expect(rowWordsOf(': A wet boot', tableOf({ playerView }))).toBe(': A wet boot');
});

// Purpose (final review of the Scene, C3 nit 7): the full stop of a title or an initial does not end an encounter's name;
// any other full stop before more words does, a short word's and a capital word's too.
it.each([
  ["St. Wenna's geese", "St. Wenna's geese", null],
  ["Two of St. Wenna's geese. They hiss.", "Two of St. Wenna's geese", "Two of St. Wenna's geese. They hiss."],
  ['Mrs. J. Reed, lost', 'Mrs. J. Reed', 'Mrs. J. Reed, lost'],
  ['An ox. It is lost.', 'An ox', 'An ox. It is lost.'],
  ['Geese of the Fen. They hiss.', 'Geese of the Fen', 'Geese of the Fen. They hiss.'],
])('names %s', (rowText, name, more) => {
  const card = { hit: { name: 'Prowlers', rowText, tableId: null } } as unknown as EncounterCard;
  expect(panelWords(card, new Map(), null)).toEqual({ name, more });
});
