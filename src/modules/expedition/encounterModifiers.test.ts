// The Reaction sheet's modifiers (enc-7; SB-6; scene-build SB7, #1678; page 97, frames 97-G17 and 97-G18), in words.
// Invented names and numbers only.
import { describe, expect, it } from 'vitest';
import type { Filled } from '../library/fills.ts';
import type { Bonus } from '../characters/bonusList.ts';
import { bonusLines, modifierTablesOf, modifierWords, reactionModifierOf, reactionModifiers, rollsInitiativeForEach, type BonusSheet, type ModifierOf } from './encounterModifiers.ts';

const char = (id: string, name: string, charm: number | null, bonuses: Bonus[] = []) => ({ id, name, filled: (charm === null ? {} : { 'abilityModifiers.CHARM': { parley: charm, followers: 4 } }) as Filled, bonuses });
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

describe('What the kindreds and classes change (#2599)', () => {
  const from = (source: string, when: string | null, change: Partial<Bonus>): Bonus => ({ source, from: 'kindred', when, with: null, ...change });
  const lines = (party: Parameters<typeof bonusLines>[0], sheet: BonusSheet, forEach = false) => bonusLines(party, sheet, forEach).map((l) => `${l.who.map((c) => c.name).join(', ')}: ${l.change} ${l.rest}`);

  // Purpose: a sheet has a line for each bonus to its own roll, with who, how much, when and from what; another roll's
  // bonus is not on it, and a group with none has no line.
  it('gives each sheet its own bonuses, and none where no one has any', () => {
    const wren = char('wren', 'Wren', 1, [from('Bog folk', 'with herons', { reaction: 1 }), from('Bog folk', null, { attack: 1 })]);
    const ash = char('ash', 'Ash', 2, [from('Reed folk', null, { reaction: -1 }), from('Reed folk', null, { surprisedOn: 1 }), from('Reed folk', null, { initiative: 'winsTies' })]);
    expect(lines([wren, ash], 'reaction')).toEqual(['Wren: +1 with herons, from Bog folk', 'Ash: −1 from Reed folk']);
    expect(lines([wren, ash], 'surprise')).toEqual(['Ash: Surprised on a 1 only, from Reed folk']);
    expect(lines([wren, ash], 'initiative')).toEqual(['Ash: Acts first on a tie, from Reed folk']);
    expect(lines([MOSS], 'reaction')).toEqual([]);
  });

  // Purpose: a bonus to a character's own initiative roll shows only where the setting rolls for each character; winning
  // ties shows in both.
  it('shows a number on initiative only where each character rolls', () => {
    const wren = char('wren', 'Wren', 1, [from('Bog folk', null, { initiative: 1 }), from('Lantern Warden', 'in the dark', { initiative: 'winsTies' })]);
    expect(lines([wren], 'initiative')).toEqual(['Wren: Acts first on a tie in the dark, from Lantern Warden']);
    expect(lines([wren], 'initiative', true)).toEqual(['Wren: +1 from Bog folk', 'Wren: Acts first on a tie in the dark, from Lantern Warden']);
  });

  // Purpose: the faces that surprise read as a sentence, and only a 1 says "only": a higher face may be worse than the table's.
  it('says the faces that surprise', () => {
    const on = (surprisedOn: number) => lines([char('wren', 'Wren', 1, [from('Bog folk', null, { surprisedOn })])], 'surprise')[0];
    expect([0, 1, 2, 4].map(on)).toEqual([
      'Wren: Never surprised, from Bog folk', 'Wren: Surprised on a 1 only, from Bog folk', 'Wren: Surprised on 1 or 2, from Bog folk', 'Wren: Surprised on 1 to 4, from Bog folk',
    ]);
  });

  // Purpose: of two bonuses one character has for the same situation only the better stands (Francis, 29 Dec 2026), a lower
  // face being the better; two that always hold both stand where they add up, and the better face alone where they don't.
  it('keeps the better of two for one situation, and both that always hold and add up', () => {
    const wren = char('wren', 'Wren', 1, [
      from('Bog folk', 'with herons', { reaction: 1 }), from('Lantern Warden', 'With herons', { reaction: 2 }),
      from('Bog folk', null, { reaction: 1 }), from('Lantern Warden', null, { reaction: 1 }),
      from('Bog folk', null, { surprisedOn: 2 }), from('Lantern Warden', null, { surprisedOn: 1 }),
      from('Bog folk', null, { initiative: 'winsTies' }), from('Lantern Warden', null, { initiative: 'winsTies' }),
    ]);
    expect(lines([wren], 'reaction')).toEqual(['Wren: +2 With herons, from Lantern Warden', 'Wren: +1 from Bog folk', 'Wren: +1 from Lantern Warden']);
    expect(lines([wren], 'surprise')).toEqual(['Wren: Surprised on a 1 only, from Lantern Warden']);
    expect(lines([wren], 'initiative')).toEqual(['Wren: Acts first on a tie, from Bog folk']);
  });

  // Purpose: a number and winning ties are two things, so neither beats the other in one situation; the same number twice
  // from one giver (two abilities of a class) is two bonuses that add up, so it is said twice.
  it('keeps a number beside winning ties, and two equal bonuses of one giver', () => {
    const wren = char('wren', 'Wren', 1, [from('Bog folk', 'in fog', { initiative: 'winsTies' }), from('Lantern Warden', 'in fog', { initiative: 1 }), from('Lantern Warden', null, { reaction: 1 }), from('Lantern Warden', null, { reaction: 1 })]);
    expect(lines([wren], 'initiative', true)).toEqual(['Wren: Acts first on a tie in fog, from Bog folk', 'Wren: +1 in fog, from Lantern Warden']);
    expect(lines([wren], 'reaction')).toEqual(['Wren: +1 from Lantern Warden', 'Wren: +1 from Lantern Warden']);
  });

  // Purpose: those with the very same bonus stand in one line; one whose number differs has a line of their own.
  it('puts those who share a line in it together', () => {
    const herons = (reaction: number) => [from('Bog folk', 'with herons', { reaction })];
    expect(lines([char('wren', 'Wren', 1, herons(1)), char('ash', 'Ash', 1, herons(2)), char('moss', 'Moss', 1, herons(1))], 'reaction')).toEqual(['Wren, Moss: +1 with herons, from Bog folk', 'Ash: +2 with herons, from Bog folk']);
  });

  // Purpose: who rolls initiative comes from the top rules set that says; with none, a side rolls.
  it('reads who rolls initiative from the top rules set that says', () => {
    const mode = (value: unknown) => ({ initiative: { mode: value } });
    expect(rollsInitiativeForEach([])).toBe(false);
    expect(rollsInitiativeForEach([mode('side'), mode('individual'), { initiative: {} }])).toBe(true);
    expect(rollsInitiativeForEach([mode('individual'), mode('side')])).toBe(false);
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
