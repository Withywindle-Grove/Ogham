// The one list of a character's bonuses (#2597; docs/07, "Bonuses"): what the pack's `bonuses` and its older fields say,
// one entry a situation. Every name and number is invented.
import { describe, expect, it } from 'vitest';
import { withAbilitiesInPlay } from '../library/optionGate.ts';
import { acBonusCounts } from './bonuses.ts';
import { bonusListOf, bonusProblems, type BonusesFor } from './bonusList.ts';

const listOf = (what: Partial<BonusesFor>) => bonusListOf({ race: null, klass: null, level: 3, scores: {}, picked: [], ...what });
const bogFolk = (bonuses: unknown, more: Record<string, unknown> = {}) => ({ id: 'bog-folk', name: 'Bog folk', bonuses, ...more });

describe('the bonuses a pack gives', () => {
  // Purpose: each kind of number is read with its situation, its weapons and who gives it; none is lost or guessed.
  it('reads every kind of number', () => {
    const race = bogFolk([
      { with: 'missile', attack: 1 },
      { when: 'in bright light', attack: -1 },
      { when: 'from behind', with: ['eel-knife'], attack: 3, damage: { times: 2 } },
      { when: 'with marsh traders', scores: { CHARM: 2 }, most: 16, reaction: 1 },
      { saves: { D: 4 }, vs: 'venom' },
      { saves: 1, loyalty: -1 },
      { initiative: 'winsTies', surprisedOn: 1 },
      { columnSteps: { MUS: { 'open-doors': 1 } } },
      { when: 'unarmed', damage: { dice: '3d4' } },
    ]);
    const giver = { source: 'Bog folk', from: 'kindred' };
    expect(listOf({ race })).toEqual([
      { ...giver, when: null, with: 'missile', attack: 1 },
      { ...giver, when: 'in bright light', with: null, attack: -1 },
      { ...giver, when: 'from behind', with: ['eel-knife'], attack: 3, damage: { times: 2 } },
      { ...giver, when: 'with marsh traders', with: null, scores: { by: { CHARM: 2 }, most: 16 }, reaction: 1 },
      { ...giver, when: null, with: null, saves: { bonus: { D: 4 }, vs: 'venom' } },
      { ...giver, when: null, with: null, saves: { bonus: 1, vs: null }, loyalty: -1 },
      { ...giver, when: null, with: null, initiative: 'winsTies', surprisedOn: 1 },
      { ...giver, when: null, with: null, columnSteps: { MUS: { 'open-doors': 1 } } },
      { ...giver, when: 'unarmed', with: null, damage: { dice: '3d4' } },
    ]);
  });

  // Purpose: a number by level is the row the character's level has reached, and below the first row there is none.
  it('takes a number by level at the character’s level', () => {
    const klass = { name: 'Lantern Warden', bonuses: [{ attack: { byLevel: [{ level: 2, value: 1 }, { level: 5, value: 2 }] } }] };
    const at = (level: number) => listOf({ klass, level }).map((b) => b.attack);
    expect([at(1), at(2), at(4), at(5)]).toEqual([[], [1], [1], [2]]);
  });

  // Purpose: an ability's bonus begins at the ability's own level; one with no level is there from the start.
  it('counts an ability’s bonus from the ability’s level on', () => {
    const klass = { name: 'Lantern Warden', abilities: [{ name: 'Steady hand', bonuses: [{ attack: 1 }] }, { name: 'Marsh eye', fromLevel: 4, bonuses: [{ damage: 1 }] }] };
    expect(listOf({ klass, level: 3 })).toEqual([{ source: 'Lantern Warden', from: 'class', when: null, with: null, attack: 1 }]);
    expect(listOf({ klass, level: 4 })).toHaveLength(2);
  });

  // Purpose: an ability behind an option gives its bonus only while the campaign has that option on.
  it('leaves out an ability whose option is off', () => {
    const klass = { kind: 'class', data: { name: 'Lantern Warden', abilities: [{ name: 'Old song', option: 'old-songs=on', bonuses: [{ attack: 1 }] }] } };
    const withChoice = (choice: string) => listOf({ klass: withAbilitiesInPlay([klass], { 'old-songs': choice })[0]!.data });
    expect(withChoice('off')).toEqual([]);
    expect(withChoice('on')).toHaveLength(1);
  });

  // Purpose: 0 changes no number, so it is no bonus; but a character surprised on no face at all is one.
  it('keeps a 0 only where it means never surprised', () => {
    expect(listOf({ race: bogFolk([{ attack: 0 }, { surprisedOn: 0 }]) })).toEqual([{ source: 'Bog folk', from: 'kindred', when: null, with: null, surprisedOn: 0 }]);
  });

  // Purpose: an entry with a lost situation or a wrong part would count at the wrong times, so all of it is passed over.
  it('passes over an entry the format does not allow, and keeps the ones beside it', () => {
    const race = bogFolk([{ when: ' ', attack: 2 }, { attack: 1, armourClass: 1 }, { attack: '+1' }, 'nonsense', { reaction: 1 }]);
    expect(listOf({ race })).toEqual([{ source: 'Bog folk', from: 'kindred', when: null, with: null, reaction: 1 }]);
    expect(listOf({ race: bogFolk({ attack: 1 }) })).toEqual([]);
  });
});

