// An attack of the body (#2601; docs/07, "Attacks of the body"): what the pack's `attacks` say, read as a weapon that
// nobody carries. Every name and number is invented.
import { describe, expect, it } from 'vitest';
import { asWeapon, bodyAttackProblems, bodyAttacksOf } from './bodyAttacks.ts';
import { traitListsOf } from './traitLists.ts';

const fists = { id: 'stone-fists', name: 'Stone fists', damage: '1d4', kind: 'melee' };
const all = (what: Partial<Parameters<typeof bodyAttacksOf>[0]>) => bodyAttacksOf({ race: null, klass: null, level: 3, picked: [], ...what });

describe('the attacks of the body a pack gives', () => {
  // Purpose: the kindred's come first, then the class's, then a picked trait's, each with who gives it.
  it('reads them from the kindred, the class and a trait, in that order', () => {
    const picked = [{ id: 'eel-breath', name: 'Eel breath', attacks: [{ ...fists, id: 'eel-breath', name: 'Eel breath', kind: 'missile' }] }] as never;
    const found = all({ race: { attacks: [fists] }, klass: { attacks: [{ ...fists, id: 'kick', name: 'Kick' }] }, picked });
    expect(found.map((a) => [a.id, a.from, a.kind])).toEqual([['stone-fists', 'kindred', 'melee'], ['kick', 'class', 'melee'], ['eel-breath', 'trait', 'missile']]);
  });

  // Purpose: damage by level is the row the character has reached; before the first row there is no attack yet.
  it('takes the damage of the level, and waits for the first row', () => {
    const klass = { attacks: [{ ...fists, damage: { byLevel: [{ level: 2, value: '1d4' }, { level: 5, value: '1d6+1' }] } }] };
    expect([1, 2, 4, 5].map((level) => all({ klass, level }).map((a) => a.damage))).toEqual([[], ['1d4'], ['1d4'], ['1d6+1']]);
  });

  // Purpose: an ability gives its attack from its own level on, and its words go with it for the pop-up.
  it('reads an ability’s from the ability’s level on, with its words', () => {
    const hands = { name: 'Hands of stone', fromLevel: 4, note: 'Your fists are stone.', attacks: [fists] };
    expect(all({ klass: { abilities: [hands] }, level: 3 })).toEqual([]);
    expect(all({ klass: { abilities: [hands] }, level: 4 })[0]?.ability).toBe(hands);
  });

  // Purpose: a better version of one attack from a second giver replaces it, so no row stands twice.
  it('shows one id once, the later giver’s', () => {
    const found = all({ race: { attacks: [fists, { ...fists, id: 'tail', name: 'Tail' }] }, klass: { attacks: [{ ...fists, damage: '1d8' }] } });
    expect(found.map((a) => [a.id, a.damage])).toEqual([['stone-fists', '1d8'], ['tail', '1d4']]);
  });

  // Purpose: an entry the format does not allow is passed over whole; the checker says each fault in words.
  it('passes over what the format does not allow, and says why', () => {
    const range = { unit: 'paces', bands: [{ name: 'Short', upTo: 10, toHit: 1 }] };
    expect(bodyAttackProblems({ ...fists, range })).toEqual([]);
    for (const [bad, said] of [
      [{ ...fists, id: ' ' }, /has no id/],
      [{ ...fists, damage: 4 }, /damage 4 should be dice/],
      [{ ...fists, damage: { byLevel: [] } }, /should be dice/],
      [{ ...fists, kind: 'thrown' }, /kind "thrown"/],
      [{ ...fists, range: 'far' }, /range should be a weapon's/],
      [{ ...fists, hands: 2 }, /"hands" isn't a part/],
      ['stone fists', /should be \{/],
    ] as const) {
      expect(bodyAttackProblems(bad)).toEqual([expect.stringMatching(said)]);
      expect(all({ race: { attacks: [bad] } })).toEqual([]);
    }
  });

  // Purpose: a trait list's entry and its ability keep their attacks when the app reads the list.
  it('is kept by a trait list’s entry and its ability', () => {
    const entries = [{ id: 'bark-hide', name: 'Bark hide', attacks: [fists], abilities: [{ name: 'Slam', attacks: [fists] }] }];
    const [list] = traitListsOf([{ kind: 'traitList', packEntryId: 'gifts', name: 'Gifts', data: { entries } }] as never);
    expect(list!.entries[0]).toMatchObject({ attacks: [fists], abilities: [{ name: 'Slam', attacks: [fists] }] });
  });

  // Purpose: the weapon figures take it as a melee or a missile weapon by its tag, and know it is no item.
  it('reads as a weapon of its kind', () => {
    expect(asWeapon(all({ race: { attacks: [fists] } })[0]!)).toEqual({ id: 'stone-fists', name: 'Stone fists', bodyAttack: true, weaponTags: ['melee'], weapon: { damage: '1d4' } });
  });
});
