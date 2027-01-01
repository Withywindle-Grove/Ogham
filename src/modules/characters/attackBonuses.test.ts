// What a character's bonuses do to a weapon's rolls (#2598; docs/07, "Bonuses"; frames situation-attack, -weapon and
// -sling, approved 2026-12-30). Every name and number is invented.
import { describe, expect, it } from 'vitest';
import { attackAtTimes } from './attackBonuses.ts';
import type { Bonus } from './bonusList.ts';
import { weaponBreakdown, weaponFigures, weaponRolls } from './play.ts';

const WARDEN = { progression: [{ level: 3, attackBonus: 1 }] };
const SCORES = { 'abilityModifiers.MUS': { melee: 2 }, 'abilityModifiers.NIM': { missile: 1 } };
const knife = { name: 'Eel knife', weapon: { damage: '1d4', qualities: ['Melee'] } };
const dart = { name: 'Eel dart', weapon: { damage: '1d4', qualities: ['Missile'] } };
const spear = { name: 'Reed spear', weapon: { damage: '1d6', qualities: ['Melee', 'Missile'] } };

const folk = (over: Partial<Bonus>): Bonus => ({ source: 'Bog folk', from: 'kindred', when: null, with: null, ...over });
const warden = (over: Partial<Bonus>): Bonus => ({ source: 'Lantern Warden', from: 'class', when: null, with: null, ...over });

const options = (bonuses: Bonus[], weaponIds: string[] = []) => ({ klassName: 'Lantern Warden', longName: (k: string) => k, bonuses, weaponIds });
const rollsOf = (item: Record<string, unknown>, bonuses: Bonus[], weaponIds: string[] = [], more = {}) => weaponRolls(item, SCORES, WARDEN, 3, [], { ...options(bonuses, weaponIds), ...more });
const lineOf = (item: Record<string, unknown>, bonuses: Bonus[], weaponIds: string[] = []) => weaponFigures(item, SCORES, WARDEN, 3, [], { bonuses, weaponIds });
const thenOf = (rolls: ReturnType<typeof weaponRolls>) => rolls.flatMap((r) => r.atTimes.map((a) => [r.which ?? r.roll, a.source, a.change, a.dice, a.adds, a.limits]));

describe('a bonus that always holds', () => {
  // Purpose: +1 with every missile weapon is in a missile weapon's number with a row of its own, and in no melee weapon's.
  it('joins the number of the kind of weapon it is for, and no other', () => {
    const bonuses = [folk({ with: 'missile', attack: 1, damage: { add: 2 } })];
    const [hit, damage] = rollsOf(dart, bonuses);
    expect(hit).toMatchObject({ adds: 3, atTimes: [] });
    expect(hit!.parts.at(-1)).toEqual({ label: 'Bog folk, missile weapons', value: '+1' });
    expect(damage).toMatchObject({ adds: 2, line: 'Roll 1d4 + 2 for damage' });
    expect(lineOf(dart, bonuses)).toBe('+3, 1d4+2');
    expect(rollsOf(knife, bonuses).map((r) => r.adds)).toEqual([3, 0]);
    expect(lineOf(knife, bonuses)).toBe('+3, 1d4');
  });

  // Purpose: a weapon used both ways has the bonus on the one roll it is for, and its damage is then two rolls.
  it('counts on one side alone of a weapon that is both', () => {
    const bonuses = [folk({ with: 'missile', attack: 1, damage: { add: 2 } })];
    expect(rollsOf(spear, bonuses).map((r) => [r.roll, r.which, r.adds])).toEqual([['hit', 'melee', 3], ['hit', 'missile', 3], ['damage', 'melee', 0], ['damage', 'missile', 2]]);
    expect(lineOf(spear, bonuses)).toBe('Melee +3, 1d6, Missile +3, 1d6+2');
  });

  // Purpose: a bonus for named weapons holds for those ids alone, whatever the weapon's own name is.
  it('for named weapons it goes by the ids the weapon has', () => {
    const bonuses = [warden({ with: ['eel-knife'], attack: 1 })];
    expect(rollsOf(knife, bonuses, ['fine-knife', 'eel-knife'])[0]!.adds).toBe(4);
    expect(rollsOf(knife, bonuses, ['fine-knife'])[0]!.adds).toBe(3);
  });

  // Purpose: other dice take the place of the weapon's, and "double damage" stays in words: the app doubles nothing.
  it('puts other dice in the weapon’s place, and says "doubled" in words', () => {
    const [, swapped] = rollsOf(knife, [warden({ damage: { dice: '3d4' } })]);
    expect(swapped).toMatchObject({ dice: '3d4', adds: 0, parts: [{ label: 'Lantern Warden', value: '3d4' }] });
    const [, doubled] = rollsOf(knife, [warden({ damage: { times: 2 } }), folk({ damage: { add: 1 } })]);
    expect(doubled).toMatchObject({ dice: '1d4', adds: 1, limits: 'doubled', line: 'Roll 1d4 + 1 for damage, doubled' });
    expect(lineOf(knife, [warden({ damage: { times: 2 } })])).toBe('+3, 1d4 (doubled)');
  });

  // Purpose: the figure's breakdown ends at the figure itself, the bonus in it.
  it('has its row in the breakdown', () => {
    const rows = weaponBreakdown(dart, SCORES, WARDEN, 3, [], options([folk({ with: 'missile', attack: 1, damage: { add: 2 } })]));
    expect(rows).toContainEqual({ label: 'Bog folk, missile weapons +1', value: '+3' });
    expect(rows).toContainEqual({ label: 'Damage, Bog folk, missile weapons +2', value: '1d4+2' });
  });

  // Purpose: with other dice the breakdown runs on those dice, so its last row is the damage the figure shows.
  it('runs the breakdown on the dice that take the weapon’s place', () => {
    const bonuses = [warden({ damage: { dice: '3d4' } }), folk({ damage: { add: 1 } })];
    const damage = weaponBreakdown(knife, SCORES, WARDEN, 3, [], options(bonuses)).filter((r) => r.label.startsWith('Damage'));
    expect(damage).toEqual([{ label: 'Damage, Lantern Warden', value: '3d4' }, { label: 'Damage, Bog folk +1', value: '3d4+1' }]);
    expect(lineOf(knife, bonuses)).toBe('+3, 3d4+1');
  });

  // Purpose: two bonuses of one giver that are alike in words and number both count, so both have a row.
  it('has a row for each of two alike bonuses on a weapon of two kinds', () => {
    const bonuses = [warden({ attack: 1 }), warden({ with: ['reed-spear'], attack: 1 })];
    const rows = weaponBreakdown(spear, SCORES, WARDEN, 3, [], options(bonuses, ['reed-spear']));
    expect(rows.filter((r) => r.label === 'Lantern Warden')).toEqual([{ label: 'Lantern Warden', value: '+1' }, { label: 'Lantern Warden', value: '+1' }]);
  });
});

