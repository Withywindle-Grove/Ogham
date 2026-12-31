// The equip plan (LR-12, #1083; ap5-8), with the two-hands rule inside it (docs/specs/pack-tab.md, PKT5, the table for In
// hand; #1876; pkb-5, pkb-7). Invented names only.
// What it checks, in plain words:
//   1. Each row of the spec's table: with hands to spare the thing goes in hand and nothing leaves; one that needs both
//      hands puts all away; one thing that fills both hands goes; with two things in hand the plan asks which, and only
//      the one picked goes.
//   2. All that is in hand counts, a weapon, a held shield, a light, a bag; a worn thing and a carried one do not.
//   3. An item's Hands is its pack's `hands`, a whole number of 1 or more, else 1.
//   4. A thing that is worn puts nothing away and asks nothing, and so does a line already in hand. A shield or a light
//      put in hand follows the rule as a weapon does.
//   5. The plan's toast names each thing put away (sc-4): "Eel knife in hand; Boat hook put away".
//   6. What the warning's offer took off first counts for no hands, so a weapon that fits beside the new one stays in
//      hand (#1021, #1098), and it is not put away again.
//   7. A pack already past two hands stays as it is until a thing goes in hand; then only the one picked goes.
//   8. A pick that is no longer in hand asks again.
//   9. One shield at most (#2686): a new shield takes the place of the shield in hand, whether or not a hand is free, and
//      never asks; the weapon beside it stays, and the toast names the shield put away. One that needs both hands puts all
//      away. Only a shield in hand is replaced, and two shields already held stay until the hands change.
import { describe, expect, it } from 'vitest';
import type { InventoryLine } from './inventory.ts';
import { equipPlan, handsOf, inHandWords } from './wieldHands.ts';

let next = 0;
const line = (name: string, extra: Partial<InventoryLine> = {}): InventoryLine => ({
  id: `line-${++next}`, campaignId: 'campaign-reedmouth', actorId: 'actor-wren', locationId: null, libraryEntryId: null, name, category: 'weapon',
  weightCoin: null, slots: null, stack: 1, qty: 1, containerLineId: null, version: 1, equipped: false, howGot: 'found', cost: '', notes: '',
  details: {}, sourcePackId: null, sourceEntryId: null, chargesLeft: null, chargesHidden: false, chargesUsed: 0, spentShown: false, pinned: false,
  atHandHidden: false, approval: 'approved', perUnits: 1, baseArmourId: null, ...extra,
});
/** A weapon taking `hands` hands (none given when undefined), in hand or not. */
const weapon = (name: string, hands: number | undefined, equipped: boolean) =>
  line(name, { equipped, details: hands === undefined ? {} : { hands } });
const shield = (equipped: boolean) => line('Reed shield', { category: 'armour', equipped, details: { slot: 'shield' } });
const torch = (equipped: boolean) => line('Reed torch', { category: 'light', equipped, details: { slot: 'hand', lightTypeId: 'reed-torch' } });
const names = (lines: InventoryLine[]) => lines.map((l) => l.name);
const outcome = (plan: ReturnType<typeof equipPlan>) => ({ away: names(plan.putAway), ask: names(plan.ask) });

