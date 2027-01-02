// B15 (page 30, HM1 to HM5): the setting a hoard is read by, and the words of what was sent. Its sheet is Treasure here
// (TreasureHere.test.tsx, foundTreasure.test.tsx); its piece on the old place card went with that card (#1693). Invented
// things.
import { describe, expect, it } from 'vitest';
import { hoardRows } from '../modules/expedition/hoard.ts';
import { sendOf } from '../modules/expedition/findSend.ts';
import { hoardSettingOf, sentPieceWords, treasureIcon } from './HoardSheet.tsx';

const names: Record<string, string> = { wren: 'Wren', ash: 'Ash' };
const nameOf = (id: string) => names[id] ?? 'someone';

describe('the icon before a treasure', () => {
  // Purpose (#2579): a flask of oil filed under light, with attack numbers for a throw, is a flask and no sword; a lamp
  // named after its oil is a light; a weapon, one with no category and a magic one too, keeps the sword. A thing with no
  // attack numbers is no flask for the word "oil" in its name.
  it('draws gear that can be thrown as gear', () => {
    const icon = (name: string, data: Record<string, unknown>) => treasureIcon({ kind: 'thing' }, { packId: 'pack-reed', kind: 'item', packEntryId: 'it', name, data });
    const weapon = { damage: '1d8' };
    expect([icon('Oil flask', { category: 'light', weapon }), icon('Oil lamp', { category: 'light', lightTypeId: 'lamp' }), icon('Rushlight', { category: 'light' }), icon('Fen grenade', { category: 'gear', weapon })]).toEqual(['round-bottom-flask', 'torch', 'torch', 'knapsack']);
    expect([icon('Reed spear', { category: 'weapon', weapon }), icon('Reed spear', { weapon }), icon('Bright pike', { category: 'magic-misc', weapon, baseId: 'pike' }), icon('Moon pike', { category: 'magic-misc', weapon })]).toEqual(['broadsword', 'broadsword', 'broadsword', 'broadsword']);
    expect([icon('Oil painting of a heron', { category: 'art' }), icon('Oil lamp', { category: 'light' })]).toEqual(['knapsack', 'torch']);
  });
});

