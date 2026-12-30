// The Reaction sheet's modifiers (enc-7; SB-6; scene-build SB7, #1678; page 97, frames 97-G17 and 97-G18), in words.
// Invented names and numbers only.
import { describe, expect, it } from 'vitest';
import type { Filled } from '../library/fills.ts';
import { modifierTablesOf, modifierWords, reactionModifierOf, reactionModifiers, type ModifierOf } from './encounterModifiers.ts';

const char = (id: string, name: string, charm: number | null) => ({ id, name, filled: (charm === null ? {} : { 'abilityModifiers.CHARM': { parley: charm, followers: 4 } }) as Filled });
const WREN = char('wren', 'Wren', 1);
const ASH = char('ash', 'Ash', 2);
const MOSS = char('moss', 'Moss', 2);
const said = (of: ModifierOf | null) => of && `${of.who.map((c) => c.name).join(', ')} ${of.modifier ? modifierWords(of.modifier.value) : 'none'}`;
const both = (party: Parameters<typeof reactionModifiers>[0], caller: string | null) => {
  const { caller: c, highest } = reactionModifiers(party, caller, 'parley');
  return [said(c), said(highest)];
};

describe('The reaction modifiers', () => {
  // Purpose: a character's modifier is read from the column the pack names, with the ability whose row carries it.
  it('reads the named column and its ability from a score row, and none where no row carries it', () => {
    expect(reactionModifierOf(WREN.filled, 'parley')).toEqual({ value: 1, ability: 'CHARM' });
    expect(reactionModifierOf(WREN.filled, 'loyalty')).toBeNull();
    expect(reactionModifierOf({}, 'parley')).toBeNull();
  });

  // Purpose: the caller's and the party's highest, each by who has it; a caller who is the highest is both.
  it('gives the caller’s and the party’s highest', () => {
    expect(both([WREN, ASH], 'wren')).toEqual(['Wren +1', 'Ash +2']);
    expect(both([WREN, ASH], 'ash')).toEqual(['Ash +2', 'Ash +2']);
  });

  // Purpose: no caller gives none; every character sharing the highest is named.
  it('gives no caller, and names every character sharing the highest', () => {
    expect(both([WREN, ASH, MOSS], null)).toEqual([null, 'Ash, Moss +2']);
  });

  // Purpose: a negative keeps its sign and 0 has none; a caller whose row lacks the column has no figure; nobody with one
  // gives no highest.
  it('signs a negative, writes 0 plain, and leaves out a highest no one has', () => {
    expect(both([char('wren', 'Wren', -1)], 'wren')).toEqual(['Wren −1', 'Wren −1']);
    expect(both([char('wren', 'Wren', 0)], 'wren')).toEqual(['Wren 0', 'Wren 0']);
    expect(both([char('wren', 'Wren', null), ASH], 'wren')).toEqual(['Wren none', 'Ash +2']);
    expect(both([char('wren', 'Wren', null)], null)).toEqual([null, null]);
  });
});

describe('The modifiers’ table', () => {
  // Purpose: one table an ability that carries the column, its ranges and figures as printed; an ability without the column
  // is left out.
  it('reads the column’s rows for each ability that has it', () => {
    const rules = { abilityModifiers: { CHARM: [{ range: '3 - 8', parley: -1 }, { range: 9, parley: 0 }, { range: '10-18', parley: 1 }], BRAWN: [{ range: '3-18', melee: 1 }] } };
    expect(modifierTablesOf([rules], 'parley')).toEqual([{ ability: 'CHARM', rows: [{ range: '3–8', words: '−1' }, { range: '9', words: '0' }, { range: '10–18', words: '+1' }] }]);
    expect(modifierTablesOf([rules], 'loyalty')).toEqual([]);
  });

  // Purpose: an ability's table in the higher rules set wins, and one it leaves unsaid keeps the lower's.
  it('takes the top rules set that has the ability’s column', () => {
    const low = { abilityModifiers: { CHARM: [{ range: '3-18', parley: 1 }] } };
    const high = { abilityModifiers: { CHARM: [{ range: '3-18', parley: 2 }] } };
    expect(modifierTablesOf([low, high], 'parley')[0]!.rows[0]!.words).toBe('+2');
    expect(modifierTablesOf([low, { abilityModifiers: { CHARM: [{ range: '3-18', melee: 2 }] } }], 'parley')[0]!.rows[0]!.words).toBe('+1');
    expect(modifierTablesOf([{}, { abilityModifiers: 'x' }], 'parley')).toEqual([]);
  });
});