describe('the equip plan and two hands (PKT5, LR-12)', () => {
  // Purpose 1.
  it.each([
    { what: 'one hand beside one hand keeps both', inHand: [1], wield: 1, away: [], ask: [] },
    { what: 'no Hands beside no Hands keeps both (each counts one)', inHand: [undefined], wield: undefined, away: [], ask: [] },
    { what: 'two hands with nothing in hand puts nothing away', inHand: [], wield: 2, away: [], ask: [] },
    { what: 'two hands beside one hand puts the one-handed away', inHand: [1], wield: 2, away: ['Held 1'], ask: [] },
    { what: 'two hands beside two things puts both away, and asks nothing', inHand: [1, 1], wield: 2, away: ['Held 1', 'Held 2'], ask: [] },
    { what: 'one hand beside two hands puts the two-handed away', inHand: [2], wield: 1, away: ['Held 1'], ask: [] },
    { what: 'a third one-handed thing asks which goes', inHand: [1, 1], wield: 1, away: [], ask: ['Held 1', 'Held 2'] },
  ])('$what', ({ inHand, wield, away, ask }) => {
    const held = inHand.map((hands, i) => weapon(`Held ${i + 1}`, hands, true));
    const knife = weapon('Fen knife', wield, false);
    expect(outcome(equipPlan(knife, [...held, knife]))).toEqual({ away, ask });
  });

  // Purpose 1.
  it('puts away only the one picked', () => {
    const [hook, spear, knife] = [weapon('Boat hook', 1, true), weapon('Reed spear', 1, true), weapon('Eel knife', 1, false)];
    const plan = equipPlan(knife, [hook, spear, knife], [], spear.id);
    expect(outcome(plan)).toEqual({ away: ['Reed spear'], ask: [] });
    expect(plan.words).toBe('Eel knife in hand; Reed spear put away');
  });

  // Purpose 2.
  it('counts a shield, a light and a bag in hand, and nothing worn or carried', () => {
    const carried = weapon('Carried spear', 2, false);
    const horns = line('Horns', { equipped: true, details: { slot: 'worn', weapon: { damage: '1d4' }, hands: 2 } });
    const strapped = line('Back shield', { category: 'armour', equipped: true, details: { slot: 'worn' } });
    const sack = line('Sack', { category: 'gear', equipped: true, details: { container: {} } });
    const maul = weapon('Bog maul', 2, false);
    expect(outcome(equipPlan(maul, [carried, horns, strapped, shield(true), torch(true), sack, maul]))).toEqual({ away: ['Reed shield', 'Reed torch', 'Sack'], ask: [] });
    const knife = weapon('Eel knife', 1, false);
    expect(outcome(equipPlan(knife, [carried, horns, strapped, shield(true), knife]))).toEqual({ away: [], ask: [] });
    expect(outcome(equipPlan(knife, [shield(true), torch(true), knife]))).toEqual({ away: [], ask: ['Reed shield', 'Reed torch'] });
  });

  // Purpose 4.
  it('puts nothing away and asks nothing for what is worn', () => {
    const held = [weapon('Held 1', 1, true), weapon('Held 2', 1, true)];
    const coat = line('Waxed coat', { category: 'armour', details: { slot: 'armour' } });
    const horns = line('Horns', { details: { slot: 'worn', weapon: { damage: '1d4' } } });
    for (const on of [coat, horns]) expect(outcome(equipPlan(on, [...held, on]))).toEqual({ away: [], ask: [] });
  });

  // Purpose 4.
  it('follows the rule for a shield and a light put in hand', () => {
    const [maul, hook, spear] = [weapon('Bog maul', 2, true), weapon('Boat hook', 1, true), weapon('Reed spear', 1, true)];
    for (const on of [shield(false), torch(false)]) {
      expect(outcome(equipPlan(on, [maul, on]))).toEqual({ away: ['Bog maul'], ask: [] });
      expect(outcome(equipPlan(on, [hook, spear, on]))).toEqual({ away: [], ask: ['Boat hook', 'Reed spear'] });
    }
  });

  // Purpose 4.
  it('puts nothing away for a line already in hand', () => {
    const maul = weapon('Bog maul', 2, true);
    const knife = weapon('Eel knife', 1, true);
    expect(equipPlan(maul, [knife, maul])).toEqual({ putAway: [], ask: [], words: 'Bog maul in hand' });
  });

  // Purpose 5.
  it('says in its toast what it puts away', () => {
    const hook = weapon('Boat hook', 1, true);
    const maul = weapon('Bog maul', 2, false);
    expect(equipPlan(maul, [hook, shield(true), maul]).words).toBe('Bog maul in hand; Boat hook and Reed shield put away');
    expect(equipPlan(weapon('Eel knife', 1, false), []).words).toBe('Eel knife in hand');
  });

  // Purpose 5.
  it.each([
    { away: [], said: 'Eel knife in hand' },
    { away: ['Boat hook'], said: 'Eel knife in hand; Boat hook put away' },
    { away: ['Boat hook', 'Reed spear'], said: 'Eel knife in hand; Boat hook and Reed spear put away' },
  ])('says $said', ({ away, said }) => {
    expect(inHandWords({ name: 'Eel knife' }, away.map((name) => ({ name })))).toBe(said);
  });

  // Purpose 6.
  it.each([
    { first: 'a two-handed maul', firstHands: 2 },
    { first: 'a one-handed spear', firstHands: 1 },
  ])('counts no hands for $first the offer took off first: the knife stays, and nothing is asked', ({ firstHands }) => {
    const off = weapon('Reed spear', firstHands, true);
    const knife = weapon('Eel knife', 1, true);
    const hook = weapon('Boat hook', 1, false);
    expect(equipPlan(hook, [off, knife, hook], [off.id])).toEqual({ putAway: [], ask: [], words: 'Boat hook in hand' });
  });

  // Purpose 6.
  it('never names what the offer took off first among the put away, though the rest does not fit', () => {
    const off = weapon('Reed spear', 1, true);
    const knife = weapon('Eel knife', 1, true);
    const maul = weapon('Bog maul', 2, false);
    expect(equipPlan(maul, [off, knife, maul], [off.id]).words).toBe('Bog maul in hand; Eel knife put away');
  });

  // Purpose 7.
  it('asks about each of three things in hand, and only the one picked goes', () => {
    const [hook, spear, knife] = [weapon('Boat hook', 2, true), weapon('Reed spear', 1, true), weapon('Eel knife', 1, false)];
    const held = [hook, spear, shield(true)];
    expect(outcome(equipPlan(knife, [...held, knife]))).toEqual({ away: [], ask: ['Boat hook', 'Reed spear', 'Reed shield'] });
    expect(outcome(equipPlan(knife, [...held, knife], [], spear.id))).toEqual({ away: ['Reed spear'], ask: [] });
  });

  // Purpose 8.
  it('asks again when the one picked is no longer in hand', () => {
    const [hook, spear, gone, knife] = [weapon('Boat hook', 1, true), weapon('Reed spear', 1, true), weapon('Fen axe', 1, false), weapon('Eel knife', 1, false)];
    expect(outcome(equipPlan(knife, [hook, spear, gone, knife], [], gone.id))).toEqual({ away: [], ask: ['Boat hook', 'Reed spear'] });
  });

  // Purpose 9: the cases where the shield's line and the hands' lines give different answers.
  it.each([
    { what: 'a hand is free', beside: [] },
    { what: 'a weapon is in the other hand', beside: [weapon('Boat hook', 1, true)] },
    { what: 'the hands are already over-full', beside: [weapon('Boat hook', 1, true), torch(true)] },
  ])('puts a new shield in the place of the one in hand, and asks nothing, when $what', ({ beside }) => {
    const round = line('Round shield', { category: 'armour', details: { slot: 'shield' } });
    const plan = equipPlan(round, [...beside, shield(true), round]);
    expect(outcome(plan)).toEqual({ away: ['Reed shield'], ask: [] });
    expect(plan.words).toBe('Round shield in hand; Reed shield put away');
  });

  // Purpose 9.
  it('puts all away for a shield that needs both hands', () => {
    const wall = line('Wall shield', { category: 'armour', details: { slot: 'shield', hands: 2 } });
    expect(outcome(equipPlan(wall, [weapon('Boat hook', 1, true), shield(true), wall]))).toEqual({ away: ['Boat hook', 'Reed shield'], ask: [] });
  });

  // Purpose 9: one carried, one strapped to the back and one the offer took off first are not in hand.
  it('replaces only a shield that is in hand', () => {
    const round = line('Round shield', { category: 'armour', details: { slot: 'shield' } });
    const strapped = line('Back shield', { category: 'armour', equipped: true, details: { slot: 'worn' } });
    const off = shield(true);
    expect(outcome(equipPlan(round, [shield(false), strapped, weapon('Boat hook', 1, true), round]))).toEqual({ away: [], ask: [] });
    expect(outcome(equipPlan(round, [off, weapon('Boat hook', 1, true), round], [off.id]))).toEqual({ away: [], ask: [] });
  });

  // Purpose 9: a pack from before the rule.
  it('leaves two shields already held until the hands change', () => {
    const [reed, round, knife] = [shield(true), line('Round shield', { category: 'armour', equipped: true, details: { slot: 'shield' } }), weapon('Eel knife', 1, false)];
    const coat = line('Waxed coat', { category: 'armour', details: { slot: 'armour' } });
    expect(outcome(equipPlan(coat, [reed, round, coat]))).toEqual({ away: [], ask: [] });
    expect(outcome(equipPlan(knife, [reed, round, knife]))).toEqual({ away: [], ask: ['Reed shield', 'Round shield'] });
    expect(outcome(equipPlan(knife, [reed, round, knife], [], round.id))).toEqual({ away: ['Round shield'], ask: [] });
    // Over-full, only the one picked goes (purpose 7), a weapon too: the two shields stay.
    const hook = weapon('Boat hook', 1, true);
    expect(outcome(equipPlan(knife, [hook, reed, round, knife], [], hook.id))).toEqual({ away: ['Boat hook'], ask: [] });
    const third = line('Oak shield', { category: 'armour', details: { slot: 'shield' } });
    expect(outcome(equipPlan(third, [reed, round, third]))).toEqual({ away: ['Reed shield', 'Round shield'], ask: [] });
  });

  // Purpose 3.
  it.each([
    { hands: 2, is: 2 },
    { hands: 1, is: 1 },
    { hands: undefined, is: 1 },
    { hands: 0, is: 1 },
    { hands: 1.5, is: 1 },
    { hands: 'two', is: 1 },
  ])('reads hands $hands as $is', ({ hands, is }) => {
    expect(handsOf({ details: hands === undefined ? {} : { hands } })).toBe(is);
  });
});
