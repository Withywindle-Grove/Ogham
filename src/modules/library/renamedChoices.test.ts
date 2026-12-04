// A campaign's rule choice on a renamed option keeps its choice (ticket #315, part b; spec supplement-import, "Renamed
// ids read through"): the choice is read through the rename at every read, under the option's own id first, else under
// an old id it `replaces` (replaces.ts' rule, refusals left out), and the stored map is never changed. Invented packs:
// the option "lamp-oil" was "lantern-oil" before.
import { describe, expect, it } from 'vitest';
import { RENAMED_CHOICE_CASES } from '../../testing/renamedChoiceCases.ts';
import { choicesReadThrough, madeChoice, oldIdsOf } from './renamedChoices.ts';

const option = (id: string, replaces?: unknown) => ({
  kind: 'option',
  packEntryId: id,
  data: { id, choices: [{ id: 'full' }, { id: 'scarce' }], default: 'full', ...(replaces === undefined ? {} : { replaces }) },
});
const renamed = [option('lamp-oil', ['lantern-oil']), option('marsh-fog')];

describe('oldIdsOf', () => {
  it("gives the old ids that now read as an entry, from its `replaces`", () => {
    expect(oldIdsOf(renamed, 'option', 'lamp-oil')).toEqual(['lantern-oil']);
    expect(oldIdsOf(renamed, 'option', 'marsh-fog')).toEqual([]);
  });

  it('leaves out a claim replaces.ts refuses: an old id still in the pack, or claimed by two options', () => {
    expect(oldIdsOf([option('lamp-oil', ['marsh-fog']), option('marsh-fog')], 'option', 'lamp-oil')).toEqual([]);
    expect(oldIdsOf([option('lamp-oil', ['lantern-oil']), option('candle-oil', ['lantern-oil'])], 'option', 'lamp-oil')).toEqual([]);
  });
});

describe('madeChoice', () => {
  it("reads the choice stored under the option's old id", () => {
    expect(madeChoice({ 'lantern-oil': 'scarce' }, { id: 'lamp-oil', replaces: ['lantern-oil'] })).toBe('scarce');
  });

  it('lets the new id win when both the new id and an old id are stored', () => {
    expect(madeChoice({ 'lantern-oil': 'scarce', 'lamp-oil': 'full' }, { id: 'lamp-oil', replaces: ['lantern-oil'] })).toBe('full');
  });

  it('gives nothing when no choice was made under either id', () => {
    expect(madeChoice({}, { id: 'lamp-oil', replaces: ['lantern-oil'] })).toBeUndefined();
    expect(madeChoice({ 'lantern-oil': 'scarce' }, { id: 'lamp-oil' })).toBeUndefined();
  });
});

describe('choicesReadThrough', () => {
  // The database and the fake database read a choice the same way: one table of cases for the three (#470, cs-36).
  it.each(RENAMED_CHOICE_CASES)('$name', ({ replaces, others = [], choices, reads }) => {
    const entries = [option('lamp-oil', replaces), ...others.map((o) => option(o.id, o.replaces))];
    expect(choicesReadThrough(choices, entries)['lamp-oil']).toBe(reads);
  });

  it("adds the renamed option's choice under its new id, and leaves the stored map as it was", () => {
    const stored = { 'lantern-oil': 'scarce', 'marsh-fog': 'full' };
    const read = choicesReadThrough(stored, renamed);
    expect(read).toEqual({ 'lantern-oil': 'scarce', 'marsh-fog': 'full', 'lamp-oil': 'scarce' });
    expect(stored).toEqual({ 'lantern-oil': 'scarce', 'marsh-fog': 'full' });
  });

  it('keeps the new id when both are stored, and gives the same map back when nothing is renamed', () => {
    expect(choicesReadThrough({ 'lantern-oil': 'scarce', 'lamp-oil': 'full' }, renamed)['lamp-oil']).toBe('full');
    const plain = { 'marsh-fog': 'scarce' };
    expect(choicesReadThrough(plain, renamed)).toBe(plain);
  });
});

// An option id is a pack author's word, so it may also be a name every object inherits ("constructor"). Only a choice
// the campaign stored counts (ticket #499).
describe('an option id that every object inherits', () => {
  it('reads an option with the id "constructor" and no stored choice as no choice', () => {
    expect(madeChoice({}, { id: 'constructor' })).toBeUndefined();
    expect(madeChoice({}, { id: 'lamp-oil', replaces: ['constructor'] })).toBeUndefined();
    expect(choicesReadThrough({}, [option('lamp-oil', ['constructor'])])).toEqual({});
  });

  it('gives an option that replaces "constructor" the choice stored under it, and only that one', () => {
    const stored = JSON.parse('{"constructor":"scarce"}') as Record<string, string>;
    expect(madeChoice(stored, { id: 'lamp-oil', replaces: ['constructor'] })).toBe('scarce');
    const read = choicesReadThrough(stored, [option('lamp-oil', ['constructor']), option('marsh-fog', ['bog-fog'])]);
    expect(Object.entries(read)).toEqual([['constructor', 'scarce'], ['lamp-oil', 'scarce']]);
  });

  it('gives an option renamed to "constructor" the choice stored under its old id', () => {
    const read = choicesReadThrough({ 'lantern-oil': 'scarce' }, [option('constructor', ['lantern-oil'])]);
    expect(Object.entries(read)).toEqual([['lantern-oil', 'scarce'], ['constructor', 'scarce']]);
  });

  it('changes nothing in the map read back for a stored key "__proto__"', () => {
    // Parsed, as the stored map is: written out in code, the key would set the object's prototype instead.
    const stored = JSON.parse('{"__proto__":"full","lantern-oil":"scarce"}') as Record<string, string>;
    const read = choicesReadThrough(stored, renamed);
    expect(Object.entries(read)).toEqual([['__proto__', 'full'], ['lantern-oil', 'scarce'], ['lamp-oil', 'scarce']]);
    expect(Object.getPrototypeOf(read)).toBe(Object.prototype);
  });
});
