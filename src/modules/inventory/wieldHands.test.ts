// The hands rule for Wield (fx3-11, #822; docs/specs/fixes-loop-3.md, FX3-12, Seam 1). Invented names only.
// What it checks, in plain words:
//   1. Wield keeps the weapons in hand while all of them, the new one included, fit two hands, and otherwise puts every
//      other weapon in hand away: a table of 1 + 1, 1 + 2, 2 + 1, a weapon with no Hands, and three one-handed.
//   2. Only weapons in hand count: a weapon carried, one worn ready (natural horns), a shield and a torch in hand stay.
//   3. An item's Hands is its pack's `hands`, a whole number of 1 or more, else 1.
//   4. The item sheet's Hold and Wear share the rule (sc-3): armour, a shield or a worn weapon put on puts nothing away.
//   5. The toast names each weapon put away (sc-4): "Eel knife in hand; Boat hook put away".
import { describe, expect, it } from 'vitest';
import type { InventoryLine } from './inventory.ts';
import { handsOf, inHandWords, putAwayOnWield } from './wieldHands.ts';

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

describe('Wield and two hands (fx3-11)', () => {
  // Purpose 1.
  it.each([
    { what: '1 + 1 keeps both', inHand: [1], wield: 1, away: [] },
    { what: '1 + 2 puts the one-handed away', inHand: [1], wield: 2, away: ['Held 1'] },
    { what: '2 + 1 puts the two-handed away', inHand: [2], wield: 1, away: ['Held 1'] },
    { what: 'no Hands + no Hands keeps both (each counts one)', inHand: [undefined], wield: undefined, away: [] },
    { what: 'no Hands + 2 puts the other away', inHand: [undefined], wield: 2, away: ['Held 1'] },
    { what: 'a third one-handed weapon puts both away', inHand: [1, 1], wield: 1, away: ['Held 1', 'Held 2'] },
    { what: 'nothing in hand puts nothing away', inHand: [], wield: 2, away: [] },
  ])('$what', ({ inHand, wield, away }) => {
    const held = inHand.map((hands, i) => weapon(`Held ${i + 1}`, hands, true));
    const knife = weapon('Fen knife', wield, false);
    expect(names(putAwayOnWield(knife, [...held, knife]))).toEqual(away);
  });

  // Purpose 2.
  it('counts only weapons in hand', () => {
    const carried = weapon('Carried spear', 2, false);
    const horns = line('Horns', { equipped: true, details: { slot: 'worn', weapon: { damage: '1d4' }, hands: 2 } });
    const shield = line('Reed shield', { category: 'armour', equipped: true, details: { slot: 'shield' } });
    const torch = line('Reed torch', { category: 'light', equipped: true, details: { lightTypeId: 'reed-torch' } });
    const maul = weapon('Bog maul', 2, false);
    expect(putAwayOnWield(maul, [carried, horns, shield, torch, maul])).toEqual([]);
  });

  // Purpose 4.
  it('puts nothing away for what is not a weapon going into the hands', () => {
    const held = [weapon('Held 1', 1, true), weapon('Held 2', 1, true)];
    const coat = line('Waxed coat', { category: 'armour', details: { slot: 'armour' } });
    const shield = line('Reed shield', { category: 'armour', details: { slot: 'shield' } });
    const horns = line('Horns', { details: { slot: 'worn', weapon: { damage: '1d4' } } });
    for (const on of [coat, shield, horns]) expect(putAwayOnWield(on, [...held, on])).toEqual([]);
  });

  // Purpose 5.
  it.each([
    { away: [], said: 'Eel knife in hand' },
    { away: ['Boat hook'], said: 'Eel knife in hand; Boat hook put away' },
    { away: ['Boat hook', 'Reed spear'], said: 'Eel knife in hand; Boat hook and Reed spear put away' },
  ])('says $said', ({ away, said }) => {
    expect(inHandWords({ name: 'Eel knife' }, away.map((name) => ({ name })))).toBe(said);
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
