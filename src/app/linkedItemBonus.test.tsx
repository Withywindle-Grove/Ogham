// @vitest-environment jsdom
// The pop-up that a link to a thing opens says its bonus as the thing's own sheet does (#1019): Weapon, Damage and Bonus,
// a line each, by the sheet's reader (`itemFields`). Invented things only (hard rule 2). In plain words:
//   1. A magic weapon's lines are its sheet's, then what the sheet leaves out (its range, its qualities); armour's too.
//   2. A bonus the reader may not know is nowhere in the pop-up (hard rule 5); the GM reads it.
//   3. Ammunition says its bonus; a thing with no bonus, or one of 0, says none; a creature's lines stay as they were.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { itemFields } from '../modules/library/itemFields.ts';
import { layOutStatBlock } from '../modules/library/statBlockLayout.ts';
import { BookDetailPopUp } from './BookDetail.tsx';
import { linkDetail, type AtHandRead } from './placeLinesAtHand.ts';

afterEach(() => cleanup());

const PACK = 'pack-fen';
const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) => ({ packId: PACK, kind, packEntryId: id, name, data: { id, name, ...data } });
const rules = entry('rulesSet', 'fen-rules', 'Fen rules', { itemCategories: [{ id: 'strange-weapon', name: 'Strange weapon', unidentified: true }] });
const hook = { category: 'weapon', slot: 'hand', weapon: { damage: '1d8', range: '10 / 20 ft', qualities: ['Hooked'], magicBonus: 2 } };

/** The lines of the pop-up that a link to the thing opens, as its reader sees them. */
function linesOf(data: Record<string, unknown>, { gm = true, name = 'Heron hook' } = {}): [string, string][] {
  const read: AtHandRead = { packs: [{ packId: PACK, shortName: 'Fen' }], entries: [rules, entry('item', 'heron-hook', name, data)], gm };
  const detail = linkDetail({ kind: 'item', id: 'heron-hook', packId: '', label: 'the hook' }, PACK, read)!;
  render(<BookDetailPopUp detail={detail} onClose={() => undefined} />);
  const lines = [...screen.getByRole('dialog', { name }).querySelectorAll('dt')].map((dt): [string, string] => [dt.textContent, dt.nextElementSibling?.textContent ?? '']);
  cleanup();
  return lines;
}

describe('1. the lines of the thing’s own sheet', () => {
  // Purpose: the fault itself: "Damage 1d8, Magic bonus 2" ran on in one line, with no plus sign. Each has its own line now,
  // the very lines of the sheet, and nothing the pack wrote is lost.
  it('says Weapon, Damage and Bonus each on its own line, then the range and the qualities', () => {
    const lines = linesOf(hook);
    expect(lines).toEqual([['Weapon', 'Heron hook'], ['Damage', '1d8'], ['Bonus', '+2'], ['Range', '10 / 20 ft'], ['Qualities', 'Hooked'], ['Category', 'Weapon'], ['Slot', 'Hand']]);
    expect(lines.slice(0, 3)).toEqual(itemFields({ name: 'Heron hook', data: hook }).lines.map((l) => [l.label, l.value]));
  });

  // Purpose: armour says its bonus by the sheet's word, and keeps both armour classes the pack gives.
  it('says a suit’s Armour bonus, and keeps its armour classes', () => {
    expect(linesOf({ category: 'armour', slot: 'armour', armour: { ac: 5, aac: 14, type: 'light', magicBonus: 1 } })).toEqual([
      ['Armour', 'Light'],
      ['Armour bonus', '+1'],
      ['AC', '5'],
      ['Ascending AC', '14'],
      ['Category', 'Armour'],
      ['Slot', 'Armour'],
    ]);
  });

  // Purpose: messy: a bonus of 999 and a weapon whose damage is its modes' come through.
  it('reads +999, and the damage of the first mode', () => {
    const lines = linesOf({ category: 'weapon', weapon: { modes: { button: 'grip', list: [{ id: 'stab', name: 'Stab', damage: '1d4' }] }, magicBonus: 999 } });
    expect(lines.slice(0, 3)).toEqual([['Weapon', 'Heron hook'], ['Damage', '1d4'], ['Bonus', '+999']]);
  });
});

describe('2. a bonus that is not told (hard rule 5)', () => {
  const hidden: [string, Record<string, unknown>][] = [
    ['starts unidentified by its own word', { ...hook, startsUnidentified: true }],
    ['starts unidentified by its category', { ...hook, category: 'strange-weapon' }],
    ['is cursed', { ...hook, cursed: true }],
    ['has a minus bonus', { ...hook, weapon: { ...hook.weapon, magicBonus: -2 } }],
    ['has a bonus against some foes', { ...hook, startsUnidentified: true, weapon: { ...hook.weapon, bonusVs: [{ against: 'eels', bonus: 2 }] } }],
    ['is a cursed suit', { category: 'armour', slot: 'armour', cursed: true, armour: { aac: 14, magicBonus: 2 } }],
    ['is strange ammunition', { category: 'ammunition', startsUnidentified: true, weapon: { magicBonus: 2 } }],
    ['says its bonus in words', { ...hook, startsUnidentified: true, bonus: '+2 to saves' }],
  ];

  // Purpose: the database sends a player such a thing as its face, which a link does not open (linkToFace.test.tsx). If one
  // came whole all the same, its pop-up still says no bonus.
  it.each(hidden)('is nowhere in a player’s pop-up of a thing that %s', (_, data) => {
    expect(linesOf(data, { gm: false }).filter((line) => /bonus|[+−-]2|eels/i.test(line.join(' ')))).toEqual([]);
  });

  // Purpose: the GM reads the bonus of such a thing, as before, now by the sheet's word and sign.
  it('is in the GM’s', () => {
    expect(linesOf({ ...hook, startsUnidentified: true })).toContainEqual(['Bonus', '+2']);
    expect(linesOf({ ...hook, cursed: true, weapon: { damage: '1d8', magicBonus: -2 } })).toContainEqual(['Bonus', '−2']);
  });

  // Purpose: a player's pop-up of a plain magic thing, which nothing hides, says its bonus.
  it('hides nothing of a thing that is known from the start', () => {
    expect(linesOf(hook, { gm: false })).toContainEqual(['Bonus', '+2']);
  });
});

describe('3. other things and creatures', () => {
  // Purpose: ammunition is no weapon in its own right, and still says its bonus.
  it('says the bonus of ammunition', () => {
    expect(linesOf({ category: 'ammunition', weapon: { magicBonus: 1 } })).toEqual([['Bonus', '+1'], ['Category', 'Ammunition']]);
  });

  // Purpose: no bonus, and one of 0, give no Bonus line; a thing with no weapon or armour reads as it did.
  it('says none where there is none', () => {
    for (const weapon of [{ damage: '1d6' }, { damage: '1d6', magicBonus: 0 }]) expect(linesOf({ category: 'weapon', weapon })).toEqual([['Weapon', 'Heron hook'], ['Damage', '1d6'], ['Category', 'Weapon']]);
    expect(linesOf({ category: 'gear', weightCoin: 50 })).toEqual([['Category', 'Gear'], ['Weight (coins)', '50']]);
  });

  // Purpose: a creature's own lines are not read as a thing's.
  it('leaves a creature’s lines as they were', () => {
    expect(layOutStatBlock({ name: 'Bog lurker', weapon: { damage: '1d8', magicBonus: 2 } }, null).rest).toEqual([{ label: 'Weapon', value: 'Damage 1d8, Magic bonus 2' }]);
  });
});
