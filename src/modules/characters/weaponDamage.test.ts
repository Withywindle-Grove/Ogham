// The rule that sets every weapon's damage (of-8), pure: which rules set's `attack.weaponDamage` counts, and the
// words for why. Invented rules sets and options only.
import { describe, expect, it } from 'vitest';
import { resolveRules } from '../library/options.ts';
import { isListedWeapon } from '../inventory/equipWarnings.ts';
import { ruleDamage, weaponBreakdown, weaponFigures, weaponRolls } from './play.ts';
import { ruleDieFor, ruleWeaponDamage, weaponDamageRule } from './weaponDamage.ts';

// S4-F1 (#561, pp-22): the every-weapon die replaces an item's own die only when the item's category, read through its
// base, is a weapon category. Gear with a combat row keeps its printed die; a net keeps none (pp-7). Invented items.
describe('ruleDieFor: the rule die is for weapons only (S4-F1, #561)', () => {
  const rulesSets = [{ attack: { weaponDamage: 'd6' } }];
  const sling = { id: 'reed-sling', name: 'Reed sling', category: 'weapon', weapon: { damage: '1d4' }, weaponTags: ['Missile'] };
  const lamp = { id: 'bog-lamp', name: 'Bog lamp', category: 'gear', slot: 'hand', weapon: { damage: '1d8' }, weaponTags: ['Missile', 'Splash'] };
  const net = { id: 'eel-net', name: 'Eel net', category: 'weapon', weapon: {}, weaponTags: ['Missile'] };

  // Purpose: a Reed sling (a weapon) takes the rule's die; a thrown Bog lamp (gear with a combat row) keeps its own; a net keeps none.
  it('gives the rule’s die to a Reed sling, none to a Bog lamp or a net', () => {
    expect(ruleDieFor(sling, rulesSets)).toBe('d6');
    expect(ruleDieFor(lamp, rulesSets)).toBeNull();
    expect(ruleDieFor(net, rulesSets)).toBeNull();
  });

  // Purpose: the category is read through the item's base, as the class list reads it: a gear-category twin of a weapon takes the rule's die, a weapon-category item on a gear base does not.
  it('reads the category through the item’s base', () => {
    expect(ruleDieFor({ ...lamp, base: { id: 'reed-sling', category: 'weapon' } }, rulesSets)).toBe('d6');
    expect(ruleDieFor({ ...sling, category: 'magic-weapon' }, rulesSets)).toBe('d6');
    expect(ruleDieFor({ ...sling, base: { id: 'bog-lamp', category: 'gear' } }, rulesSets)).toBeNull();
  });

  // Purpose: the At hand line, the item's breakdown, the Attack sheet's rolls and the mode sheet's die all agree: the lamp's own die, the sling's rule die.
  it('every reader agrees: the lamp shows its own die, the sling the rule’s', () => {
    const lantern = { progression: [{ level: 1, attackBonus: 1 }] };
    const reason = { damageReason: 'All weapons d6' };
    expect(weaponFigures(lamp, {}, null, 1, rulesSets, reason)).toBe('1d8');
    expect(weaponFigures(sling, {}, null, 1, rulesSets, reason)).toBe('d6, All weapons d6');
    expect(weaponBreakdown(lamp, {}, lantern, 1, rulesSets, reason).find((r) => r.label.startsWith('Damage'))).toEqual({ label: 'Damage', value: '1d8' });
    expect(weaponBreakdown(sling, {}, lantern, 1, rulesSets, reason).find((r) => r.label.startsWith('Damage'))).toEqual({ label: 'Damage, All weapons d6', value: 'd6' });
    expect(weaponRolls(lamp, {}, lantern, 1, rulesSets).find((r) => r.roll === 'damage')?.dice).toBe('1d8');
    expect(weaponRolls(sling, {}, lantern, 1, rulesSets).find((r) => r.roll === 'damage')?.dice).toBe('d6');
    expect(ruleDamage(rulesSets, -1, lamp)).toBeNull();
    expect(ruleDamage(rulesSets, -1, sling)).toBe('d6−1');
  });

  // Purpose: with no rule die, each item keeps its own die, the lamp and the sling alike.
  it('leaves every item its own die when no rule sets one', () => {
    expect(ruleDieFor(sling, [])).toBeNull();
    expect(weaponFigures(sling, {}, null, 1, [])).toBe('1d4');
    expect(weaponFigures(lamp, {}, null, 1, [])).toBe('1d8');
  });

  // Purpose: the class weapon list reads the category as built (pp-5): the Bog lamp is never a listed weapon, the sling is.
  it('keeps the class weapon list on the category (pp-5)', () => {
    expect(isListedWeapon(lamp)).toBe(false);
    expect(isListedWeapon(sling)).toBe(true);
  });
});

describe('ruleWeaponDamage and weaponDamageRule (of-8)', () => {
  const option = {
    kind: 'option',
    packEntryId: 'mire-blades',
    name: 'Blade dice',
    data: { id: 'mire-blades', default: 'one', choices: [{ id: 'one', name: 'One die for all' }, { id: 'own', name: 'Each its own' }] },
  };
  const inSection = { id: 'mire-rules', attack: { byOption: { 'mire-blades=one': { weaponDamage: 'd4' } } } };
  const entry = (data: Record<string, unknown>, name = 'Mire rules') => ({ kind: 'rulesSet', packEntryId: String(data.id), name, data });

  // Purpose: a rule written inside the attack section's own byOption counts like a top-level one, its choice named.
  it('reads a rule set in the attack section’s own byOption, naming the choice', () => {
    const choices = { 'mire-blades': 'one' };
    const sets = [resolveRules(inSection, choices)];
    expect(ruleWeaponDamage(sets)).toBe('d4');
    expect(weaponDamageRule(sets, [entry(inSection), option], choices)).toEqual({ dice: 'd4', reason: 'One die for all' });
    expect(weaponDamageRule([resolveRules(inSection, { 'mire-blades': 'own' })], [entry(inSection), option], { 'mire-blades': 'own' })).toBeNull();
  });

  // Purpose: a rules set that gives the die with no option behind it names the rules set as the reason.
  it('names the rules set when no choice set the die', () => {
    const plain = { id: 'plain-rules', attack: { weaponDamage: 'd6' } };
    expect(weaponDamageRule([plain], [entry(plain, 'Plain rules')], {})).toEqual({ dice: 'd6', reason: 'Plain rules' });
  });

  // Purpose: a rules set an option switches off is never named as the reason, though it gives the same die (#1971).
  it('never names a rules set an option switches off', () => {
    const plain = { id: 'plain-rules', attack: { weaponDamage: 'd6' } };
    const off = { ...entry({ ...plain, id: 'mire-rules' }), optionOff: 'mire-blades=own' };
    expect(weaponDamageRule([plain], [off, entry(plain, 'Plain rules')], {})).toEqual({ dice: 'd6', reason: 'Plain rules' });
  });

  // Purpose: the highest rules set that names a die wins; a higher one that says nothing about it (or something that isn't words) leaves the lower one's.
  it('the highest rules set that names the die wins', () => {
    expect(ruleWeaponDamage([{ attack: { weaponDamage: 'd6' } }, { attack: { damageScore: 'MUS' } }])).toBe('d6');
    expect(ruleWeaponDamage([{ attack: { weaponDamage: 'd6' } }, { attack: { weaponDamage: '  ' } }, { attack: { weaponDamage: 6 } }])).toBe('d6');
    expect(ruleWeaponDamage([{ attack: { weaponDamage: 'd6' } }, { attack: { weaponDamage: 'd8' } }])).toBe('d8');
  });
});
