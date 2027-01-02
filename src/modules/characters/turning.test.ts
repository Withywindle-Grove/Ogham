// Turning, read from the class's turning ability and its table (turning.ts; spec magic-tab-read-and-cast, The readers,
// seam A; mp-11 to mp-13, G-138). Invented class and table: a Lantern Warden who "sends back the restless", a table by
// the warden's level and the restless's Hit Dice.
import { describe, expect, it } from 'vitest';
import { limitedAbilities } from './playState.ts';
import { countedUses, turningOf, turnsAt } from './turning.ts';

const TABLE = {
  name: 'Sending back the restless',
  data: {
    kind: 'matrix',
    description: 'Roll d20 and reach the number for the restless one’s Hit Dice.',
    columns: ['1 HD', '2 HD', '3 HD', '4 HD', '5 HD'],
    rows: [
      { level: 1, results: ['7', '10', '13', '16', '—'] },
      { level: '2-3', results: ['4', '7+', '10', '13', '19'] },
      { level: '4+', results: ['S', 'S', '4', '7', '10'] },
    ],
  },
};
const tables = (id: string) => (id === 'tbl-sending' ? TABLE : null);

const warden = (ability: Record<string, unknown>) => ({ name: 'Lantern Warden', abilities: [{ name: 'Wardlight', note: 'A small lamp.' }, ability] });
const SEND = { name: 'Send back the restless', note: 'Hold up the lantern and roll.', fromLevel: 1, turningTableId: 'tbl-sending', turning: { outcomes: ['sent back', 'unmade'] } };

