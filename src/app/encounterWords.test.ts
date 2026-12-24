// The encounter card's words (src/app/encounterWords.ts). Names invented.
import { expect, it } from 'vitest';
import { readTable } from '../modules/expedition/tables.ts';
import { rowWordsOf } from './encounterWords.ts';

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
