// Gear in hand, and a magic twin follows its base, in the equip check (pp-5, pp-6; ticket #621; a weapon category is
// an id holding "weapon", pp-22). Invented setting throughout (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { Value } from '../library/expression.ts';
import { allowedByRule, allows, classAllowsWeapon, equipBlocks, isListedWeapon, isWeaponCategory, weaponRuleFor } from './equipWarnings.ts';

const warden = { id: 'lantern-warden', name: 'Lantern Warden', weaponProficiencyCategory: 'martial', weaponsAllowed: { mode: 'list', ids: ['knife'] } };
const torch = { id: 'pitch-torch', name: 'Pitch torch', category: 'gear', slot: 'hand', hands: 1, weapon: { damage: '1d4' }, weaponTags: ['Melee'] };
const oil = { id: 'lamp-oil', name: 'Lamp oil', category: 'gear', slot: 'hand', weapon: { damage: '1d8' }, weaponTags: ['Missile', 'Splash'] };
const knife = { id: 'knife', name: 'Knife', category: 'weapon', slot: 'hand', hands: 1, weapon: { damage: '1d4' }, weaponTags: ['Melee'] };
const greatPike = { id: 'great-pike', name: 'Great pike', category: 'weapon', slot: 'hand', hands: 2, weapon: { damage: '1d10' }, weaponTags: ['Melee', 'large'] };
const marshBow = { id: 'marsh-bow', name: 'Marsh bow', category: 'weapon', slot: 'hand', hands: 2, weapon: { damage: '1d6' }, weaponTags: ['Reed-bow', 'Missile'] };
/** A magic twin of a base: its own id, category and tags, and the base the caller adds (asItem). */
const twin = (id: string, name: string, base: { id: string } | null, tags: string[] = ['Melee']): Value => ({
  id, name, category: 'magic-weapon', slot: 'hand', baseId: base?.id ?? 'lost-base', weapon: { damage: '1d6' }, weaponTags: tags, ...(base ? { base: base as Value } : {}),
});

describe('what a weapon category is (pp-22)', () => {
  // Purpose: a category whose id holds the word "weapon" is a weapon category, whatever its case; one that only
  // contains the letters in another word, or names gear, is not.
  it('reads "weapon" in the id as a word', () => {
    for (const id of ['weapon', 'weapons', 'magic-weapon', 'Weapon', 'weapon-exotic']) expect(isWeaponCategory(id)).toBe(true);
    for (const id of ['gear', 'light', 'holy', 'weaponsmith', '', undefined, 7]) expect(isWeaponCategory(id)).toBe(false);
  });
});

describe('gear is not a weapon (pp-5)', () => {
  // Purpose: a torch or a flask of oil carrying a weapon block and weapon tags goes in hand for a class whose list
  // lacks it, because its category holds no "weapon", and the Pack row gives it no "By the … rule" note.
  it("gear with a weapon block or weapon tags is never refused by the class's list", () => {
    expect(isListedWeapon(torch)).toBe(false);
    expect(equipBlocks({ class: warden }, torch)).toEqual([]);
    expect(equipBlocks({ class: warden }, oil)).toEqual([]);
    expect(allowedByRule({ class: warden }, torch, [{ category: 'Melee', classCategories: ['martial'] }])).toBeNull();
  });

  // Purpose (#621 ⚑1, ruled "Drop it"): gear such as a torch never carries the Attack sheet's "Not your class's
  // weapon" row: the class's verdict allows it, as the equip check does; a weapon the list lacks is still refused.
  it("gear never carries the Attack sheet's \"Not your class's weapon\" row", () => {
    expect(classAllowsWeapon({ class: warden }, torch)).toBe(true);
    expect(classAllowsWeapon({ class: warden }, oil)).toBe(true);
    expect(classAllowsWeapon({ class: warden }, { ...greatPike, category: 'weapons' })).toBe(false);
  });

  // Purpose: an item in a weapon category is checked against the list as before; weapon tags alone, with no weapon
  // category, never make it one; ammunition stays excused.
  it('a weapon category is checked; tags alone are not; ammunition stays excused', () => {
    expect(equipBlocks({ class: warden }, { ...greatPike, category: 'weapons' })).toEqual(["Lantern Warden can't use Great pike."]);
    expect(equipBlocks({ class: warden }, { ...greatPike, category: 'gear' })).toEqual([]);
    expect(equipBlocks({ class: warden }, { id: 'great-pike', name: 'Great pike', slot: 'hand', weaponTags: ['Melee'] })).toEqual([]);
    expect(equipBlocks({ class: warden }, { id: 'reed-arrows', name: 'Reed arrows', category: 'ammunition', weapon: { magicBonus: 1 } })).toEqual([]);
  });
});