describe('turning, read from the class (seam A)', () => {
  // Purpose: at level 1 the targets are the level-1 row's numbers, one per Hit Dice column, and a cell with no chance
  // ("—") is left out.
  it('targets at the turner’s level, a number per Hit Dice, no chance left out', () => {
    const t = turningOf(warden(SEND), 1, tables)!;
    expect(t.targets).toEqual([
      { column: '1 HD', roll: 7 },
      { column: '2 HD', roll: 10 },
      { column: '3 HD', roll: 13 },
      { column: '4 HD', roll: 16 },
    ]);
  });

  // Purpose: a row written for a range of levels ("2-3", "4+") is the turner's at any level in it; a "7+" cell reads 7;
  // a letter is the pack's automatic result, kept as written.
  it('a range of levels, "7+" and an automatic result', () => {
    expect(turningOf(warden(SEND), 3, tables)!.targets).toEqual([
      { column: '1 HD', roll: 4 },
      { column: '2 HD', roll: 7 },
      { column: '3 HD', roll: 10 },
      { column: '4 HD', roll: 13 },
      { column: '5 HD', roll: 19 },
    ]);
    expect(turningOf(warden(SEND), 9, tables)!.targets).toEqual([
      { column: '1 HD', auto: 'S' },
      { column: '2 HD', auto: 'S' },
      { column: '3 HD', roll: 4 },
      { column: '4 HD', roll: 7 },
      { column: '5 HD', roll: 10 },
    ]);
  });

  // Purpose: a cell the book prints in bold or italics (#2366) is read as its words: a number to reach, a "7+", no
  // chance, and an automatic result with no raw signs.
  it('reads a marked cell as its words', () => {
    const marked = { ...TABLE, data: { ...TABLE.data, rows: [{ level: 1, results: ['[[mark:b|7]]', '[[mark:i|10]]+', '[[mark:b|—]]', '[[mark:b|S]]', '19'] }] } };
    expect(turningOf(warden(SEND), 1, () => marked)!.targets).toEqual([
      { column: '1 HD', roll: 7 },
      { column: '2 HD', roll: 10 },
      { column: '4 HD', auto: 'S' },
      { column: '5 HD', roll: 19 },
    ]);
  });

  // Purpose: the ability's name (its pin key and use key), its words, the outcome words and the note come through.
  it('names, words and outcomes', () => {
    const t = turningOf(warden({ ...SEND, turning: { outcomes: ['sent back', 'unmade'], note: 'A restless one bound to a lord counts one column tougher.' } }), 1, tables)!;
    expect([t.name, t.words, t.outcomes, t.note]).toEqual(['Send back the restless', 'Hold up the lantern and roll.', ['sent back', 'unmade'], 'A restless one bound to a lord counts one column tougher.']);
  });

  // Purpose: the pop-up lists every kind the table names, in its order, one with no chance too (104-E9, "Cannot"); below
  // the table's first row every kind is one the turner cannot affect; with no table there are no kinds.
  it('every kind, one the turner cannot affect too', () => {
    expect(turningOf(warden(SEND), 1, tables)!.kinds).toEqual([
      { column: '1 HD', roll: 7 },
      { column: '2 HD', roll: 10 },
      { column: '3 HD', roll: 13 },
      { column: '4 HD', roll: 16 },
      { column: '5 HD', never: true },
    ]);
    const later = () => ({ ...TABLE, data: { ...TABLE.data, columns: ['1 HD'], rows: TABLE.data.rows.slice(1) } });
    expect(turningOf(warden(SEND), 1, later)!.kinds).toEqual([{ column: '1 HD', never: true }]);
    expect(turningOf(warden(SEND), 1, () => null)!.kinds).toBeNull();
  });

  // Purpose: the pop-up's text is the note as the pack sets it out, with the table's own words, the page (the ability's,
  // else the class's) and the pack's icon, else the sun.
  it('the text whole, the table’s words, the page and the icon', () => {
    const plain = turningOf({ ...warden(SEND), source: 'p. 18' }, 1, tables)!;
    expect([plain.text, plain.tableWords, plain.page, plain.icon]).toEqual(['Hold up the lantern and roll.', TABLE.data.description, 'p. 18', 'sun']);
    const set = turningOf({ ...warden({ ...SEND, icon: 'moon', source: 'p. 19', note: { blocks: [{ p: 'Hold up the lantern.' }, { lead: 'Barrow kings', text: 'No one can.' }] } }), source: 'p. 18' }, 1, tables)!;
    expect(set.text).toEqual({ blocks: [{ kind: 'p', text: 'Hold up the lantern.' }, { kind: 'lead', lead: 'Barrow kings', text: 'No one can.' }] });
    expect([set.page, set.icon]).toEqual(['p. 19', 'moon']);
  });

  // Purpose: the die is the one the table's description names (a turning matrix carries no `die`, ds4-Fa).
  it('the die from the table’s words', () => {
    expect(turningOf(warden(SEND), 1, tables)!.die).toBe('d20');
  });

  // Purpose: words naming two different dice, or none, give no die: the reader never guesses which is the roll.
  it('two dice named, or none: no die', () => {
    const two = (id: string) => (id === 'tbl-sending' ? { ...TABLE, data: { ...TABLE.data, description: 'Roll d20; 2d6 of them flee.' } } : null);
    expect(turningOf(warden(SEND), 1, two)!.die).toBeNull();
    const none = (id: string) => (id === 'tbl-sending' ? { ...TABLE, data: { ...TABLE.data, description: 'Reach the number.' } } : null);
    expect(turningOf(warden({ ...SEND, note: 'Hold up the lantern.' }), 1, none)!.die).toBeNull();
  });

  // Purpose: the pack's own field names the die (#1291): it wins where the words name two dice or none, over one other die
  // that the words name, and over a band table's own; a count before the die stays, but for a 1 ("1d20" is "d20").
  it('the die from the pack’s field, before the table and the words', () => {
    const dieOf = (die: unknown, words: string, table: Record<string, unknown> = { ...TABLE.data, description: words }) =>
      turningOf(warden({ ...SEND, note: 'Hold up the lantern.', turning: { outcomes: ['sent back'], die } }), 1, () => ({ ...TABLE, data: table }))!.die;
    expect(dieOf('d20', 'Roll d20; 2d6 of them flee.')).toBe('d20');
    expect(dieOf('2d6', 'Reach the number.')).toBe('2d6');
    expect(dieOf('d20', 'In all, d8 of them flee.')).toBe('d20');
    expect(dieOf('2d6', '', { die: 'd12', rows: [{ min: 1, max: 12, result: 'Hushed' }] })).toBe('2d6');
    expect(dieOf(' 1D20 ', 'Reach the number.')).toBe('d20');
  });

  // Purpose: a field that names no die (words, a number, a die of no sides) is read as no field: today's reading stays.
  it('a field that is no die: the die from the words, as before', () => {
    for (const die of ['a d12 or so', 12, 'd0', '0d6', '', null]) {
      expect(turningOf(warden({ ...SEND, turning: { outcomes: ['sent back'], die } }), 1, tables)!.die, String(die)).toBe('d20');
    }
  });

  // Purpose: with no table (the result-band shape, G-138) the reader gives the ability's words and its die only: no
  // targets.
  it('no table: words and die only', () => {
    const t = turningOf(warden({ name: 'Hush the restless', note: 'Roll d12 and tell the GM.', turning: { outcomes: ['hushed'] } }), 1, tables)!;
    expect([t.words, t.die, t.targets]).toEqual(['Roll d12 and tell the GM.', 'd12', null]);
  });

  // Purpose: a band table (rows by roll, with its own die) is not a matrix: no targets, its die read as written.
  it('a band table: its own die, no targets', () => {
    const bands = () => ({ name: 'Hushing', data: { die: 'd12', rows: [{ min: 1, max: 6, result: 'Nothing' }, { min: 7, max: 12, result: 'Hushed' }] } });
    const t = turningOf(warden({ ...SEND, note: 'Hum low.' }), 1, bands)!;
    expect([t.die, t.targets]).toEqual(['d12', null]);
  });

  // Purpose: a table id the setting lacks reads as no table, never an error.
  it('a missing table: words and die only', () => {
    expect(turningOf(warden(SEND), 1, () => null)!.targets).toBeNull();
  });

  // Purpose: a turner below the table's first row has the ability but no targets yet: an empty list.
  it('no row for the level: no targets', () => {
    const later = (id: string) => (id === 'tbl-sending' ? { ...TABLE, data: { ...TABLE.data, rows: TABLE.data.rows.slice(1) } } : null);
    expect(turningOf(warden(SEND), 1, later)!.targets).toEqual([]);
  });

  // Purpose: uses come from `turning.uses` (`per` may be `turn`, mp-13), else from the ability's own `uses`; none
  // without either.
  it('uses: the turning block’s, else the ability’s, else none', () => {
    expect(turningOf(warden({ ...SEND, turning: { outcomes: ['sent back'], uses: { count: 3, per: 'turn' } } }), 1, tables)!.uses).toEqual({ count: 3, per: 'turn' });
    expect(turningOf(warden({ ...SEND, uses: { count: 2, per: 'day' } }), 1, tables)!.uses).toEqual({ count: 2, per: 'day' });
    expect(turningOf(warden({ ...SEND, uses: { count: 1, per: 'turn' } }), 1, tables)!.uses).toEqual({ count: 1, per: 'turn' });
    expect(turningOf(warden(SEND), 1, tables)!.uses).toBeNull();
  });

  // Purpose: a turning allowed once a turn is counted nowhere (#2536): not by the turning, nor among the limited powers
  // that the full sheet marks. One a day is counted, and so is another ability's use each turn.
  it('once a turn is not counted, on the sheet either', () => {
    const each = (per: string) => ({ ...SEND, uses: { count: 1, per } });
    expect(countedUses({ uses: { count: 1, per: 'Turn' } })).toBeNull();
    expect(countedUses({ uses: { count: 1, per: 'day' } })).toEqual({ count: 1, per: 'day' });
    expect(limitedAbilities(warden(each('turn')), null, 1)).toEqual([]);
    expect(limitedAbilities(warden(each('day')), null, 1)).toHaveLength(1);
    expect(limitedAbilities(warden({ name: 'Lamp craft', uses: { count: 1, per: 'turn' } }), null, 1)).toHaveLength(1);
  });

  // Purpose: a class that turns only from a later level has no turning before it (story 35), and one at that level.
  it('from a later level only', () => {
    const late = warden({ ...SEND, fromLevel: 3 });
    expect([turningOf(late, 2, tables), turnsAt(late, 2), turnsAt(late, 3)]).toEqual([null, false, true]);
  });

  // Purpose: a class with no turning ability, or none at all, does not turn.
  it('no turning ability: none', () => {
    expect([turningOf(warden({ name: 'Lamp craft', note: 'Trims wicks.' }), 5, tables), turnsAt(null, 5)]).toEqual([null, false]);
  });
});
