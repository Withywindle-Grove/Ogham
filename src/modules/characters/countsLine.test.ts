// A trait's Counts line (pp-14, ticket #627; frames 64-A3 and 64-A6 of december/64, approved 2026-12-05). Seam 2, the
// pure part. Purposes, in plain words:
//   1. A trait that counts nothing has no Counts line.
//   2. Each figure a trait counts is one sentence, in the figures' order, with where it shows: an armour class bonus
//      that always holds; one with a `when` the app holds at times, shown on the Armour class tile; one about armour.
//   3. A save bonus names its saves by the setting's names: every save, one save, a condition shown on its tile.
//   4. An experience bonus is written "+10%" (C1), and a bonus to retainers' loyalty is said (pp-23, until M9).
//   5. Temporary hit points by level name the row for the character's level ("2d4, until you rest"); none reached, none
//      said; a plain grant and a formula of the level are said too.
// Every name and number is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { countsHeading, countsSentences, tempHpAtLevel } from './countsLine.ts';

const ctx = { level: 5, saveName: (key: string) => ({ doom: 'Doom', fever: 'Fever', mire: 'Mire' })[key] ?? key };
const byLevel = { byLevel: [{ level: 1, dice: '1d4' }, { level: 5, dice: '2d4' }, { level: 9, dice: '3d4' }], duration: 'until rest' };

describe('the Counts line', () => {
  // Purpose 1.
  it('is not drawn for a trait that counts nothing', () => {
    expect(countsSentences({}, ctx)).toEqual([]);
    expect(countsHeading({ acBonus: 0, xpBonus: 0, retainerLoyaltyBonus: 0 }, ctx)).toEqual([]);
  });

  // Purpose 2.
  it('says an armour class bonus, and where one held at times shows', () => {
    expect(countsSentences({ acBonus: 1 }, ctx)).toEqual(['+1 to armour class.']);
    expect(countsSentences({ acBonus: { value: 1, when: 'in the dark' } }, ctx)).toEqual(['+1 to armour class, in the dark only (shown on your Armour class tile).']);
    expect(countsSentences({ acBonus: { value: 2, when: 'unarmoured or light armour' } }, ctx)).toEqual(['+2 to armour class, unarmoured or light armour only.']);
    expect(countsSentences({ acBonus: -1 }, ctx)).toEqual(['−1 to armour class.']);
    // A list (#2583): a sentence for each part.
    expect(countsSentences({ acBonus: [1, { value: -2, when: 'in deep water' }] }, ctx)).toEqual(['+1 to armour class.', '−2 to armour class, in deep water only (shown on your Armour class tile).']);
  });

  // Purpose 3.
  it('names the saves a save bonus reaches, by the setting’s names', () => {
    expect(countsSentences({ saveBonus: 1 }, ctx)).toEqual(['+1 to every save.']);
    expect(countsSentences({ saveBonus: { bonus: 1, saves: ['fever'] } }, ctx)).toEqual(['+1 to your Fever save.']);
    expect(countsSentences({ saveBonus: { bonus: 1, saves: ['doom', 'fever', 'mire'] } }, ctx)).toEqual(['+1 to your Doom, Fever and Mire saves.']);
    expect(countsSentences({ saveBonus: { bonus: 2, vs: 'rot', saves: ['doom'] } }, ctx)).toEqual(['+2 to your Doom save, vs rot only (tap your Doom tile to see it).']);
    // Two named saves: their own tiles, never any tile, as another save's pop-up doesn't say it.
    expect(countsSentences({ saveBonus: { bonus: 2, vs: 'rot', saves: ['doom', 'fever'] } }, ctx)).toEqual(['+2 to your Doom and Fever saves, vs rot only (tap one of those tiles to see it).']);
    expect(countsSentences({ saveBonus: [{ bonus: 2, vs: 'venom' },{ bonus: 1, vs: 'all other' }] }, ctx)).toEqual([
      '+2 to every save, vs venom only (tap a save tile to see it).',
      '+1 to every save otherwise.',
    ]);
  });

  // Purposes 2 and 4: 64-A3's three figures, in one line.
  it('says experience and retainers’ loyalty after armour class, as one line', () => {
    expect(countsHeading({ acBonus: { value: 1, when: 'in the dark' }, xpBonus: 10, retainerLoyaltyBonus: 1 }, ctx)).toEqual([
      { label: 'Counts', text: '+1 to armour class, in the dark only (shown on your Armour class tile). +10% to experience (in your Experience bonus). +1 to your retainers’ loyalty.' },
    ]);
    expect(countsSentences({ retainerLoyaltyBonus: -1 }, ctx)).toEqual(['−1 to your retainers’ loyalty.']);
  });

  // Purpose 5: 64-A6.
  it('names the temporary hit points for the character’s level', () => {
    expect(countsSentences({ acBonus: 1, grantsTempHp: byLevel }, ctx)).toEqual(['+1 to armour class.', 'Temporary hit points at your level (5): 2d4, until you rest.']);
    expect(countsSentences({ grantsTempHp: byLevel }, { level: 12 })).toEqual(['Temporary hit points at your level (12): 3d4, until you rest.']);
    expect(countsSentences({ grantsTempHp: { byLevel: [{ level: 3, dice: '1d6' }], duration: 'until rest' } }, { level: 2 })).toEqual([]);
    expect(countsSentences({ grantsTempHp: { dice: '1d6', duration: '6 turns' } }, ctx)).toEqual(['Temporary hit points: 1d6, for 6 turns.']);
    expect(countsSentences({ grantsTempHp: { formula: 'level', duration: 'until the next rest' } }, ctx)).toEqual(['Temporary hit points: 5, until you rest.']);
    expect(countsSentences({ grantsTempHp: 3 }, ctx)).toEqual([]);
  });
});

describe('a grant’s temporary hit points at a level (ZS-T11)', () => {
  // Purpose 5: the row with the highest level reached, whatever the pack's order.
  it('takes the highest row reached, in any order', () => {
    expect(tempHpAtLevel({ byLevel: [{ level: 5, dice: '2d4' }, { level: 1, dice: '1d4' }], duration: '1 turn' }, 4)).toEqual({ amount: '1d4', duration: '1 turn', byLevel: true });
    expect(tempHpAtLevel(byLevel, 0)).toBeNull();
    expect(tempHpAtLevel({ duration: 'until rest' }, 5)).toBeNull();
    expect(tempHpAtLevel(null, 5)).toBeNull();
  });
});
