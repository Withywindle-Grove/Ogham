// The equip plan (LR-12, #1083; ap5-8), with the hands rule for Wield inside it (fx3-11, #822; docs/specs/fixes-loop-3.md,
// FX3-12, Seam 1). Invented names only.
// What it checks, in plain words:
//   1. The plan keeps the weapons in hand while all of them, the new one included, fit two hands, and otherwise puts every
//      other weapon in hand away: one hand, two hands, a weapon with no Hands, a second weapon and a third one.
//   2. Only weapons in hand count: a weapon carried, one worn ready (natural horns), a shield and a torch in hand stay.
//   3. An item's Hands is its pack's `hands`, a whole number of 1 or more, else 1.
//   4. The item sheet's Hold and Wear share the plan (sc-3): armour, a shield or a worn weapon put on puts nothing away,
//      and a line already in hand puts nothing away.
//   5. The plan's toast names each weapon put away (sc-4): "Eel knife in hand; Boat hook put away".
//   6. What the warning's offer took off first counts for no hands, so a weapon that fits beside the new one stays in
//      hand (#1021, #1098), and it is not put away again.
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
const names = (lines: InventoryLine[]) => lines.map((l) => l.name);

describe('the equip plan and two hands (fx3-11, LR-12)', () => {
  // Purpose 1.
  it.each([
    { what: 'one hand beside one hand keeps both', inHand: [1], wield: 1, away: [] },
    { what: 'two hands beside one hand puts the one-handed away', inHand: [1], wield: 2, away: ['Held 1'] },
    { what: 'one hand beside two hands puts the two-handed away', inHand: [2], wield: 1, away: ['Held 1'] },
    { what: 'no Hands beside no Hands keeps both (each counts one)', inHand: [undefined], wield: undefined, away: [] },
    { what: 'no Hands beside two hands puts the other away', inHand: [undefined], wield: 2, away: ['Held 1'] },
    { what: 'a second one-handed weapon keeps the first', inHand: [1], wield: undefined, away: [] },
    { what: 'a third one-handed weapon puts both away', inHand: [1, 1], wield: 1, away: ['Held 1', 'Held 2'] },
    { what: 'two hands with nothing in hand puts nothing away', inHand: [], wield: 2, away: [] },
  ])('$what', ({ inHand, wield, away }) => {
    const held = inHand.map((hands, i) => weapon(`Held ${i + 1}`, hands, true));
    const knife = weapon('Fen knife', wield, false);
    expect(names(equipPlan(knife, [...held, knife]).putAway)).toEqual(away);
  });

  // Purpose 2.
  it('counts only weapons in hand', () => {
    const carried = weapon('Carried spear', 2, false);
    const horns = line('Horns', { equipped: true, details: { slot: 'worn', weapon: { damage: '1d4' }, hands: 2 } });
    const shield = line('Reed shield', { category: 'armour', equipped: true, details: { slot: 'shield' } });
    const torch = line('Reed torch', { category: 'light', equipped: true, details: { lightTypeId: 'reed-torch' } });
    const maul = weapon('Bog maul', 2, false);
    expect(equipPlan(maul, [carried, horns, shield, torch, maul]).putAway).toEqual([]);
  });

  // Purpose 4.
  it('puts nothing away for what is not a weapon going into the hands', () => {
    const held = [weapon('Held 1', 1, true), weapon('Held 2', 1, true)];
    const coat = line('Waxed coat', { category: 'armour', details: { slot: 'armour' } });
    const shield = line('Reed shield', { category: 'armour', details: { slot: 'shield' } });
    const horns = line('Horns', { details: { slot: 'worn', weapon: { damage: '1d4' } } });
    for (const on of [coat, shield, horns]) expect(equipPlan(on, [...held, on]).putAway).toEqual([]);
  });

  // Purpose 4.
  it('puts nothing away for a line already in hand', () => {
    const maul = weapon('Bog maul', 2, true);
    const knife = weapon('Eel knife', 1, true);
    expect(equipPlan(maul, [knife, maul])).toEqual({ putAway: [], words: 'Bog maul in hand' });
  });

  // Purpose 5.
  it('says in its toast what it puts away', () => {
    const hook = weapon('Boat hook', 1, true);
    const spear = weapon('Reed spear', 1, true);
    const maul = weapon('Bog maul', 2, false);
    expect(equipPlan(maul, [hook, spear, maul]).words).toBe('Bog maul in hand; Boat hook and Reed spear put away');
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
  it.fails.each([
    { first: 'a two-handed maul', firstHands: 2, hands: 1, away: [], words: 'Boat hook in hand' },
    { first: 'a one-handed spear', firstHands: 1, hands: 1, away: [], words: 'Boat hook in hand' },
  ])('counts no hands for $first the offer took off first: the knife stays', ({ firstHands, hands, away, words }) => {
    const off = weapon('Reed spear', firstHands, true);
    const knife = weapon('Eel knife', 1, true);
    const hook = weapon('Boat hook', hands, false);
    const plan = equipPlan(hook, [off, knife, hook], [off.id]);
    expect({ away: names(plan.putAway), words: plan.words }).toEqual({ away, words });
  });

  // Purpose 6.
  it('never names what the offer took off first among the put away, though the rest does not fit', () => {
    const off = weapon('Reed spear', 1, true);
    const knife = weapon('Eel knife', 1, true);
    const maul = weapon('Bog maul', 2, false);
    expect(equipPlan(maul, [off, knife, maul], [off.id]).words).toBe('Bog maul in hand; Eel knife put away');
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