describe('a magic twin follows its base (pp-6)', () => {
  const moonKnife = twin('moon-knife', 'Moon knife', knife, ['Melee', 'Silver']);
  const brightPike = twin('bright-pike', 'Bright pike', greatPike);

  // Purpose (eq-1): a twin passes a class list that names only its base, and a list's optional ids reach it too; a
  // list naming neither refuses it.
  it("passes the class's list where its base passes", () => {
    expect(equipBlocks({ class: warden }, moonKnife)).toEqual([]);
    expect(classAllowsWeapon({ class: warden }, moonKnife)).toBe(true);
    expect(equipBlocks({ class: { ...warden, weaponsAllowed: { mode: 'list', ids: [], optional: { ids: ['knife'], option: 'fen-knives' } } } }, moonKnife)).toEqual([]);
    expect(equipBlocks({ class: warden }, brightPike)).toEqual(["Lantern Warden can't use Bright pike."]);
  });

  // Purpose (eq-2): a twin is refused where the kindred's limit refuses its base, by exclusion or by tags, as the
  // ordinary one is.
  it("is refused where the kindred's limit refuses its base", () => {
    const pikeWarden = { ...warden, weaponsAllowed: { mode: 'any' } };
    const byExclusion = { name: 'Mire-kin', weaponsAllowed: { mode: 'any', exclude: ['great-pike'], note: 'Small: no great pikes.' } };
    const byTags = { name: 'Reed-kin', weaponsAllowed: { mode: 'tags', allowTags: ['small', 'medium'] } };
    expect(equipBlocks({ class: pikeWarden, race: byExclusion }, brightPike)).toEqual(["Mire-kin can't use Bright pike. Small: no great pikes."]);
    expect(equipBlocks({ class: pikeWarden, race: byTags }, brightPike)).toEqual(["Reed-kin can't use Bright pike."]);
    expect(equipBlocks({ class: pikeWarden, race: byExclusion }, moonKnife)).toEqual([]);
  });

  // Purpose (eq-7): a weapon rule for the base's category reaches the twin, whose own category and tags don't name it;
  // the twin's own tags are added to its base's, so a rule for its own tag reaches it too, and the base's tags stay.
  it("a weapon rule for the base's category reaches it, and its own tags are added", () => {
    const mistBow = twin('bow-of-mist', 'Bow of mist', marshBow, ['Missile', 'Mist']);
    expect(weaponRuleFor([{ category: 'Reed-bow', classCategories: ['martial'] }], mistBow)?.category).toBe('Reed-bow');
    expect(weaponRuleFor([{ category: 'Mist', classCategories: ['martial'] }], mistBow)?.category).toBe('Mist');
    expect(weaponRuleFor([{ category: 'weapon', classCategories: ['martial'] }], mistBow)?.category).toBe('weapon');
    expect(equipBlocks({ class: warden }, mistBow, [{ category: 'Reed-bow', classCategories: ['martial'] }])).toEqual([]);
    expect(allows({ mode: 'tags', allowTags: ['reed-bow'] }, mistBow)).toBe(true);
  });

  // Purpose (as built, ⚑ 2 of #621): a class whose list excludes the base refuses the twin too, read through its base
  // as the kindred's limit is.
  it("is refused where the class's exclude names its base", () => {
    const noPikes = { ...warden, weaponsAllowed: { mode: 'any', exclude: ['great-pike'] } };
    expect(equipBlocks({ class: noPikes }, brightPike)).toEqual(["Lantern Warden can't use Bright pike."]);
    expect(equipBlocks({ class: noPikes }, moonKnife)).toEqual([]);
  });

  // Purpose: the gate reads the base's category: magic arrows filed as "magic-weapon" whose base is ammunition stay
  // excused as ammunition; a twin filed outside a weapon category whose base is a weapon is checked as a weapon.
  it("reads the base's category, not the twin's own", () => {
    const reedArrows = { id: 'reed-arrows', name: 'Reed arrows', category: 'ammo', weapon: { damage: '1d6' }, weaponTags: ['Missile'] };
    const emberArrows: Value = { id: 'ember-arrows', name: 'Ember arrows', category: 'magic-weapon', baseId: 'reed-arrows', weapon: { magicBonus: 1 }, weaponTags: ['Missile'], base: reedArrows };
    expect(equipBlocks({ class: warden }, emberArrows)).toEqual([]);
    const oddPike: Value = { ...(brightPike as Record<string, Value>), category: 'magic-misc' };
    expect(equipBlocks({ class: warden }, oddPike)).toEqual(["Lantern Warden can't use Bright pike."]);
  });

  // Purpose: a base the setting lacks leaves the twin read on its own: its own id, category and tags.
  it('a base the setting lacks: the item is read on its own', () => {
    const lost = twin('lost-blade', 'Lost blade', null);
    expect(equipBlocks({ class: warden }, lost)).toEqual(["Lantern Warden can't use Lost blade."]);
    expect(equipBlocks({ class: { ...warden, weaponsAllowed: { mode: 'list', ids: ['lost-blade'] } } }, lost)).toEqual([]);
  });
});
