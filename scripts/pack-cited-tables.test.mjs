// Tests for the pack checker's warnings on a rule that cites a table (scripts/pack-cited-tables.mjs; #2530), with
// invented packs (hard rule 2).
import { describe, expect, it } from 'vitest';
import { citedTableNotes } from './pack-cited-tables.mjs';
import { formatNotes } from './pack-format.mjs';

const LEVELS = { title: 'Warden advancement', columns: ['Level', 'Bonus'], rows: [['1', '+1'], ['2', '+2']] };
const warden = (...abilities) => ({ meta: { id: 'fen' }, classes: [{ id: 'lantern-warden', name: 'Lantern Warden', abilities }] });
const ability = (note, more = {}) => ({ name: 'Armour of light', note, ...more });
const CITING = 'A bonus by level. See the Warden advancement table.';

describe('a rule that cites a table and holds none', () => {
  // Purpose: each way a book cites a table is found, in plain words, in blocks and in a box.
  it.each([
    CITING,
    'The light turns blows aside, as the table opposite shows.',
    'Roll on the table of sparks.',
    'The reach is given in the level progression table.',
    'The bonus is on the Warden Advancement Table.',
    'Use the following table.',
    'The number is in table 4.',
    'A bonus by level (see table).',
    'The bonus is as indicated on the table for wardens.',
    'Find the score in the table.',
    { blocks: [{ p: 'Words.' }, { lead: 'Reach', text: 'See the table\nbelow.' }] },
    { blocks: [{ box: [{ p: 'Consult the Reed signs table.' }] }] },
    'It answers by [[table:reed-signs|the reeds]].',
  ])('warns for %j', (note) => {
    expect(citedTableNotes(warden(ability(note)))).toEqual([expect.stringMatching(/^classes\[0\]\.abilities\[0\] \("Armour of light"\): its words cite a table and it holds none\./)]);
  });

  // Purpose: a table that is furniture, or no table at all, is no citation.
  it.each([
    'The guest sits at a table.',
    'The warden stands on the table and sings.',
    'The table is laid for six.',
    'The warden is a stable hand.',
    'Under the Table he hides.',
    'In the tavern, the warden may overturn a table.',
    'By the light of the lantern the table is seen.',
    'Reeds lie in the hall, enough to cover a long table.',
    'He hides by the table.',
    'In that time, no one at the table may speak.',
    'Wooden tables, doors and chests may be broken.',
  ])('says nothing for %j', (note) => {
    expect(citedTableNotes(warden(ability(note)))).toEqual([]);
  });

  // Purpose: an ability that holds its table in any of the four ways gives no warning.
  it.each([
    ability({ blocks: [{ p: CITING }, { table: LEVELS }] }),
    ability({ blocks: [{ p: CITING }, { box: [{ tableRef: 'reed-signs' }] }] }),
    ability(CITING, { tableId: 'reed-signs' }),
    ability(CITING, { turningTableId: 'quelling' }),
  ])('says nothing where the table is there (%#)', (held) => {
    expect(citedTableNotes(warden(held))).toEqual([]);
  });

  // Purpose: a kindred's own, optional and chosen abilities and a spell's two texts are read too; the checker prints it.
  it('reads kindreds and spells, and is part of the format notes', () => {
    const pack = {
      races: [{ id: 'bog-folk', abilities: [ability(CITING)], optionalAbilities: { abilities: [ability(CITING)] }, byOption: { 'reeds=on': { abilities: [ability(CITING)] } } }],
      spells: [{ id: 'marsh-light', name: 'Marsh light', notes: { 'warden-list': CITING } }, { id: 'fog', name: 'Fog', notes: 'Fog.', reversed: { name: 'Clear air', text: CITING } }],
    };
    const places = citedTableNotes(pack).map((note) => note.split(' (')[0]);
    expect(places).toEqual(['races[0].abilities[0]', 'races[0].optionalAbilities.abilities[0]', 'races[0].byOption["reeds=on"].abilities[0]', 'spells[0]', 'spells[1]']);
    expect(formatNotes(warden(ability(CITING))).filter((note) => note.includes('cite a table'))).toHaveLength(1);
  });
});

describe("a GM's table written out for players", () => {
  const table = { title: 'What the  Reeds hide', columns: ['d4', ''], rows: [['1', 'A boat']] };
  const gms = { id: 'reeds-hide', name: 'What the reeds hide', die: 'd4', rows: [{ min: 1, max: 4, result: 'A boat' }] };
  const withTable = (pack, more = {}) => ({ ...pack, tables: [{ ...gms, ...more }] });
  const block = { blocks: [{ p: 'Words.' }, { table }] };

  // Purpose: an inline table with the name of a table that is the GM's warns, in each text that players read.
  it('warns in an ability, a spell, a spread, an action, an open rule and an open panel', () => {
    const pack = withTable({
      classes: [{ id: 'w', abilities: [ability(block)], spread: block }],
      spells: [{ id: 's', notes: block }],
      rulesSets: [{ id: 'r', exploration: { playerActions: [{ id: 'a', text: block }] }, gmReference: [{ id: 'p', entries: [{ heading: 'Reeds', text: block }] }] }],
      locations: [{ id: 'fen', rules: [{ id: 'one', text: block }] }],
    });
    const notes = citedTableNotes(pack);
    expect(notes).toHaveLength(6);
    for (const note of notes) expect(note).toMatch(/\.blocks\[1\]\.table \("What the {2}Reeds hide"\): players read this table, and the pack's table "What the reeds hide" \(reeds-hide\) is the GM's\./);
  });

  // Purpose: a table open to players, a text only the GM reads, and the same table by its id give no warning.
  it('says nothing for an open table, a text of the GM, or a tableRef', () => {
    expect(citedTableNotes(withTable(warden(ability(block)), { gmOnly: false }))).toEqual([]);
    expect(citedTableNotes(withTable({ locations: [{ id: 'fen', gm: { text: block }, rules: [{ id: 'one', gmOnly: true, text: block }] }], rulesSets: [{ gmReference: [{ gmOnly: true, entries: [{ text: block }] }] }] }))).toEqual([]);
    expect(citedTableNotes(withTable(warden(ability({ blocks: [{ tableRef: 'reeds-hide' }] }))))).toEqual([]);
  });
});

describe('a table by level named by its id', () => {
  const byId = warden(ability({ blocks: [{ p: CITING }, { tableRef: 'advance' }] }));
  const rows = [{ level: 1, value: '+1' }, { level: '2+', value: '+2' }];

  // Purpose: a level table drawn by its id loses its head "Level", so the checker asks for it to be written out.
  it('warns for rows by level, and for a table that says so in its name', () => {
    const warns = [expect.stringContaining('the tableRef "advance" names a table by level')];
    expect(citedTableNotes({ ...byId, tables: [{ id: 'advance', name: 'Light', gmOnly: false, rows }] })).toEqual(warns);
    expect(citedTableNotes({ ...byId, tables: [{ id: 'advance', name: 'Warden advancement', gmOnly: false, rows: [{ key: '1-2', value: '+1' }] }] })).toEqual(warns);
  });

  // Purpose: a table that is rolled on, one by other keys, and a GM's table (which must stay by its id) give no warning.
  it('says nothing for a die, for other keys, or for a table of the GM', () => {
    for (const table of [{ name: 'Light', gmOnly: false, die: 'd4', rows }, { name: 'Light', gmOnly: false, rows: [{ key: '1', value: 'A boat' }] }, { name: 'Light', rows }]) {
      expect(citedTableNotes({ ...byId, tables: [{ id: 'advance', ...table }] })).toEqual([]);
    }
  });
});
