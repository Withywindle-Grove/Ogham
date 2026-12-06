// The Actions sheet's two Modifier lines (enc-7; SB-6, ruled at sitting B, 2026-12-05; page 65, 65-6 A and B), in
// words. Invented names and numbers only.
import { describe, expect, it } from 'vitest';
import type { Filled } from '../library/fills.ts';
import { reactionModifierLines, reactionModifierOf } from './encounterModifiers.ts';

const char = (id: string, name: string, charm: number | null) => ({ id, name, filled: (charm === null ? {} : { 'abilityModifiers.CHARM': { parley: charm, followers: 4 } }) as Filled });
const WREN = char('wren', 'Wren', 1);
const ASH = char('ash', 'Ash', 2);
const MOSS = char('moss', 'Moss', 2);
const words = (lines: { value: string; who: string }[]) => lines.map((l) => `${l.value} | ${l.who}`);

describe('The reaction modifier lines', () => {
  // Purpose: a character's modifier is read from the column the pack names, in whichever score's row carries it.
  it('reads the named column from a score row, and none where no row carries it', () => {
    expect(reactionModifierOf(WREN.filled, 'parley')).toBe(1);
    expect(reactionModifierOf(WREN.filled, 'loyalty')).toBeNull();
    expect(reactionModifierOf({}, 'parley')).toBeNull();
  });

  // Purpose (65-6 A): the caller and the party's highest are two characters: two lines, value then who.
  it('gives the caller and the party’s highest as two lines', () => {
    expect(words(reactionModifierLines([WREN, ASH], 'wren', 'parley'))).toEqual(['+1 | Wren (the caller)', '+2 | Ash (the party’s highest)']);
  });

  // Purpose (spec EN3): one line when the caller is the party's highest alone.
  it('gives one line when the caller is the highest', () => {
    expect(words(reactionModifierLines([WREN, ASH], 'ash', 'parley'))).toEqual(['+2 | Ash (the caller, and the party’s highest)']);
  });

  // Purpose (65-6 B): no caller reads "— · No caller"; two sharing the highest are both named.
  it('says No caller, and names every character sharing the highest', () => {
    expect(words(reactionModifierLines([WREN, ASH, MOSS], null, 'parley'))).toEqual(['— | No caller', '+2 | Ash, Moss (the party’s highest)']);
  });

  // Purpose: a negative modifier keeps its sign; a caller whose row lacks the column reads a dash; nobody with one gives no highest line.
  it('signs a negative, dashes a caller with none, and leaves out a highest no one has', () => {
    expect(words(reactionModifierLines([char('wren', 'Wren', -1)], 'wren', 'parley'))).toEqual(['−1 | Wren (the caller, and the party’s highest)']);
    expect(words(reactionModifierLines([char('wren', 'Wren', null), ASH], 'wren', 'parley'))).toEqual(['— | Wren (the caller)', '+2 | Ash (the party’s highest)']);
    expect(words(reactionModifierLines([char('wren', 'Wren', null)], null, 'parley'))).toEqual(['— | No caller']);
  });
});
