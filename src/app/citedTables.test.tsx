// @vitest-environment jsdom
// An ability that cites a table, on its page in the Abilities book (#2530): the row of the character's own level is
// marked and said, and a table of the GM draws nothing for a player. The pinned ability's pop-up is
// playerPage/playerPageLeft.test.tsx's. Invented names only (hard rule 2).
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { ValueEntry } from '../modules/characters/listEntries.ts';
import { tablesOf } from '../modules/expedition/placeRules.ts';
import { readTraitNote } from '../modules/library/ruleText.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { EntryPage } from './BookPages.tsx';

afterEach(cleanup);

const LEVELS = { title: 'Warden advancement', columns: ['Level', 'Bonus'], rows: [['1 to 2', '+1'], ['3 to 5', '+2'], ['6+', '+3']] };
const SPARKS = { title: 'Sparks', die: 'd4', columns: ['d4', 'Spark'], rows: [['3', 'Out.']] };
const GM_TABLE = { kind: 'table', packEntryId: 'what-it-draws', name: 'What the light draws', data: { die: 'd4', rows: [{ min: 1, max: 4, result: 'A bog lurker' }] } };
const NOTE = { blocks: [{ p: 'See the Warden advancement table.' }, { table: LEVELS }, { table: SPARKS }, { tableRef: 'what-it-draws' }, { p: 'It fades at dawn.' }] };

const page = (level: number | undefined, tables: Parameters<typeof tablesOf>[0]) => {
  const entry: ValueEntry = { key: 'armour-of-light', name: 'Armour of light', meta: 'Fen Almanac, p. 21', lead: readTraitNote(NOTE).blocks!, headings: [] };
  return render(<EntryPage entry={entry} headings={[]} later={null} db={createFakeDb().db} campaignId={null} tableOf={tablesOf(tables)} onChip={() => undefined} {...(level === undefined ? {} : { level })} />);
};
const marked = (root: HTMLElement) => [...root.querySelectorAll('.book-table__marked')].map((row) => row.textContent);

// Purpose: on an ability's page the table stands straight after the words that cite it, the row of the character's level
// is marked, and the table that is rolled on marks none.
it('marks the character’s level in the table under the words that cite it', () => {
  const { container } = page(3, []);
  const table = screen.getByRole('table', { name: 'Warden advancement' });
  expect(screen.getByText('See the Warden advancement table.').nextElementSibling?.contains(table)).toBe(true);
  expect(marked(container)).toEqual(['3 to 5, your level+2']);
});

// Purpose: a GM's table never reaches a player's setting, so a player sees neither its rows nor its title; the GM, whose
// setting holds it, sees both.
it('draws a GM’s table for the GM and nothing of it for a player', () => {
  const player = page(3, []);
  expect(player.container.textContent).not.toMatch(/What the light draws|bog lurker/);
  expect(player.container.textContent).toContain('It fades at dawn.');
  cleanup();
  page(3, [GM_TABLE]);
  expect(within(screen.getByRole('table', { name: 'What the light draws' })).getByText('A bog lurker')).toBeTruthy();
});
