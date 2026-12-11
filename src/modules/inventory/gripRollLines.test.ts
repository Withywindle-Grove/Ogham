// C16 (⚑ 9, Francis 2026-11-20: "Yes to grip"): with a grip chosen, a weapon shows that grip's roll lines alone, in the
// weapon in hand's line, its breakdown and the Attack rolls. His note (item 30): "grip "melee" still shows thrown values.
// thrown grip shows correct values." The fault was a quality written with its range ("Missile 5-10/11-20/21-30"), which
// left the weapon's "Missile" tag in place under the grip "Melee". Invented weapons, classes and scores only.
import { describe, expect, it } from 'vitest';
import { weaponBreakdown, weaponFigures, weaponRolls } from '../characters/play.ts';
import { APP_THROWN_ID, attackRange, modeState, weaponModesOf, withMode } from './weaponModes.ts';

// A thrown-capable weapon as packs write it: the tags Melee and Missile, the missile quality with its range in it.
const FEN_JAVELIN = {
  name: 'Fen javelin',
  weaponTags: ['Melee', 'Missile'],
  weapon: {
    damage: '1d6',
    qualities: ['Brace', 'Melee', 'Missile 5-20/21-40/41-60'],
    modes: {
      button: 'grip',
      list: [
        { id: 'melee', name: 'Melee', qualities: ['Melee'] },
        { id: 'thrown', name: 'Thrown', qualities: ['Missile 5-20/21-40/41-60'] },
        { id: 'braced', name: 'Braced', qualities: ['Brace', 'Melee'] },
      ],
    },
  },
};
// A weapon both melee and missile whose pack grips name no kind (the layout's hooked spear, #1174).
const HOOKED = {
  weaponTags: ['Melee', 'Missile'],
  weapon: { damage: '2d4', qualities: ['Melee', 'Missile 5-10/11-20/21-30'], modes: { button: 'grip', list: [{ id: 'one-hand', name: 'One hand' }, { id: 'two-hands', name: 'Two hands', damage: '1d10' }] } },
};
// A weapon with one way of use: no modes block.
const BOG_AXE = { name: 'Bog axe', weaponTags: ['Melee'], weapon: { damage: '1d8', qualities: ['Melee'] } };
const WARDEN = { progression: [{ level: 2, attackBonus: 1 }] };
// Might adds in melee, Grace as a missile, so each kind's line has its own figure.
const SCORES = { 'abilityModifiers.MIG': { melee: 1 }, 'abilityModifiers.GRA': { missile: -1 } };

const grip = (id: string) => weaponModesOf(FEN_JAVELIN)!.list.find((m) => m.id === id)!;
const lines = (item: Record<string, unknown>) => weaponRolls(item, SCORES, WARDEN, 2).map((r) => r.line);

