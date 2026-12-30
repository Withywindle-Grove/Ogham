// The powers a kindred gives (#2577; 07 `races[].firstSpells`). Invented names only: Bog folk and their bog knacks.
import { describe, expect, it } from 'vitest';
import { kindredMagicOf, withKindred } from './kindredPowers.ts';
import { magicTabLevels } from './magicView.ts';

type Entry = { kind: string; packEntryId: string; name: string; data: Record<string, unknown> };
const entry = (kind: string, id: string, name: string, data: Record<string, unknown> = {}): Entry => ({ kind, packEntryId: id, name, data: { id, name, ...data } });
const row = (n: number, spells: string[]) => ({ min: n, max: n, result: `Row ${n}`, spells });
const table = (data: Record<string, unknown> = {}) => entry('table', 'bog-roll', 'Random bog knack', { gmOnly: false, die: 'd2', columns: ['d2', 'Bog knack'], rows: [row(1, ['frog-friend']), row(2, ['warm-stones'])], ...data });
const BASE = [
  entry('spell', 'frog-friend', 'Friend of frogs', { usage: { text: 'Once a day.' } }),
  entry('spell', 'warm-stones', 'Warm stones'),
  entry('spell', 'marsh-light', 'Marsh light'),
  entry('spellList', 'bog-knacks', 'Bog knacks', { levels: [{ level: 2, spells: ['frog-friend', 'warm-stones'] }], levelNames: { '2': { one: 'bog knack', many: 'bog knacks' } } }),
];
const ROLLS = { firstSpells: { rollTable: 'bog-roll' } };
const magic = (book: string[], { race = ROLLS as Record<string, unknown> | null, all = [...BASE, table()] } = {}) =>
  kindredMagicOf({ klass: null, classRef: null, level: 1, choices: {}, all, race }, book);

describe('the powers a kindred gives (kindredMagicOf)', () => {
  // Purpose: a power of the kindred's roll is held with its own list, that list's level and the book's limit; a spell of
  // the book that the kindred does not give is not the kindred's.
  it('reads the held power from the book', () => {
    expect(magic(['marsh-light', 'frog-friend'])).toEqual({ held: [{ spell: 'frog-friend', level: 2, list: 'bog-knacks', words: 'Once a day' }], owed: null });
  });

  // Purpose: a given power is the kindred's too, with no roll.
  it('reads a given power', () => {
    expect(magic(['warm-stones'], { race: { firstSpells: { given: ['warm-stones'] } } }).held.map((k) => k.spell)).toEqual(['warm-stones']);
  });

  // Purpose: a power renamed in its pack since it was picked is still held, under the id stored.
  it('finds a renamed power', () => {
    const all = [...BASE.filter((e) => e.packEntryId !== 'frog-friend'), entry('spell', 'toad-friend', 'Friend of toads', { replaces: 'frog-friend' }), table()];
    expect(magic(['frog-friend'], { all })).toMatchObject({ held: [{ spell: 'frog-friend', list: 'bog-knacks' }], owed: null });
  });

  // Purpose: a power that the class's rows show already (a spell prepared today) is not listed twice; it is listed as the
  // kindred's while they do not.
  it('is not listed twice', () => {
    const { held } = magic(['frog-friend']);
    const rows = (prepared: { spell: string; level: number }[]) => withKindred(magicTabLevels({ prepared, spellsCast: {} }, [1]), held).flatMap((l) => l.rows.map((r) => [r.spell, !!r.power]));
    expect(rows([{ spell: 'marsh-light', level: 1 }])).toEqual([['marsh-light', false], ['frog-friend', true]]);
    expect(rows([{ spell: 'frog-friend', level: 2 }])).toEqual([['frog-friend', false]]);
  });

  // Purpose: with none in the book the pick is owed, named by the list's word, and its plan has the kindred's part alone.
  it('owes a pick with none held', () => {
    const { held, owed } = magic(['marsh-light']);
    expect(held).toEqual([]);
    expect(owed?.one).toBe('bog knack');
    expect(owed?.plan).toMatchObject({ given: [], choose: null, cantrips: null, learned: [] });
    expect(owed?.plan.rolls.map((g) => g.from)).toEqual(['kindred']);
  });

  // Purpose: no pick is owed that this person could not make or finish: a table they can't read, a row with no power,
  // and a kindred that gives none.
  it.each([
    ['a table this person can’t read', { all: BASE }],
    ['a table whose option is off', { all: [...BASE, { ...table(), optionOff: 'Off' }] }],
    ['a row that gives nothing', { all: [...BASE, table({ rows: [row(1, ['frog-friend']), row(2, [])] })] }],
    ['a kindred that gives none', { race: {} }],
    ['no kindred', { race: null }],
  ])('owes nothing: %s', (_, world) => {
    expect(magic([], world)).toEqual({ held: [], owed: null });
  });
});
