// What a condition on a thing does to its figures (PKT6 of docs/specs/pack-tab.md, "The figures"; #1878). Invented names and
// numbers only.
import { describe, expect, it } from 'vitest';
import type { NamedEffects } from '../inventory/thingConditions.ts';
import { weaponBreakdown, weaponFigures, weaponRolls, workOutAc } from './play.ts';

const does = (name: string, effects: Partial<NamedEffects>): NamedEffects => ({ name, attack: 0, damage: 0, ac: 0, halfDamage: false, minDamage: null, ...effects });
const WARDEN = { progression: [{ level: 2, attackBonus: 2 }] };
const SPEAR = { name: 'Eel spear', weapon: { damage: '1d8', qualities: ['Melee'] } };
const MIGHT = { 'abilityModifiers.MIG': { melee: 1 } };
const BY_MIGHT = [{ attack: { damageScore: 'MIG' } }];

/** The spear's rolls with these conditions on it: each line, and the rows after the class's, the weapon's and the score's. */
function rolls(conditions: NamedEffects[], item: Record<string, unknown> = SPEAR) {
  const [hit, damage] = weaponRolls(item, MIGHT, WARDEN, 2, BY_MIGHT, { conditions });
  return { hit: hit!.line, damage: damage!.line, hitRows: hit!.parts.slice(2), damageRows: damage!.parts.slice(2) };
}
const figure = (conditions: NamedEffects[], item: Record<string, unknown> = SPEAR) => weaponFigures(item, MIGHT, WARDEN, 2, BY_MIGHT, { conditions });

describe('a condition on a weapon changes its rolls (#1878)', () => {
  // Purpose: each effect alone changes its own roll and no other, and that roll's lines name the condition.
  it.each([
    ['attack', { attack: -2 }, 'Roll 1d20 + 1 to hit', [{ label: 'Bent', value: '−2' }], 'Roll 1d8 + 1 for damage', [], '+1, 1d8+1'],
    ['damage', { damage: -1 }, 'Roll 1d20 + 3 to hit', [], 'Roll 1d8 for damage', [{ label: 'Bent', value: '−1' }], '+3, 1d8'],
    ['halfDamage', { halfDamage: true }, 'Roll 1d20 + 3 to hit', [], 'Roll 1d8 + 1 for damage, halved', [{ label: 'Bent', value: 'halved' }], '+3, 1d8+1 (halved)'],
    ['minDamage', { minDamage: 1 }, 'Roll 1d20 + 3 to hit', [], 'Roll 1d8 + 1 for damage, at least 1', [{ label: 'Bent', value: 'at least 1' }], '+3, 1d8+1 (at least 1)'],
    ['ac', { ac: -1 }, 'Roll 1d20 + 3 to hit', [], 'Roll 1d8 + 1 for damage', [], '+3, 1d8+1'],
  ])('%s alone', (_which, effects, hit, hitRows, damage, damageRows, shown) => {
    const bent = [does('Bent', effects)];
    expect(rolls(bent)).toEqual({ hit, hitRows, damage, damageRows });
    expect(figure(bent)).toBe(shown);
  });

  // Purpose: several add up, each on one row with all it does; the damage is halved once, however many halve it, and the highest least
  // counts, a least of 0 too.
  it('several add up, each by its name', () => {
    const all = [does('Bent', { attack: -1, damage: -2, halfDamage: true, minDamage: 0 }), does('Waterlogged', { attack: -3, damage: -1, halfDamage: true, minDamage: 2 })];
    expect(rolls(all)).toEqual({
      hit: 'Roll 1d20 − 1 to hit',
      hitRows: [{ label: 'Bent', value: '−1' }, { label: 'Waterlogged', value: '−3' }],
      damage: 'Roll 1d8 − 2 for damage, halved, at least 2',
      damageRows: [
        { label: 'Bent', value: '−2, halved, at least 0' },
        { label: 'Waterlogged', value: '−1, halved, at least 2' },
      ],
    });
    // The rounding is said once, under the damage only, and only where something is halved.
    const notes = (conditions: NamedEffects[]) => weaponRolls(SPEAR, MIGHT, WARDEN, 2, BY_MIGHT, { conditions }).map((r) => r.notes);
    expect(notes(all)).toEqual([[], ['Round the half up.']]);
    expect(notes([does('Dull', { damage: -1, minDamage: 1 })])).toEqual([[], []]);
    expect(figure(all)).toBe('−1, 1d8−2 (halved, at least 2)');
    expect(rolls([does('Dull', { minDamage: 0 })]).damage).toBe('Roll 1d8 + 1 for damage, at least 0');
  });

  // Purpose: with no condition that does something, every figure is as it was.
  it('none changes nothing', () => {
    expect(rolls([])).toEqual({ hit: 'Roll 1d20 + 3 to hit', hitRows: [], damage: 'Roll 1d8 + 1 for damage', damageRows: [] });
    expect(figure([])).toBe('+3, 1d8+1');
    expect(weaponBreakdown(SPEAR, MIGHT, WARDEN, 2, BY_MIGHT, { conditions: [] })).toEqual(weaponBreakdown(SPEAR, MIGHT, WARDEN, 2, BY_MIGHT));
  });

  // Purpose: a weapon of both kinds says the halving once on each damage line, after its kind, and once on a shared line.
  it('a weapon both melee and missile', () => {
    const both = { name: 'Fen javelin', weapon: { damage: '1d6', qualities: ['Melee', 'Missile'] } };
    const damageLines = (rules: Record<string, unknown>[]) =>
      weaponRolls(both, MIGHT, WARDEN, 2, rules, { conditions: [does('Bent', { attack: -1, halfDamage: true })] }).map((r) => r.line);
    expect(damageLines(BY_MIGHT)).toEqual(['Roll 1d20 + 2 to hit, in melee', 'Roll 1d20 + 1 to hit, as a missile', 'Roll 1d6 + 1 for damage, in melee, halved', 'Roll 1d6 for damage, as a missile, halved']);
    expect(damageLines([]).at(-1)).toBe('Roll 1d6 for damage, halved');
    expect(figure([does('Bent', { halfDamage: true })], both)).toBe('Melee +3, 1d6+1 (halved), Missile +2, 1d6 (halved)');
  });

  // Purpose: where armour class falls, a worse attack raises the number to reach, and the roll line still says −1.
  it('with a target figure, a worse attack is a higher target', () => {
    const falling = { conditions: [does('Bent', { attack: -1 })], direction: 'descending' as const };
    const klass = { progression: [{ level: 2, thac0: 19 }] };
    expect(weaponFigures(SPEAR, {}, klass, 2, [], falling)).toBe('20, 1d8');
    expect(weaponRolls(SPEAR, {}, klass, 2, [], falling)[0]!.line).toBe('Roll 1d20 − 1');
  });

  // Purpose: the breakdown runs on through the condition to the same total as the figure, and names what limits the damage.
  it('the breakdown names it, with the running total', () => {
    const rows = weaponBreakdown(SPEAR, MIGHT, WARDEN, 2, BY_MIGHT, { conditions: [does('Bent', { attack: -2, damage: -2, halfDamage: true, minDamage: 1 })] });
    expect(rows).toContainEqual({ label: 'Bent −2', value: '+1' });
    expect(rows.slice(-2)).toEqual([
      { label: 'Damage, Bent −2', value: '1d8−1' },
      { label: 'Damage, Bent', value: 'halved, rounded up, at least 1' },
    ]);
  });
});