describe('the older fields in the same list', () => {
  // Purpose: a pack written before `bonuses` reads as it does today: armour class, saves (by the CON score too) and loyalty.
  it('reads an old pack', () => {
    const race = {
      name: 'Bog folk',
      acBonus: [{ value: 1, when: 'unarmoured' }, { value: -2, when: 'in deep water' }],
      saveBonusByCon: { saves: ['D(venom)', 'R'], byCon: [{ con: '7-14', bonus: 2 }] },
      saveBonus: { bonus: 1, vs: 'rot', saves: ['R'] },
      retainerLoyaltyBonus: 1,
    };
    const giver = { source: 'Bog folk', from: 'kindred', with: null };
    expect(listOf({ race, scores: { CON: 10 }, picked: [{ name: 'Bark hide', acBonus: 1, saveBonus: 1, retainerLoyaltyBonus: 2 }] })).toEqual([
      { ...giver, when: 'unarmoured', armourClass: 1 },
      { ...giver, when: 'in deep water', armourClass: -2 },
      { source: 'Bark hide', from: 'trait', when: null, with: null, armourClass: 1 },
      { ...giver, when: null, saves: { bonus: { D: 2 }, vs: 'venom' } },
      { ...giver, when: null, saves: { bonus: { R: 2 }, vs: null } },
      { ...giver, when: null, saves: { bonus: { R: 1 }, vs: 'rot' } },
      { ...giver, when: null, loyalty: 1 },
      { source: 'Bark hide', from: 'trait', when: null, with: null, saves: { bonus: 1, vs: null } },
      { source: 'Bark hide', from: 'trait', when: null, with: null, loyalty: 2 },
    ]);
  });

  // Purpose: an armour class bonus keeps its words about armour, so it still joins the number while they hold.
  it('keeps an armour class bonus that depends on the armour worn', () => {
    const [bonus] = listOf({ race: { name: 'Bog folk', acBonus: { value: 1, when: 'unarmoured' } } });
    const asAc = { source: bonus!.source, value: bonus!.armourClass!, when: bonus!.when };
    expect(acBonusCounts(asAc, 'none')).toBe('counts');
    expect(acBonusCounts(asAc, 'heavy')).toBe('not-now');
  });
});

describe('what the pack checker says of an entry', () => {
  // Purpose: the checker's words come from the same place as the reading, so nothing is passed over in silence.
  it('says each fault, and nothing of a good entry', () => {
    expect(bonusProblems({ when: 'in bright light', attack: -1 })).toEqual([]);
    expect(bonusProblems({ when: '', attack: 1 })).toEqual([expect.stringContaining('when "" should be the situation in words')]);
    expect(bonusProblems({ acBonus: 1 })).toEqual([expect.stringContaining('goes in acBonus'), 'names no number it changes']);
    expect(bonusProblems({ with: 'thrown', attack: 1 })).toEqual([expect.stringContaining('with "thrown" should be')]);
    expect(bonusProblems({ with: 'melee', attack: 1, reaction: 1 })).toEqual([expect.stringContaining('put reaction in an entry of its own')]);
    expect(bonusProblems({ attack: 1, most: 16 })).toEqual([expect.stringContaining('most should be')]);
    expect(bonusProblems({ attack: 1, vs: 'venom' })).toEqual([expect.stringContaining('vs should be')]);
  });
});
