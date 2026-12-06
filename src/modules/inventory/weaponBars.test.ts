// A weapon rule that bars (pp-11, ruled 2026-12-05 at sitting A, ⚑ 1: docs/design/rulings/player-pack-loop-a-2026-12-05.md):
// `bars: { classCategories?, classes?, races? }` on a `weaponRules` entry keeps those classes, class categories and
// kindreds from a weapon of its category, read before any allow; a class on `exceptClasses` is out of the rule and its
// bar. Invented setting throughout (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { Value } from '../library/expression.ts';
import { allowedByRule, classAllowsWeapon, equipBlocks, equipBlocksApart, weaponRulesOf } from './equipWarnings.ts';

const handCannon = { id: 'reed-hand-cannon', name: 'Reed hand-cannon', category: 'weapon', slot: 'hand', hands: 2, weaponTags: ['Hand-cannon', 'Missile'], weapon: { damage: '1d8' } };
const eelKnife = { id: 'eel-knife', name: 'Eel knife', category: 'weapon', slot: 'hand', hands: 1, weaponTags: ['Melee'], weapon: { damage: '1d4' } };

const rules: Value = [
  {
    category: 'Hand-cannon',
    classCategories: ['martial', 'lettered'],
    exceptClasses: ['bog-knight'],
    bars: { classCategories: ['lettered'], classes: ['lantern-warden'], races: ['reed-folk'] },
    note: 'Too loud for the lettered.',
  },
];
// Its own list names the hand-cannon by id, and its category is one the rule allows: the bar still wins.
const scribe: Value = { id: 'fen-scribe', name: 'Fen scribe', weaponProficiencyCategory: 'lettered', weaponsAllowed: { mode: 'list', ids: ['eel-knife', 'reed-hand-cannon'] } };
const warden: Value = { id: 'lantern-warden', name: 'Lantern Warden', weaponProficiencyCategory: 'martial', weaponsAllowed: { mode: 'any' } };
// On exceptClasses: out of the rule and its bar, though the bar names its category.
const knight: Value = { id: 'bog-knight', name: 'Bog knight', weaponProficiencyCategory: 'lettered', weaponsAllowed: { mode: 'list', ids: ['reed-hand-cannon'] } };
const cutter: Value = { id: 'reed-cutter', name: 'Reed cutter', weaponProficiencyCategory: 'martial', weaponsAllowed: { mode: 'any' } };
const reedFolk: Value = { id: 'reed-folk', name: 'Reed-folk' };
const stoneKin: Value = { id: 'stone-kin', name: 'Stone kin' };

describe('a weapon rule that bars (pp-11)', () => {
  // Purpose: the reader keeps a rule's bars, and a rule without them has none.
  it('keeps bars on the rule it reads', () => {
    expect(weaponRulesOf(rules)[0]?.bars).toEqual({ classCategories: ['lettered'], classes: ['lantern-warden'], races: ['reed-folk'] });
    expect(weaponRulesOf([{ category: 'Hand-cannon', classCategories: ['martial'] }])[0]?.bars).toEqual({ classCategories: [], classes: [], races: [] });
  });

  // Purpose: a bar on a class category refuses a weapon the class's own list names by id, whatever the rule's allow.
  it("refuses a weapon the class's own list names, by its class category", () => {
    expect(equipBlocksApart({ class: scribe }, handCannon, rules)).toEqual([
      { rule: "Fen scribe can't use Reed hand-cannon", note: 'The Hand-cannon rule bars lettered classes. Too loud for the lettered.', why: '' },
    ]);
    expect(equipBlocks({ class: scribe }, eelKnife, rules)).toEqual([]);
  });

  // Purpose: a bar naming a class by id refuses it though its list allows any weapon.
  it('refuses a class the bar names by id, whatever its list', () => {
    expect(equipBlocksApart({ class: warden }, handCannon, rules)).toEqual([
      { rule: "Lantern Warden can't use Reed hand-cannon", note: 'The Hand-cannon rule bars Lantern Warden. Too loud for the lettered.', why: '' },
    ]);
  });

  // Purpose: a bar naming a kindred refuses its character, titled by the kindred as the kindred's own limit is.
  it('refuses a kindred the bar names', () => {
    expect(equipBlocksApart({ class: cutter, race: reedFolk }, handCannon, rules)).toEqual([
      { rule: "Reed-folk can't use Reed hand-cannon", note: 'The Hand-cannon rule bars Reed-folk. Too loud for the lettered.', why: '' },
    ]);
    expect(equipBlocks({ class: cutter, race: stoneKin }, handCannon, rules)).toEqual([]);
  });

  // Purpose: a class on the rule's exceptClasses is out of the rule and its bar: its own list decides.
  it('leaves a class on exceptClasses to its own list', () => {
    expect(equipBlocks({ class: knight }, handCannon, rules)).toEqual([]);
    expect(classAllowsWeapon({ class: knight }, handCannon, rules)).toBe(true);
  });

  // Purpose: a magic twin of a barred weapon is barred through its base (pp-6).
  it('reaches a twin through its base', () => {
    const twin = { id: 'thunder-of-the-fen', name: 'Thunder of the Fen', category: 'magic-weapon', slot: 'hand', weapon: { damage: '1d8' }, base: handCannon };
    expect(equipBlocks({ class: scribe }, twin, rules)).toEqual(["Fen scribe can't use Thunder of the Fen. The Hand-cannon rule bars lettered classes. Too loud for the lettered."]);
  });

  // Purpose: the Attack sheet's "Not your class's weapon" reads the same verdict as the block (classAllowsWeapon), and
  // a barred weapon is never shown as allowed by the rule.
  it("the Attack sheet's verdict agrees with the bar", () => {
    expect(classAllowsWeapon({ class: scribe }, handCannon, rules)).toBe(false);
    expect(classAllowsWeapon({ class: warden }, handCannon, rules)).toBe(false);
    expect(classAllowsWeapon({ class: cutter }, handCannon, rules)).toBe(true);
    expect(allowedByRule({ class: { ...scribe, weaponsAllowed: { mode: 'list', ids: ['eel-knife'] } } }, handCannon, rules)).toBeNull();
  });

  // Purpose: an optional id on the class's list does not undo a bar.
  it("a class's optional ids don't undo a bar", () => {
    const optional = { ...(scribe as Record<string, unknown>), weaponsAllowed: { mode: 'list', ids: ['eel-knife'], optional: { ids: ['reed-hand-cannon'], option: 'loud-scribes' } } };
    expect(classAllowsWeapon({ class: optional }, handCannon, rules)).toBe(false);
  });
});
