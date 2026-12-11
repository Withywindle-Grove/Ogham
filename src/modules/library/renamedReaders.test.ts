// KG-8 (#967; spec keep-pack-gaps, "#905's left-over lines and the 18 readers"; arch2-7): the readers that found an
// entry by `packEntryId ===` and now go through the rename lookup (`entryByRef`, `ofKindByRef`, `idsOfEntry`, stack.ts).
// Each test gives a pack whose entry was renamed through `replaces` and names it by its old id, and checks the reader
// finds it, as a person would see it (the words, the rule, the answer). Invented entries only. #417's own case (two
// packs carrying the same item and the same `replaces`) is here too. The pack import's map words, the encounter card's
// stat block and guided creation's Open classes have their tests beside their screens (packImport.test.ts,
// encounterWaiting.test.tsx, basicOnlyClasses.test.tsx); the GM's place page entry (#534) in renamedPlaces.test.ts.
import { describe, expect, it } from 'vitest';
import type { AdjustmentRule } from '../characters/creationRules.ts';
import { canLower } from '../characters/creationSteps.ts';
import { weaponDamageRule } from '../characters/weaponDamage.ts';
import { proficiencyFor, weaponApprovals, weaponPenalty } from '../characters/weaponSkills.ts';
import { personHolds, personOf, type HoldsEntry } from '../expedition/personHolds.ts';
import { resolveRules } from './options.ts';
import { listOf, PICK_KEY } from './campaignAllowed.ts';
import { choiceWords } from './settingChoices.ts';

/** "Blade dice", renamed from `old-blades`: its choice "one" is "One die for all" ("One die" for short). */
const blades = {
  kind: 'option',
  packEntryId: 'mire-blades',
  name: 'Blade dice',
  data: { id: 'mire-blades', replaces: ['old-blades'], default: 'own', choices: [{ id: 'one', name: 'One die for all', short: 'One die' }, { id: 'own', name: 'Each its own' }] },
};

describe('an option named by its old id', () => {
  // Purpose: the weapon damage rule set by an option under its old id names the choice, not the old id.
  it.fails('names the choice behind the weapon damage rule', () => {
    const set = { id: 'mire-rules', attack: { byOption: { 'old-blades=one': { weaponDamage: 'd4' } } } };
    const choices = { 'old-blades': 'one' };
    const entries = [{ kind: 'rulesSet', packEntryId: 'mire-rules', name: 'Mire rules', data: set }, blades];
    expect(weaponDamageRule([resolveRules(set, choices)], entries, choices)).toEqual({ dice: 'd4', reason: 'One die for all' });
  });

  // Purpose: a choice spec naming the option by its old id reads as the choice's words.
  it.fails('reads a choice spec in the choice’s words', () => {
    expect(choiceWords([blades], 'old-blades=one')).toBe('One die');
  });
});

describe('a class named by its old id', () => {
  /** The Lantern Warden, renamed from `old-warden`, in the "Callings" list. */
  const warden = { kind: 'class', packEntryId: 'lantern-warden', name: 'Lantern Warden', data: { id: 'lantern-warden', replaces: ['old-warden'], group: 'callings' } };

  // Purpose: a pick switched in under the class's old id is listed in the class's list (56-4's "in Callings").
  it.fails('finds the list a pick switched in under the old id sits in', () => {
    const pack = { parts: [], groups: [{ id: 'callings', name: 'Callings', mode: 'pickMany' as const }] } as unknown as Parameters<typeof listOf>[1];
    expect(listOf(`${PICK_KEY}old-warden`, pack, [warden])).toBe('Callings');
  });

  // Purpose: a setting's class exception written for the class's old id still keeps that score from being lowered.
  it.fails('keeps a class exception written under the old id', () => {
    const rule: AdjustmentRule = { lowerBy: 2, raiseBy: 1, lowerable: 'nonPrime', raise: 'prime', floor: 7, cap: null, classExceptions: [{ classId: 'old-warden', cannotLower: ['WIT'] }], note: '' } as AdjustmentRule;
    expect(canLower(rule, 'WIT', 16, warden, (key) => key)).toEqual({ ok: false, why: "WIT can't be lowered as a Lantern Warden.", never: true });
  });
});