describe('a bonus for a situation', () => {
  // Purpose: the number stays as it always is; the finished rolls stand beside it, the class's situations first.
  it('is in no number, and gives the finished roll then', () => {
    const bonuses = [
      folk({ when: 'in bright light', attack: -1 }),
      warden({ when: 'from behind', with: ['eel-knife'], attack: 3, damage: { times: 2 } }),
      warden({ when: 'against bog lurkers', attack: 1, damage: { add: 1 } }),
      warden({ when: 'when enraged', damage: { dice: '3d4' } }),
    ];
    const rolls = rollsOf(knife, bonuses, ['eel-knife']);
    expect(rolls.map((r) => r.adds)).toEqual([3, 0]);
    expect(rolls.flatMap((r) => r.parts.map((p) => p.label))).toEqual(['Lantern Warden, level 3', 'MUS', 'Eel knife']);
    expect(thenOf(rolls)).toEqual([
      ['hit', 'Lantern Warden', '+3 to hit', '1d20', 6, null],
      ['hit', 'Lantern Warden', '+1 to hit', '1d20', 4, null],
      ['hit', 'Bog folk', '−1 to hit', '1d20', 2, null],
      ['damage', 'Lantern Warden', 'double damage', '1d4', 0, 'doubled'],
      ['damage', 'Lantern Warden', '+1 damage', '1d4', 1, null],
      ['damage', 'Lantern Warden', '3d4 damage', '3d4', 0, null],
    ]);
    // On another weapon the knife's own situation is not said.
    expect(thenOf(rollsOf(dart, bonuses, ['eel-dart'])).some((r) => r[2] === '+3 to hit')).toBe(false);
  });

  // Purpose: Francis's rule of 29 Dec 2026: of two givers in one situation the better number counts, and never the sum.
  it('of two givers in one situation only the better number shows, each number by itself', () => {
    const bonuses = [folk({ when: 'against bog lurkers', attack: 2 }), warden({ when: 'Against bog lurkers', attack: 1, damage: { add: 1 } })];
    expect(thenOf(rollsOf(knife, bonuses))).toEqual([
      ['hit', 'Bog folk', '+2 to hit', '1d20', 5, null],
      ['damage', 'Lantern Warden', '+1 damage', '1d4', 1, null],
    ]);
  });

  // Purpose: the better number is found whichever giver is read first.
  it('keeps the better number when it is read first', () => {
    const bonuses = [folk({ when: 'at dusk', attack: 1 }), warden({ when: 'at dusk', attack: 2 })];
    expect(thenOf(rollsOf(knife, bonuses)).map((r) => r[1])).toEqual(['Lantern Warden']);
  });

  // Purpose: a situation whose better number comes from the later giver keeps its place, so each screen has one order.
  it('puts the better number in the place of the one it beats', () => {
    const bonuses = [warden({ when: 'at dusk', attack: 1 }), folk({ when: 'in the rain', attack: 1 }), folk({ when: 'at dusk', attack: 2 })];
    expect(thenOf(rollsOf(knife, bonuses)).map((r) => r[2])).toEqual(['+2 to hit', '+1 to hit']);
    expect(attackAtTimes(bonuses, () => null).map((r) => r.words)).toEqual(['At dusk', 'In the rain']);
  });

  // Purpose: what a rule takes off its own die goes with that die, so other dice for a situation come without it.
  it('leaves a rule’s change to its die out of a situation’s own dice', () => {
    const rolls = weaponRolls({ ...knife, category: 'weapon' }, {}, WARDEN, 3, [{ attack: { weaponDamage: 'd6' } }], { ...options([warden({ when: 'at dusk', damage: { dice: '3d4' } })]), damageDelta: -1 });
    expect(rolls[1]).toMatchObject({ dice: 'd6', adds: -1 });
    expect(rolls[1]!.atTimes[0]).toMatchObject({ dice: '3d4', adds: 0 });
  });

  // Purpose: the rule's reason stands only beside the rule's own die, not beside dice that the class gives.
  it('says a rule’s reason beside the rule’s die alone', () => {
    const line = (bonuses: Bonus[]) => weaponFigures({ ...knife, category: 'weapon' }, {}, WARDEN, 3, [{ attack: { weaponDamage: 'd6' } }], { bonuses, damageReason: 'All weapons d6' });
    expect(line([])).toBe('+1, d6, All weapons d6');
    expect(line([warden({ damage: { dice: '3d4' } })])).toBe('+1, 3d4');
  });

  // Purpose: two changes that no number compares both stay, so nothing the book gives is lost.
  it('keeps "double damage" beside "+1 damage" in one situation', () => {
    const bonuses = [folk({ when: 'at dusk', damage: { add: 1 } }), warden({ when: 'at dusk', damage: { times: 2 } })];
    expect(thenOf(rollsOf(knife, bonuses)).map((r) => r[2])).toEqual(['double damage', '+1 damage']);
  });

  // Purpose: a weapon with one damage roll for both ways gets two when a situation changes one of them alone.
  it('for missile weapons alone parts the damage of a weapon that is both', () => {
    const rolls = rollsOf(spear, [folk({ when: 'at dusk', with: 'missile', damage: { add: 1 } })]);
    expect(rolls.filter((r) => r.roll === 'damage').map((r) => [r.which, r.atTimes.length])).toEqual([['melee', 0], ['missile', 1]]);
  });
});