describe("the setting a hoard reads", () => {
  // Purpose: an item kept only because a character still holds it (marked removed, #316) is no longer the pack's, so a
  // find in a hoard is never matched to it (review of spec supplement-import, finding 4).
  it('leaves out a kept, removed item', () => {
    const item = (id: string, removed?: true) => ({ packId: 'pack-reed', kind: 'item' as const, packEntryId: id, name: id, data: {}, entryId: `row-${id}`, ...(removed ? { removed } : {}) });
    const setting = hoardSettingOf([item('hooded-lantern'), item('mud-boots', true)], []);
    expect([...setting.items]).toEqual(['hooded-lantern']);
    expect([...setting.libraryIds.keys()]).toEqual(['hooded-lantern']);
  });

  // Purpose (EB5, #802): a find that names the setting's item (`itemRef`, "<meta.id>:<id>") is given as that library
  // entry, so its weight counts, with the find's words as its look (#2285); one of a pack not attached goes as a one-off
  // by its words, as built.
  it("gives a find named from the setting as the setting's own item", () => {
    const flask = { packId: 'pack-isle', kind: 'item' as const, packEntryId: 'oil-flask', name: 'Flask of lamp oil', data: { weight: 1 }, entryId: 'row-oil-flask' };
    const setting = hoardSettingOf([flask], [], [{ packId: 'pack-isle', refId: 'saltwick' }]);
    const place = {
      treasure: [
        { text: 'Eight flasks of lamp oil, dry.', itemRef: 'saltwick:oil-flask', qty: 8 },
        { text: 'A rag doll.', itemRef: 'farshore:rag-doll' },
      ],
    };
    const crate = hoardRows({ kind: 'treasure', text: 'Eight flasks of lamp oil, dry.' }, place, setting.coins, setting.items);
    expect(sendOf(crate.rows, setting.libraryIds).things).toEqual([{ libraryEntryId: 'row-oil-flask', look: 'Eight flasks of lamp oil, dry.', qty: 8 }]);
    const doll = hoardRows({ kind: 'treasure', text: 'A rag doll.' }, place, setting.coins, setting.items);
    expect(sendOf(doll.rows, setting.libraryIds).things).toEqual([{ name: 'A rag doll.', qty: 1 }]);
  });

  // Purpose (#2048): two packs that each list a coin: the top pack's word is read, in whatever order their entries came;
  // a rules set marked as switched off gives none.
  it('reads the coins by the order of the packs, and by no rules set switched off', () => {
    const rules = (packId: string, label: string, optionOff?: string) => ({ packId, kind: 'rulesSet' as const, packEntryId: `${packId}-rules`, name: 'Rules', data: { currency: [{ key: 'ring', label, valueInBase: 1 }] }, ...(optionOff ? { optionOff } : {}) });
    const packs = [{ packId: 'pack-top' }, { packId: 'pack-low' }];
    const [top, low] = [rules('pack-top', 'rings'), rules('pack-low', 'loops')];
    for (const entries of [[top, low], [low, top]]) expect(hoardSettingOf(entries, [], packs).coins.map((c) => c.label)).toEqual(['rings']);
    expect(hoardSettingOf([rules('pack-top', 'rings', 'ring-money=on'), low], [], packs).coins.map((c) => c.label)).toEqual(['loops']);
  });

  // Purpose (KG-6, P-7): the setting tells the hoard each item's bundle, by its bare id and by the setting's "<meta.id>:
  // <id>", so a find of one bundle of ten reed arrows sends ten; an item with no bundle, or one that isn't a whole
  // number over 1, counts one.
  it("tells the hoard each item's bundle", () => {
    const arrows = { packId: 'pack-isle', kind: 'item' as const, packEntryId: 'reed-arrow', name: 'Arrow', data: { bundle: 10 }, entryId: 'row-reed-arrow' };
    const odd = { packId: 'pack-isle', kind: 'item' as const, packEntryId: 'odd-bundle', name: 'Odd bundle', data: { bundle: 2.5 }, entryId: 'row-odd' };
    const setting = hoardSettingOf([arrows, odd], [], [{ packId: 'pack-isle', refId: 'saltwick' }]) as ReturnType<typeof hoardSettingOf> & { bundles: ReadonlyMap<string, number> };
    const rowsWith = hoardRows as (p: { kind: string; text: string }, place: Record<string, unknown>, coins: ReturnType<typeof hoardSettingOf>['coins'], items: ReadonlySet<string>, bundles: ReadonlyMap<string, number>) => ReturnType<typeof hoardRows>;
    const place = {
      treasure: [
        { text: 'A quiver of reed arrows.', itemId: 'reed-arrow' },
        { text: 'Two quivers, by the setting.', itemRef: 'saltwick:reed-arrow', qty: 2 },
        { text: 'An odd bundle.', itemId: 'odd-bundle', qty: 3 },
      ],
    };
    const sends = (text: string) => sendOf(rowsWith({ kind: 'treasure', text }, place, setting.coins, setting.items, setting.bundles).rows, setting.libraryIds).things;
    expect(sends('A quiver of reed arrows.')).toEqual([{ libraryEntryId: 'row-reed-arrow', look: 'A quiver of reed arrows.', qty: 10 }]);
    expect(sends('Two quivers, by the setting.')).toEqual([{ libraryEntryId: 'row-reed-arrow', look: 'Two quivers, by the setting.', qty: 20 }]);
    expect(sends('An odd bundle.')).toEqual([{ libraryEntryId: 'row-odd', look: 'An odd bundle.', qty: 3 }]);
  });
});

describe('the words of what was sent (sf-8; page 44, TR1)', () => {
  // Purpose: a sent thing's line names where it went, a character or the party stash, and the turn of the send when it is
  // known (TR1, "Sent to Wren, turn 3.").
  it("words a sent thing's line", () => {
    expect(sentPieceWords('wren', nameOf)).toBe('Sent to Wren.');
    expect(sentPieceWords(null, nameOf)).toBe('In the party stash.');
    expect(sentPieceWords('wren', nameOf, 'turn 3')).toBe('Sent to Wren, turn 3.');
    expect(sentPieceWords(null, nameOf, 'turn 3')).toBe('In the party stash, turn 3.');
  });
});