describe('a weapon named by its old id', () => {
  const rules = {
    weaponProficiency: {
      option: 'weapon-skills',
      byCategory: { martial: { start: 3, gainEvery: 3, penalty: -2 } },
      specialisation: { option: 'specialise', categories: ['martial'], cost: 2, bonus: { attack: 1, damage: 2 } },
      restrictedWeapons: { option: 'restricted', note: 'Usable with the penalty.' },
    },
  };
  const fighter = { weaponProficiencyCategory: 'martial', weaponsAllowed: { mode: 'tags', allowTags: ['Melee'] } };
  const on = { 'weapon-skills': 'on', specialise: 'on', restricted: 'on' };
  const spear = { packEntryId: 'reed-spear', name: 'Reed spear', data: { replaces: ['old-spear'], weapon: { damage: 'd6' }, weaponTags: ['Melee'], category: 'polearms' } };
  const sling = { packEntryId: 'bog-sling', name: 'Bog sling', data: { replaces: ['old-sling'], weapon: { damage: 'd4' }, weaponTags: ['Missile'], category: 'missiles' } };

  // Purpose: a weapon skill picked (and specialised) under the weapon's old id still counts: the bonus, no penalty.
  it.fails('counts a skill picked under the old id', () => {
    const p = proficiencyFor([rules], fighter, on);
    expect(weaponPenalty([{ itemId: 'old-spear', specialised: true }], spear, fighter, p)).toEqual([{ attack: 1, damage: 2, source: 'specialised', label: 'Specialised' }]);
  });

  // Purpose: a restricted weapon picked under its old id still goes to the GM for approval, named, under the id picked.
  it.fails('flags a restricted weapon picked under the old id for the GM', () => {
    expect(weaponApprovals([{ itemId: 'old-sling' }], [sling], { restricted: { note: 'Usable with the penalty.' } })).toEqual([
      { step: 'weaponSkills', entryId: 'old-sling', name: 'Bog sling', requirement: 'Usable with the penalty.' },
    ]);
  });
});

describe('what a person carries, through a rename (#417)', () => {
  const lamp = (packId: string): HoldsEntry => ({ packId, kind: 'item', packEntryId: 'eel-lamp', name: 'Eel lamp', data: { id: 'eel-lamp', replaces: ['old-lamp'] }, entryId: `lib-${packId}-eel-lamp` });
  const keeper = (packId: string, holds: unknown[] = []): HoldsEntry => ({ packId, kind: 'npc', packEntryId: 'weir-keeper', name: 'The weir keeper', data: { id: 'weir-keeper', replaces: ['old-keeper'], holds }, entryId: `lib-${packId}-weir-keeper` });

  // Purpose (#417): a held line naming an item's old id finds the item when two packs carry it with the same
  // `replaces` (a later pack taking it over): the first pack in the order gives it, and nothing reads as missing.
  it.fails('finds an item two packs carry under the old id', () => {
    const her = keeper('pack-weir', [{ itemRef: 'fen:old-lamp', qty: 2 }]);
    const held = personHolds(her, [her, lamp('pack-fen'), lamp('pack-mire')], ['pack-fen', 'pack-mire', 'pack-weir']);
    expect(held?.missing).toBe(0);
    expect(held?.things.map((t) => [t.name, t.qty, t.libraryEntryId, t.itemId])).toEqual([['Eel lamp', 2, 'lib-pack-fen-eel-lamp', 'old-lamp']]);
  });

  // Purpose: a place's piece naming a person by her old id finds her, the place's own pack's copy first.
  it.fails('finds the person a piece names by her old id', () => {
    const entries = [keeper('pack-fen'), keeper('pack-weir')];
    expect(personOf(entries, 'old-keeper', ['pack-fen', 'pack-weir'], 'pack-weir')?.entryId).toBe('lib-pack-weir-weir-keeper');
    expect(personOf(entries, 'old-keeper', ['pack-fen', 'pack-weir'], null)?.entryId).toBe('lib-pack-fen-weir-keeper');
    expect(personOf(entries, 'lost-keeper', ['pack-fen', 'pack-weir'], null)).toBeNull();
  });
});
