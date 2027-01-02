// The pack's roll on an ability (plf-5, G-236; ticket #251): `roll: { die, target, rollMode?, when? }`, one fixed chance
// in a skill's shape. Every name is invented.
import { describe, expect, it } from 'vitest';
import { abilityRollChance, abilityRollOf, abilityRollProblems } from './abilityRoll.ts';

describe("an ability's roll (plf-5)", () => {
  // Purpose: a roll in a skill's shape is kept as given: a d6 or a percentage, a whole target, either roll mode.
  it('keeps a good roll', () => {
    expect(abilityRollOf({ die: 'd6', target: 2 })).toEqual({ die: 'd6', target: 2 });
    expect(abilityRollOf({ die: '%', target: 35 })).toEqual({ die: '%', target: 35 });
    expect(abilityRollOf({ die: 'd6', target: 5, rollMode: 'equal-or-over' })).toEqual({ die: 'd6', target: 5, rollMode: 'equal-or-over' });
    expect(abilityRollOf({ die: 'd6', target: 6, rollMode: 'x-in-6' })).toEqual({ die: 'd6', target: 6, rollMode: 'x-in-6' });
    expect(abilityRollOf({ die: '%', target: 100 })).toEqual({ die: '%', target: 100 });
  });

  // Purpose: a roll the app can't read is passed over (null), never guessed: another die, a target that isn't a whole
  // number on the die, an unknown roll mode, or not a roll at all.
  it('passes over a roll it cannot read', () => {
    for (const bad of [
      { die: 'd8', target: 2 },
      { die: 'd6', target: 0 },
      { die: 'd6', target: 7 },
      { die: 'd6', target: 2.5 },
      { die: 'd6', target: '2' },
      { die: '%', target: 101 },
      { die: '%' },
      { die: 'd6', target: 2, rollMode: 'under' },
      'd6',
      null,
      [],
    ]) {
      expect(abilityRollOf(bad)).toBeNull();
    }
    expect(abilityRollOf(undefined)).toBeNull();
  });

  // Purpose: what's wrong with a roll is said in words, one line each, for the pack checker; a good roll has none.
  it('says what is wrong with a malformed roll', () => {
    expect(abilityRollProblems({ die: 'd6', target: 2 })).toEqual([]);
    expect(abilityRollProblems({ die: 'd8', target: 9, rollMode: 'under' })).toEqual([
      'die "d8" should be "d6" or "%"',
      'rollMode "under" should be "x-in-6" or "equal-or-over"',
    ]);
    expect(abilityRollProblems({ die: 'd6', target: 7 })).toEqual(['target 7 should be a whole number from 1 to 6']);
    expect(abilityRollProblems({ die: '%', target: 0 })).toEqual(['target 0 should be a whole number from 1 to 100']);
    expect(abilityRollProblems({ die: 'd6' })).toEqual(['target (none) should be a whole number from 1 to 6']);
    expect(abilityRollProblems('2-in-6')).toEqual(['should be { "die": "d6" | "%", "target": <a whole number>, "rollMode"?: "x-in-6" | "equal-or-over", "when"?: "<the situation>" }']);
  });

  // Purpose: a roll that holds in one situation keeps its words, tidied (#2555); one whose `when` has no words is
  // passed over whole, so its number is never shown as always true, and the checker names it. A link in the words is read
  // as its words, since the situation is drawn as plain text.
  it('keeps the situation a roll holds in, and refuses one with no words', () => {
    expect(abilityRollOf({ die: 'd6', target: 3, when: ' wading ' })).toEqual({ die: 'd6', target: 3, when: 'wading' });
    expect(abilityRollOf({ die: 'd6', target: 3, when: 'in [[rule:tall-reeds|tall reeds]]' })?.when).toBe('in tall reeds');
    expect(abilityRollProblems({ die: 'd6', target: 3, when: 'wading' })).toEqual([]);
    for (const when of ['', '  ', '[[mark:b| ]]', 4, null, ['wading']]) {
      expect(abilityRollOf({ die: 'd6', target: 3, when })).toBeNull();
      expect(abilityRollProblems({ die: 'd6', target: 3, when })).toEqual([`when ${JSON.stringify(when)} should be the situation in words ("wading"); leave it out for a chance that always holds`]);
    }
  });

  // Purpose: a roll's chance of success as whole faces of whole sides, as a skill's would be ("5+ on d6" is 2 of 6).
  it('gives the chance a roll offers', () => {
    expect(abilityRollChance({ die: 'd6', target: 2 })).toEqual({ hits: 2, sides: 6 });
    expect(abilityRollChance({ die: 'd6', target: 5, rollMode: 'equal-or-over' })).toEqual({ hits: 2, sides: 6 });
    expect(abilityRollChance({ die: '%', target: 35 })).toEqual({ hits: 35, sides: 100 });
    expect(abilityRollChance({ die: '%', target: 91, rollMode: 'equal-or-over' })).toEqual({ hits: 10, sides: 100 });
  });
});