describe('a grip shows its own roll lines alone (C16, ⚑ 9)', () => {
  // Purpose: with the grip "Melee" chosen, a thrown-capable weapon shows no missile line anywhere it is figured.
  it('with "Melee" chosen, shows no missile line', () => {
    const melee = withMode(FEN_JAVELIN, grip('melee'));
    expect(lines(melee)).toEqual(['Roll 1d20 + 2 to hit', 'Roll 1d6 for damage']);
    expect(weaponFigures(melee, SCORES, WARDEN, 2)).toBe('+2, 1d6');
    expect(weaponBreakdown(melee, SCORES, WARDEN, 2).map((r) => r.label)).not.toContain('Missile, GRA −1');
    expect(weaponBreakdown(melee, SCORES, WARDEN, 2).map((r) => r.label).join(' ')).not.toMatch(/missile/i);
    // A grip that is melee by another name ("Braced") is the same.
    expect(lines(withMode(FEN_JAVELIN, grip('braced')))).toEqual(['Roll 1d20 + 2 to hit', 'Roll 1d6 for damage']);
  });

  // Purpose: with the grip "Thrown" chosen, the weapon shows the thrown line(s) only, as it did before (his "correct values").
  it('with "Thrown" chosen, shows the thrown lines only', () => {
    const thrown = withMode(FEN_JAVELIN, grip('thrown'));
    expect(lines(thrown)).toEqual(['Roll 1d20 to hit', 'Roll 1d6 for damage']);
    expect(weaponFigures(thrown, SCORES, WARDEN, 2)).toBe('+0, 1d6');
  });

  // Purpose: with no grip chosen (the weapon as the pack writes it, as on the Pack's row), every line shows, as today.
  it('with no grip chosen, shows every line, as today', () => {
    expect(withMode(FEN_JAVELIN, null)).toBe(FEN_JAVELIN);
    expect(lines(FEN_JAVELIN)).toEqual(['Roll 1d20 + 2 to hit, in melee', 'Roll 1d20 to hit, as a missile', 'Roll 1d6 for damage']);
    expect(weaponFigures(FEN_JAVELIN, SCORES, WARDEN, 2)).toBe('Melee +2, Missile +0, 1d6');
  });

  // Purpose: a grip that names neither melee nor missile ("One hand") shows the melee line alone (#1174, Francis
  // 2026-12-11: "Melee, app adds a Thrown grip"); before, it kept every line.
  it('a grip that names no kind shows the melee line alone', () => {
    const oneHand = withMode(HOOKED, weaponModesOf(HOOKED)!.list[0]!);
    expect(lines(oneHand)).toEqual(['Roll 1d20 + 2 to hit', 'Roll 2d4 for damage']);
    expect(weaponFigures(oneHand, SCORES, WARDEN, 2)).toBe('+2, 2d4');
    expect(lines(withMode(HOOKED, weaponModesOf(HOOKED)!.list[1]!))).toEqual(['Roll 1d20 + 2 to hit', 'Roll 1d10 for damage']);
    // A grip whose qualities name neither kind ("Brace") is held too: melee alone, not no kind at all.
    const brace = { ...HOOKED, weapon: { ...HOOKED.weapon, modes: { button: 'grip', list: [{ id: 'braced', name: 'Braced', qualities: ['Brace'] }, { id: 'loose', name: 'Loose' }] } } };
    expect(lines(withMode(brace, weaponModesOf(brace)!.list[0]!))).toEqual(['Roll 1d20 + 2 to hit', 'Roll 2d4 for damage']);
    // Tags written only as qualities (no weaponTags) work the same.
    const untagged = { weapon: { damage: '2d4', qualities: ['Melee', 'Missile'], modes: HOOKED.weapon.modes } };
    expect(lines(withMode(untagged, weaponModesOf(untagged)!.list[0]!))).toEqual(['Roll 1d20 + 2 to hit', 'Roll 2d4 for damage']);
  });

  // Purpose: a weapon both melee and missile whose grips name no missile gets a last grip, Thrown, from the app, and it
  // shows the missile line alone, with the weapon's own range quality.
  it('adds a Thrown grip that shows the missile line alone', () => {
    const list = weaponModesOf(HOOKED)!.list;
    expect(list.map((m) => m.name)).toEqual(['One hand', 'Two hands', 'Thrown']);
    const thrown = list[2]!;
    expect(thrown).toMatchObject({ id: APP_THROWN_ID, draws: null, qualities: ['Missile 5-10/11-20/21-30'] });
    expect(lines(withMode(HOOKED, thrown))).toEqual(['Roll 1d20 to hit', 'Roll 2d4 for damage']);
    expect(weaponFigures(withMode(HOOKED, thrown), SCORES, WARDEN, 2)).toBe('+0, 2d4');
  });

  // Purpose: a weapon both melee and missile whose pack writes no grip gets the app's Grip with Held (the default, the
  // melee line) and Thrown (the missile line) (#1174, Francis 2026-12-11: "Add a Grip button to them"); a melee-only or
  // missile-only weapon gets none ("only weapons that have both").
  it('a weapon both melee and missile with no pack grip gets Held and Thrown', () => {
    const loose = { weaponTags: ['Melee', 'Missile'], weapon: { damage: '1d4', qualities: ['Melee', 'Missile'] } };
    const modes = weaponModesOf(loose)!;
    expect(modes.button).toBe('grip');
    expect(modes.list.map((m) => [m.id, m.name])).toEqual([['app-held', 'Held'], [APP_THROWN_ID, 'Thrown']]);
    expect(modeState(modes, null, [], 'actor-1').mode?.name).toBe('Held');
    expect(lines(withMode(loose, modes.list[0]!))).toEqual(['Roll 1d20 + 2 to hit', 'Roll 1d4 for damage']);
    expect(lines(withMode(loose, modes.list[1]!))).toEqual(['Roll 1d20 to hit', 'Roll 1d4 for damage']);
    expect(weaponModesOf(BOG_AXE)).toBeNull();
    expect(weaponModesOf({ weaponTags: ['Missile'], weapon: { damage: '1d6', qualities: ['Missile'] } })).toBeNull();
    // A pack block the app can't read stays no modes at all, as before.
    expect(weaponModesOf({ ...loose, weapon: { ...loose.weapon, modes: { button: 'mode', list: [] } } })).toBeNull();
  });

  // Purpose: the app's Thrown shows the missile line also on a weapon whose kinds are tags alone, with no qualities or
  // with qualities that name no kind (review of #1176, Important 1).
  it('the app’s Thrown shows the missile line when the kinds are tags alone', () => {
    const tagged = { weaponTags: ['Melee', 'Missile'], weapon: { damage: '1d6', modes: HOOKED.weapon.modes } };
    const braced = { weaponTags: ['Melee', 'Missile'], weapon: { damage: '1d6', qualities: ['Brace'], modes: HOOKED.weapon.modes } };
    for (const item of [tagged, braced]) {
      const list = weaponModesOf(item)!.list;
      expect(list.map((m) => m.name)).toEqual(['One hand', 'Two hands', 'Thrown']);
      expect(lines(withMode(item, list[0]!))).toEqual(['Roll 1d20 + 2 to hit', 'Roll 1d6 for damage']);
      expect(lines(withMode(item, list[2]!))).toEqual(['Roll 1d20 to hit', 'Roll 1d6 for damage']);
    }
  });

  // Purpose: a pack grip that throws by its own range or its name Thrown, with no qualities, shows the missile line, and
  // the app adds no second Thrown beside it (review of #1176, Important 2).
  it('a pack grip that throws by its range or its name is the throwing grip', () => {
    const range = { unit: 'feet', bands: [{ name: 'Short', upTo: 20, toHit: 0 }] };
    const byRange = { ...HOOKED, weapon: { ...HOOKED.weapon, modes: { button: 'grip', list: [{ id: 'held', name: 'Held' }, { id: 'hurl', name: 'Hurled', range }] } } };
    const byName = { ...HOOKED, weapon: { ...HOOKED.weapon, modes: { button: 'grip', list: [{ id: 'held', name: 'Held' }, { id: 'thrown', name: 'Thrown' }] } } };
    for (const item of [byRange, byName]) {
      const list = weaponModesOf(item)!.list;
      expect(list).toHaveLength(2);
      expect(lines(withMode(item, list[0]!))).toEqual(['Roll 1d20 + 2 to hit', 'Roll 2d4 for damage']);
      expect(lines(withMode(item, list[1]!))).toEqual(['Roll 1d20 to hit', 'Roll 2d4 for damage']);
    }
  });

  // Purpose: a held grip gives the Attack sheet no range (it shows the melee line alone); the app's Thrown keeps the weapon's.
  it('no range under a held grip; the weapon’s range under Thrown', () => {
    const range = { unit: 'feet', bands: [{ name: 'Short', upTo: 20, toHit: 0 }] };
    const ranged = { ...HOOKED, weapon: { ...HOOKED.weapon, range } };
    const list = weaponModesOf(ranged)!.list;
    expect(attackRange(ranged, list[0]!)).toBeNull();
    expect(attackRange(ranged, list[2]!)?.unit).toBe('feet');
  });

  // Purpose: the app's Thrown, stored on the line, stays thrown once a pack update brings its own throwing grip.
  it('a stored app Thrown moves to the pack’s own throwing grip', () => {
    const state = modeState(weaponModesOf(FEN_JAVELIN)!, APP_THROWN_ID, [], 'actor-1');
    expect(state.mode?.id).toBe('thrown');
    expect(state.chosen).toBe(true);
  });

  // Purpose: the app adds no Thrown grip where the pack has a grip that names missile, nor to a weapon that is one kind,
  // nor to a stance or a quiver, nor where the pack wrote no grip at all.
  it('adds no Thrown grip where one is not wanted', () => {
    expect(weaponModesOf(FEN_JAVELIN)!.list.map((m) => m.id)).toEqual(['melee', 'thrown', 'braced']);
    const axe = { weaponTags: ['Melee'], weapon: { damage: '1d8', qualities: ['Melee'], modes: HOOKED.weapon.modes } };
    expect(weaponModesOf(axe)!.list.map((m) => m.name)).toEqual(['One hand', 'Two hands']);
    expect(lines(withMode(axe, weaponModesOf(axe)!.list[0]!))).toEqual(['Roll 1d20 + 2 to hit', 'Roll 1d8 for damage']);
    const staff = { ...HOOKED, weapon: { ...HOOKED.weapon, modes: { ...HOOKED.weapon.modes, button: 'stance' } } };
    expect(weaponModesOf(staff)!.list).toHaveLength(2);
    // One pack grip has no button (ah-4), and the app gives it none.
    const single = { ...HOOKED, weapon: { ...HOOKED.weapon, modes: { button: 'grip', list: [{ id: 'one-hand', name: 'One hand' }] } } };
    expect(weaponModesOf(single)!.list).toHaveLength(1);
  });

  // Purpose: a tag that a quality the grip keeps still names stays, even when the weapon writes that quality differently.
  it('keeps a tag a kept quality still names', () => {
    const reach = { weaponTags: ['Melee', 'Missile'], weapon: { damage: '1d6', qualities: ['Melee', 'Missile (5-20)'], modes: { button: 'grip', list: [{ id: 'held', name: 'Held', qualities: ['Melee', 'Missile 5-20'] }, { id: 'thrown', name: 'Thrown', qualities: ['Missile 5-20'] }] } } };
    expect(withMode(reach, weaponModesOf(reach)!.list[0]!).weaponTags).toEqual(['Melee', 'Missile']);
    expect(withMode(reach, weaponModesOf(reach)!.list[1]!).weaponTags).toEqual(['Missile']);
  });

  // Purpose: a tag that only shares a first word with a dropped quality stays ("Cold iron" dropped, the tag "Cold" kept).
  it('keeps a tag that only shares a first word with a dropped quality', () => {
    const blade = { weaponTags: ['Melee', 'Cold', 'Charge'], weapon: { damage: '1d6', qualities: ['Melee', 'Cold iron', 'Charge (mounted)'], modes: { button: 'grip', list: [{ id: 'melee', name: 'Melee', qualities: ['Melee'] }, { id: 'other', name: 'Other', qualities: ['Cold iron'] }] } } };
    expect(withMode(blade, weaponModesOf(blade)!.list[0]!).weaponTags).toEqual(['Melee', 'Cold', 'Charge']);
  });

  // Purpose: only a grip reads a quality's first word; a stance (or a quiver, a pouch) matches whole names, as before.
  it('leaves other modes as before', () => {
    const hookstaff = { weaponTags: ['Melee', 'Missile'], weapon: { damage: '1d6', qualities: ['Melee', 'Missile 5-20/21-40/41-60'], modes: { button: 'stance', list: [{ id: 'normal', name: 'Normal', qualities: ['Melee'] }, { id: 'braced', name: 'Braced', qualities: ['Melee'] }] } } };
    expect(withMode(hookstaff, weaponModesOf(hookstaff)!.list[0]!).weaponTags).toEqual(['Melee', 'Missile']);
  });

  // Purpose: a weapon with one mode (no modes block) is unchanged.
  it('a weapon with one way of use is unchanged', () => {
    expect(weaponModesOf(BOG_AXE)).toBeNull();
    expect(withMode(BOG_AXE, null)).toBe(BOG_AXE);
    expect(lines(BOG_AXE)).toEqual(['Roll 1d20 + 2 to hit', 'Roll 1d8 for damage']);
  });
});
