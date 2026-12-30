// Where a starting kit's things land (ruled 2026-10-26): worn, in hand, carried or in the backpack, by Add item's rules.
import { describe, expect, it } from 'vitest';
import { kitGroups, placeKit, type KitPiece } from './kitPlaces.ts';

const piece = (name: string, data: Record<string, unknown> = {}, qty = 1): KitPiece<string> => ({ item: name, name, qty, data });
const where = (placed: ReturnType<typeof placeKit<string>>) => placed.map((p) => [p.name, p.place, p.why ?? '']);
const anything = () => null;

describe('placing a kit', () => {
  it('puts containers first, wears one armour, holds what fits two hands, and the rest goes in the backpack', () => {
    const placed = placeKit(
      [
        piece('Quilted coat', { slot: 'armour' }),
        piece('Spare coat', { slot: 'armour' }),
        piece('Hooked staff', { slot: 'hand', hands: 2 }),
        piece('Round shield', { slot: 'shield' }),
        piece('Reed lamp', {}, 2),
        piece('Backpack', { container: {} }),
      ],
      anything,
    );
    expect(where(placed)).toEqual([
      ['Backpack', 'carried', ''],
      ['Quilted coat', 'worn', ''],
      ['Spare coat', 'container', ''],
      ['Hooked staff', 'hand', ''],
      ['Round shield', 'container', ''],
      ['Reed lamp', 'container', ''],
    ]);
  });

  it('a one-handed weapon and a shield both go in hand; a stack of weapons is stowed', () => {
    const placed = placeKit([piece('Eel spear', { slot: 'hand' }), piece('Round shield', { slot: 'shield' }), piece('Dart', { slot: 'hand' }, 5)], anything);
    expect(where(placed)).toEqual([
      ['Eel spear', 'hand', ''],
      ['Round shield', 'hand', ''],
      ['Dart', 'carried', ''],
    ]);
  });

  it("what the class can't use is stowed with the reason, and doesn't take the slot", () => {
    const check = (p: KitPiece<string>) => (p.name === 'Plate coat' ? "Lantern Warden can't use Plate coat." : null);
    const placed = placeKit([piece('Plate coat', { slot: 'armour' }), piece('Quilted coat', { slot: 'armour' })], check, { armour: false, shield: false, hands: 0, container: true });
    expect(where(placed)).toEqual([
      ['Plate coat', 'container', "Lantern Warden can't use Plate coat."],
      ['Quilted coat', 'worn', ''],
    ]);
  });

  it('what the character already wears and holds counts', () => {
    const placed = placeKit([piece('Quilted coat', { slot: 'armour' }), piece('Hooked staff', { slot: 'hand', hands: 2 })], anything, { armour: true, shield: false, hands: 1, container: false });
    expect(where(placed)).toEqual([
      ['Quilted coat', 'carried', ''],
      ['Hooked staff', 'carried', ''],
    ]);
  });

  // Purpose (#2686): one shield at most: a kit's second shield, and one beside a shield already in hand, is stowed though a
  // hand is free, so the weapon after it still goes in hand.
  it('holds one shield at most', () => {
    const shields = [piece('Round shield', { slot: 'shield' }), piece('Reed shield', { slot: 'shield' }), piece('Eel spear', { slot: 'hand' })];
    expect(where(placeKit(shields, anything))).toEqual([
      ['Round shield', 'hand', ''],
      ['Reed shield', 'carried', ''],
      ['Eel spear', 'hand', ''],
    ]);
    expect(where(placeKit(shields, anything, { armour: false, shield: true, hands: 1, container: true }))).toEqual([
      ['Round shield', 'container', ''],
      ['Reed shield', 'container', ''],
      ['Eel spear', 'hand', ''],
    ]);
  });

  // Purpose (#2686's review): a kit's shield takes a hand as any held thing does, so what comes after it is stowed once the
  // hands are full.
  it('counts the hand its shield takes', () => {
    const shield = piece('Round shield', { slot: 'shield' });
    expect(where(placeKit([piece('Eel spear', { slot: 'hand' }), shield, piece('Eel knife', { slot: 'hand' })], anything))).toEqual([
      ['Eel spear', 'hand', ''],
      ['Round shield', 'hand', ''],
      ['Eel knife', 'carried', ''],
    ]);
    expect(where(placeKit([shield, piece('Hooked staff', { slot: 'hand', hands: 2 })], anything))).toEqual([
      ['Round shield', 'hand', ''],
      ['Hooked staff', 'carried', ''],
    ]);
  });

  // Purpose (#2686): a shield the class can't use takes no place: the next one still goes in hand.
  it('counts no shield that was not put in hand', () => {
    const check = (p: KitPiece<string>) => (p.name === 'Wall shield' ? 'Too heavy.' : null);
    expect(where(placeKit([piece('Wall shield', { slot: 'shield' }), piece('Reed shield', { slot: 'shield' })], check))).toEqual([
      ['Wall shield', 'carried', 'Too heavy.'],
      ['Reed shield', 'hand', ''],
    ]);
  });

  it('groups by place for Show all, naming the backpack, and leaves out empty groups', () => {
    const placed = placeKit([piece('Eel spear', { slot: 'hand' }), piece('Reed lamp'), piece('Sack', { container: {} })], anything);
    expect(kitGroups(placed, 'Sack').map((g) => [g.name, g.pieces.map((p) => p.name)])).toEqual([
      ['Worn and held', ['Eel spear']],
      ['Carried', ['Sack']],
      ['In the sack', ['Reed lamp']],
    ]);
    expect(kitGroups(placeKit([piece('Reed lamp')], anything), null).map((g) => g.name)).toEqual(['Carried']);
  });

  // Purpose (words rule 13, Francis, 26 Nov): a backpack whose name starts with "The" keeps its own article in the
  // heading, never "In the the old satchel".
  it('names a "The …" backpack without doubling its article', () => {
    const placed = placeKit([piece('Reed lamp'), piece('The Old Satchel', { container: {} })], anything);
    expect(kitGroups(placed, 'The Old Satchel').map((g) => g.name)).toEqual(['Carried', 'In the old satchel']);
  });
});