describe('a condition on what is worn changes armour class (#1878)', () => {
  const coat = { name: 'Reed coat', slot: 'armour', armour: { ac: 7, aac: 12 }, conditions: [does('Torn', { ac: -1 }), does('Scorched', { ac: -2, attack: -5 })] };
  const shield = { name: 'Buckler', slot: 'shield', armour: { acBonus: 1 }, conditions: [does('Cracked', { ac: -1, damage: -1 })] };
  const worked = (style: string, worn: Parameters<typeof workOutAc>[0]['worn']) => workOutAc({ rulesSets: [{ attack: { style, unarmouredAC: 10 } }], chosenStyle: null, worn, filled: {}, abilityName: (k) => k });

  // Purpose: each condition that changes armour class is a line by the thing and its name, all added up; one that changes
  // another figure adds no line.
  it('names each and adds them up', () => {
    expect(worked('ascending', [coat, shield])).toMatchObject({ value: 9, lines: ['Reed coat: 12', 'Buckler: +1', 'Reed coat, Torn: −1', 'Reed coat, Scorched: −2', 'Buckler, Cracked: −1'] });
    expect(worked('ascending', [{ ...coat, conditions: [does('Smelly', { attack: -1 })] }]).lines).toEqual(['Reed coat: 12']);
  });

  // Purpose: where a low armour class is the good one, a worse coat raises it.
  it('turns round where lower is better', () => {
    const falling = worked('descending', [coat]);
    expect(falling.value).toBe(10);
    expect(falling.lines).toContain('Reed coat, Torn: +1');
  });

  // Purpose: with no figure for the armour itself, a condition makes up none.
  it('never makes a number where the setting has none', () => {
    expect(worked('ascending', [{ ...coat, armour: {} }]).value).toBeNull();
  });
});