describe('the Attack pop-up’s rows', () => {
  const names: Record<string, string> = { 'eel-knife': 'Eel knife', 'reed-spear': 'Reed spear', darts: 'Darts', oath: 'Oar of the Drowned' };
  const rowsOf = (bonuses: Bonus[]) => attackAtTimes(bonuses, (id) => names[id] ?? null);

  // Purpose: with no weapon in mind the pop-up says each situation with its weapons in words, and the bonus itself.
  it('says the situation, the weapons, the giver and each change', () => {
    expect(rowsOf([folk({ when: 'in bright light', attack: -1 }), warden({ when: 'from behind', with: ['eel-knife', 'reed-spear', 'darts'], attack: 3, damage: { times: 2 } }), warden({ when: 'at dusk', with: 'missile', damage: { add: 1 } })])).toEqual([
      { words: 'From behind, with an eel knife, a reed spear or darts', from: 'from Lantern Warden', then: ['+3 to hit', 'double damage'] },
      { words: 'At dusk, with a missile weapon', from: 'from Lantern Warden', then: ['+1 damage'] },
      { words: 'In bright light', from: 'from Bog folk', then: ['−1 to hit'] },
    ]);
  });

  // Purpose: one that always holds for a kind of weapon is in the figure above, so it is not said twice; one for named
  // weapons is in no figure there, so it is said, and a name with a capital inside keeps its own.
  it('leaves out what the totals hold, and says a bonus for named weapons', () => {
    expect(rowsOf([folk({ with: 'missile', attack: 1 }), folk({ attack: 1 }), folk({ with: ['oath'], attack: 1 })])).toEqual([{ words: 'With an Oar of the Drowned', from: 'from Bog folk', then: ['+1 to hit'] }]);
  });

  // Purpose: no row names a weapon the setting doesn't have, and a bonus to something else is not an attack's.
  it('leaves out weapons the setting lacks and bonuses that change no attack', () => {
    expect(rowsOf([folk({ with: ['gone'], attack: 1 }), folk({ when: 'with marsh traders', reaction: 1 })])).toEqual([]);
  });

  // Purpose: the better number alone, but only between bonuses for the same weapons.
  it('keeps both givers when their weapons differ', () => {
    const both = [folk({ when: 'at dusk', attack: 2 }), warden({ when: 'at dusk', attack: 1 })];
    expect(rowsOf(both).map((r) => r.from)).toEqual(['from Bog folk']);
    expect(rowsOf([both[0]!, { ...both[1]!, with: 'melee' }]).map((r) => r.from)).toEqual(['from Lantern Warden', 'from Bog folk']);
  });
});
