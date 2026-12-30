// Add item's readers (spec pack-tab-lists-and-rules, The readers: Add item's table, the places an added thing can go;
// seam A; ticket LR-2 #1023). Purposes, in plain words:
//   Add item's table lists every attached pack's items that match, one row an item, the lowest pack first and the
//   homebrew last (85-C1: Setting, Zine, Homebrew), each with its pack's short name, its cost as words, its weight.
//   "You have N" counts what the character has of that item: every approved line of it, a stack by its number; a
//   line waiting for the GM counts for nothing.
//   The search, the packs ticked and the type each narrow the table; an item an option switches off is never listed.
//   The type group lists the types the items have, in the setting's itemCategories order.
//   The places for an added thing: At hand, Carried loose, Worn for a worn slot, each container whose kind takes it;
//   a full container stays listed and says it is full.
//   In hand is a place for a weapon or a shield while the hands it needs are free; containers stand by name.
//   Where it goes by itself (docs/specs/pack-tab.md, PKT10; #1883), the first that fits: a container made for it with room;
//   Worn for armour with none worn; In hand for a weapon with hands free; the first container with room; Carried loose.
//   Each line has a test where it and the next one give different answers.
// Invented packs, items, coins and numbers only (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { EncumbranceRules } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import type { ResolvedEntry } from '../library/stack.ts';
import { addItemRows, addItemTypes, addPlaces, packChoices, packsWords, type AddItemPack } from './addItemTable.ts';

const packs: AddItemPack[] = [
  { packId: 'pack-homebrew', shortName: 'Homebrew', priority: 1, kind: 'homebrew' },
  { packId: 'pack-zine', shortName: 'Zine', priority: 2, kind: 'supplement' },
  { packId: 'pack-setting', shortName: 'Setting', priority: 1, kind: 'setting' },
];

const item = (packId: string, id: string, name: string, data: Record<string, unknown> = {}, extra: Partial<ResolvedEntry> = {}): ResolvedEntry => ({
  kind: 'item',
  packEntryId: id,
  name,
  data: { category: 'gear', ...data },
  packId,
  entryId: `entry-${id}`,
  alsoIn: [],
  preferred: false,
  ...extra,
});

const items: ResolvedEntry[] = [
  item('pack-homebrew', 'paper-lantern', 'Paper lantern', { blurb: 'Lights a room; tears', value: { sh: 2 } }),
  item('pack-setting', 'storm-lantern', 'Storm lantern', { blurb: 'Hooded; burns oil', value: { cr: 10 }, weightCoin: 30 }),
  item('pack-zine', 'beam-lantern', 'Beam lantern', { value: { cr: 14 }, weightCoin: 35 }),
  item('pack-setting', 'reed-arrows', 'Reed arrows', { category: 'ammunition', weightCoin: 1 }),
  item('pack-setting', 'eel-spear', 'Eel spear', { category: 'weapon', weightCoin: 40 }),
  item('pack-zine', 'mire-lamp', 'Mire lamp', { category: 'gear' }, { optionOff: 'reed-option' }),
];

const setting = {
  itemCategories: new Map([
    ['weapon', { name: 'Weapons', order: 0 }],
    ['ammunition', { name: 'Ammunition', order: 1 }],
    ['gear', { name: 'Gear', order: 2 }],
  ]),
  rulesSets: [{ currency: [{ key: 'cr', label: 'crowns', valueInBase: 10 }, { key: 'sh', label: 'shells', valueInBase: 1 }] }],
};

let next = 0;
const line = (name: string, extra: Partial<InventoryLine> = {}): InventoryLine => ({
  id: `line-${++next}`,
  campaignId: 'campaign-reedmouth',
  actorId: 'actor-wren',
  locationId: null,
  libraryEntryId: null,
  name,
  category: 'gear',
  weightCoin: null,
  slots: null,
  stack: 1,
  qty: 1,
  containerLineId: null,
  version: 1,
  equipped: false,
  howGot: 'found',
  cost: '',
  notes: '',
  details: {},
  sourcePackId: null,
  sourceEntryId: null,
  chargesLeft: null,
  chargesHidden: false,
  chargesUsed: 0,
  spentShown: false,
  pinned: false,
  atHandHidden: false,
  approval: 'approved',
  perUnits: 1,
  baseArmourId: null,
  ...extra,
});

const all = { search: '', packs: null, type: null };

describe('Add item’s table', () => {
  // Purpose: three invented packs give one row an item, the lowest pack first and the homebrew last, each with its
  // pack's short name, its cost in the setting's coins, its weight and its words.
  it('lists every pack’s items in pack order with their pack names', () => {
    const rows = addItemRows(items, packs, { ...all, search: 'lantern' }, [], setting);
    expect(rows.map((r) => [r.name, r.pack])).toEqual([
      ['Storm lantern', 'Setting'],
      ['Beam lantern', 'Zine'],
      ['Paper lantern', 'Homebrew'],
    ]);
    expect(rows[0]).toMatchObject({ cost: '10 crowns', weightCoin: 30, words: 'Hooded; burns oil', type: 'gear' });
    expect(rows[2]).toMatchObject({ cost: '2 shells', weightCoin: null, words: 'Lights a room; tears' });
  });

  // Purpose: inside one pack the rows go by the setting's type order, then by name.
  it('orders one pack’s rows by type, then name', () => {
    const rows = addItemRows(items, packs, { ...all, packs: new Set(['pack-setting']) }, [], setting);
    expect(rows.map((r) => r.name)).toEqual(['Eel spear', 'Reed arrows', 'Storm lantern']);
  });

  // Purpose: "You have N" counts the character's approved lines of the item, by any id it went by, a stack by its
  // number; a line waiting for the GM and a line of another item count for nothing.
  it('counts what the character has of each item', () => {
    const lines = [
      line('Storm lantern', { sourceEntryId: 'storm-lantern' }),
      line('Reed arrows', { sourceEntryId: 'reed-arrows', qty: 18 }),
      line('Reed arrows', { libraryEntryId: 'entry-reed-arrows', qty: 4 }),
      line('Beam lantern', { sourceEntryId: 'beam-lantern', approval: 'pending' }),
      line('Old spear', { sourceEntryId: 'old-eel-spear' }),
    ];
    const renamed = items.map((e) => (e.packEntryId === 'eel-spear' ? { ...e, data: { ...e.data, replaces: ['old-eel-spear'] } } : e));
    const have = Object.fromEntries(addItemRows(renamed, packs, all, lines, setting).map((r) => [r.name, r.youHave]));
    expect(have).toEqual({ 'Storm lantern': 1, 'Reed arrows': 22, 'Beam lantern': 0, 'Paper lantern': 0, 'Eel spear': 1 });
  });

  // Purpose: the search (any case), the packs ticked and the type each narrow the table; an item switched off by an
  // option is never listed.
  it('narrows by search, packs and type, and leaves out what is off', () => {
    expect(addItemRows(items, packs, { ...all, search: 'LANTERN', packs: new Set(['pack-zine', 'pack-homebrew']) }, [], setting).map((r) => r.name)).toEqual([
      'Beam lantern',
      'Paper lantern',
    ]);
    expect(addItemRows(items, packs, { ...all, type: 'ammunition' }, [], setting).map((r) => r.name)).toEqual(['Reed arrows']);
    expect(addItemRows(items, packs, { ...all, search: 'lamp' }, [], setting)).toEqual([]);
    expect(addItemRows(items, packs, { ...all, packs: new Set() }, [], setting)).toEqual([]);
  });

  // Purpose: the type group lists the types the listed items have, in the setting's order, an unnamed one tidied.
  it('lists the types in the setting’s order', () => {
    const more = [...items, item('pack-zine', 'reed-flute', 'Reed flute', { category: 'reed-craft' })];
    expect(addItemTypes(more, setting.itemCategories)).toEqual([
      { id: 'weapon', name: 'Weapons' },
      { id: 'ammunition', name: 'Ammunition' },
      { id: 'gear', name: 'Gear' },
      { id: 'reed-craft', name: 'Reed craft' },
    ]);
  });
});

describe('the packs sheet (85-G3)', () => {
  // Purpose: the sheet lists each pack that has items in play, the lowest pack first and the homebrew last, with how
  // many items it has; an item an option switches off is not counted, and a pack with none is left out.
  it('lists the packs with items, in pack order, with their counts', () => {
    const named = packs.map((p) => ({ ...p, name: `${p.shortName} pack` }));
    const more = [...named, { packId: 'pack-empty', shortName: 'Empty', name: 'Empty pack', priority: 3, kind: 'supplement' }];
    expect(packChoices(items, more)).toEqual([
      { packId: 'pack-setting', name: 'Setting pack', count: 3 },
      { packId: 'pack-zine', name: 'Zine pack', count: 1 },
      { packId: 'pack-homebrew', name: 'Homebrew pack', count: 1 },
    ]);
  });

  // Purpose: the button names what is shown (pt-31): every pack ticked, or none chosen, is "All packs"; fewer is
  // the count, one pack its own name.
  it('names what the button shows', () => {
    const choices = packChoices(items, packs.map((p) => ({ ...p, name: `${p.shortName} pack` })));
    expect(packsWords(null, choices)).toBe('All packs');
    expect(packsWords(new Set(['pack-setting', 'pack-zine', 'pack-homebrew']), choices)).toBe('All packs');
    expect(packsWords(new Set(['pack-setting', 'pack-zine']), choices)).toBe('2 packs');
    expect(packsWords(new Set(['pack-zine']), choices)).toBe('Zine pack');
    expect(packsWords(new Set(), choices)).toBe('No packs');
  });
});

describe('the places an added thing can go', () => {
  const backpack = line('Backpack', { details: { container: { capacityCoin: 400 } } });
  const quiver = line('Quiver', { details: { container: { capacityCount: 24, holds: ['ammunition'] } } });
  const scrollCase = line('Scroll case', { details: { container: { capacityCount: 2, holds: ['scroll'] } } });

  // Purpose: At hand, Carried loose, Worn for a worn thing, then each container whose kind takes it.
  it('lists the places, a container of the wrong kind left out', () => {
    const { places } = addPlaces({ category: 'gear', slot: 'worn' }, [backpack, quiver, scrollCase], 'coin');
    expect(places.map((p) => p.kind === 'container' ? p.line?.name : p.kind)).toEqual(['atHand', 'carried', 'worn', 'Backpack']);
    expect(places[0]).toMatchObject({ pinned: true, equipped: false, containerLineId: null });
    expect(places[2]).toMatchObject({ pinned: false, equipped: true, containerLineId: null });
    expect(places[3]).toMatchObject({ containerLineId: backpack.id, full: false });
  });

  // Purpose: an item with no worn slot has no Worn place; a full container stays listed, marked full.
  it('keeps a full container, marked full', () => {
    const arrows = line('Reed arrows', { category: 'ammunition', qty: 24, containerLineId: quiver.id });
    const { places } = addPlaces({ category: 'ammunition', slot: '' }, [backpack, quiver, arrows], 'coin');
    expect(places.map((p) => p.kind === 'container' ? `${p.line?.name}${p.full ? ' (full)' : ''}` : p.kind)).toEqual(['atHand', 'carried', 'Backpack', 'Quiver (full)']);
  });

  // Where a thing goes by itself, said as its place's name.
  type Added = Parameters<typeof addPlaces>[0];
  const goes = (item: Added, lines: InventoryLine[], options?: Parameters<typeof addPlaces>[3], mode: 'coin' | 'armour' = 'coin') => {
    const { first } = addPlaces(item, lines, mode, options);
    return first.kind === 'container' ? first.line!.name : first.kind;
  };
  const gear: Added = { category: 'gear', slot: '' };
  const coat: Added = { category: 'armour', slot: 'armour' };
  const knife: Added = { category: 'weapon', slot: 'hand', details: { slot: 'hand', weapon: { damage: '1d4' } } };
  const pike: Added = { category: 'weapon', slot: 'hand', details: { slot: 'hand', hands: 2, weapon: { damage: '1d8' } } };
  const shield: Added = { category: 'armour', slot: 'shield', details: { slot: 'shield' } };
  const held = (name: string, details: Record<string, unknown> = {}) => line(name, { category: 'weapon', equipped: true, details: { slot: 'hand', ...details } });

  // Purpose: line 1 before 2, 3 and 4: a container made for a thing takes it before the body, the hands and a bag that
  // stands before it; full, it is passed over for the bag.
  it('starts on the container made for the type, while it has room', () => {
    const chest = line('Armour chest', { details: { container: { capacityCount: 1, holds: ['armour'] } } });
    const rack = line('Weapon rack', { details: { container: { capacityCount: 1, holds: ['weapon'] } } });
    expect(goes({ category: 'ammunition', slot: '' }, [backpack, quiver])).toBe('Quiver');
    expect(goes(coat, [backpack, chest])).toBe('Armour chest');
    expect(goes(knife, [backpack, rack])).toBe('Weapon rack');
    const arrows = line('Reed arrows', { category: 'ammunition', qty: 24, containerLineId: quiver.id });
    expect(goes({ category: 'ammunition', slot: '' }, [backpack, quiver, arrows])).toBe('Backpack');
  });

  // Purpose: line 2 before 4: armour goes on while none is worn, though a bag has room; with armour worn, or two suits at
  // once, it goes in the bag, so nothing worn is replaced. A coat carried, not worn, stops nothing.
  it('starts armour on Worn only while no armour is worn', () => {
    const own = (equipped: boolean) => line('Quilted coat', { category: 'armour', equipped, details: { slot: 'armour' } });
    expect(goes(coat, [backpack])).toBe('worn');
    expect(goes(coat, [backpack, own(false)])).toBe('worn');
    expect(goes(coat, [backpack, own(true)])).toBe('Backpack');
    expect(goes({ ...coat, qty: 2 }, [backpack])).toBe('Backpack');
  });

  // Purpose: line 3 before 4: a weapon or a shield goes in hand while the hands it needs are free, though a bag has room.
  // A held light and a held shield take a hand each; a two-handed weapon needs both; two at once need two.
  it('starts a weapon In hand only while the hands it needs are free', () => {
    const lantern = line('Storm lantern', { equipped: true, details: { slot: 'hand', lightTypeId: 'storm-lantern' } });
    const target = line('Reed shield', { category: 'armour', equipped: true, details: { slot: 'shield' } });
    expect(goes(knife, [backpack])).toBe('inHand');
    expect(goes(knife, [backpack, lantern])).toBe('inHand');
    expect(goes(knife, [backpack, lantern, target])).toBe('Backpack');
    expect(goes(knife, [backpack, held('Boat hook', { hands: 2 })])).toBe('Backpack');
    expect(goes(pike, [backpack])).toBe('inHand');
    expect(goes(pike, [backpack, lantern])).toBe('Backpack');
    expect(goes({ ...knife, qty: 2 }, [backpack])).toBe('inHand');
    expect(goes({ ...knife, qty: 3 }, [backpack])).toBe('Backpack');
    expect(goes(shield, [backpack, held('Reed spear')])).toBe('inHand');
    expect(goes(shield, [backpack, held('Reed spear'), lantern])).toBe('Backpack');
  });

  // Purpose (#2686): one shield at most: an added shield goes in the bag while a shield is in hand, though a hand is free,
  // and so do two at once; one that is only carried, or worn on the back, stops nothing, and a weapon still goes in hand.
  it('never starts a second shield In hand', () => {
    const own = (equipped: boolean, slot = 'shield') => line('Reed shield', { category: 'armour', equipped, details: { slot } });
    expect(goes(shield, [backpack, own(true)])).toBe('Backpack');
    expect(goes({ ...shield, qty: 2 }, [backpack])).toBe('Backpack');
    expect(goes(shield, [backpack, own(false)])).toBe('inHand');
    expect(goes(shield, [backpack, own(true, 'worn')])).toBe('inHand');
    expect(goes(knife, [backpack, own(true)])).toBe('inHand');
  });

  // Purpose: a weapon worn on the body, and one carried but not in hand, take no hand.
  it('counts only what is in hand against the hands', () => {
    const worn = line('Thorn gauntlets', { category: 'weapon', equipped: true, details: { slot: 'worn', weapon: { damage: '1d3' } } });
    const stowed = line('Eel knife', { category: 'weapon', details: { slot: 'hand' } });
    expect(goes(pike, [backpack, worn, stowed])).toBe('inHand');
  });

  // Purpose: pkb-17: armour or a weapon the class may not use is never put on: it goes in the bag, or loose with no room.
  it('never puts on what the class may not use', () => {
    for (const thing of [coat, knife, shield]) {
      expect(goes(thing, [backpack], { mayUse: false })).toBe('Backpack');
      expect(goes(thing, [], { mayUse: false })).toBe('carried');
    }
  });

  // Purpose: line 4 before 5: any other thing goes in the first container with room, by name; a full one is passed over;
  // with no room anywhere it is carried loose.
  it('starts any other thing in the first container with room, else Carried loose', () => {
    const pouch = line('Belt pouch', { details: { container: { capacityCoin: 45 } } });
    expect(goes({ ...gear, weightCoin: 40 }, [backpack, pouch])).toBe('Backpack');
    const anvil = line('Anvil', { weightCoin: 400, containerLineId: backpack.id });
    expect(goes({ ...gear, weightCoin: 40 }, [backpack, anvil, pouch])).toBe('Belt pouch');
    expect(goes({ ...gear, weightCoin: 50 }, [backpack, anvil, pouch])).toBe('carried');
    expect(goes(gear, [])).toBe('carried');
  });

  // Purpose: a container is carried itself, never put in another; an animal or a cart is not carried, so it goes in no bag.
  it('leaves a container and an animal out of the bags', () => {
    expect(goes({ ...gear, details: { container: { capacityCoin: 50 } } }, [backpack])).toBe('carried');
    expect(goes({ category: 'animal', slot: '', details: { animal: { name: 'Fen mule' } } }, [backpack], { rules: { separateCategories: [] } as unknown as EncumbranceRules })).toBe('carried');
  });

  // Purpose: a backpack with no room left by weight is full; a container waiting for the GM is no place.
  it('reads a full backpack by weight, and leaves out a waiting container', () => {
    const anvil = line('Anvil', { weightCoin: 400, containerLineId: backpack.id });
    const waiting = line('Reed basket', { approval: 'pending', details: { container: { capacityCoin: 50 } } });
    const { places } = addPlaces({ category: 'gear', slot: '', weightCoin: 10 }, [backpack, anvil, waiting], 'coin');
    expect(places.filter((p) => p.kind === 'container').map((p) => [p.line?.name, p.full])).toEqual([['Backpack', true]]);
  });

  // Purpose (F1, review of PR 1053): Add item and Move to read a container through one reader (`cannotTake`), so what
  // is being added counts: 4 arrows fit a quiver holding 20 of 24, 5 do not; a 30-coin thing does not fit 20 coins of
  // room, a 20-coin one does.
  it('counts what is being added, by count and by weight, as Move to does', () => {
    const arrows = line('Reed arrows', { category: 'ammunition', qty: 20, containerLineId: quiver.id });
    const quiverFull = (qty: number) => addPlaces({ category: 'ammunition', slot: '', qty }, [quiver, arrows], 'coin').places.find((p) => p.line === quiver)?.full;
    expect(quiverFull(4)).toBe(false);
    expect(quiverFull(5)).toBe(true);
    const kettle = line('Copper kettle', { weightCoin: 380, containerLineId: backpack.id });
    const packFull = (weightCoin: number) => addPlaces({ category: 'gear', slot: '', weightCoin }, [backpack, kettle], 'coin').places.find((p) => p.line === backpack)?.full;
    expect(packFull(20)).toBe(false);
    expect(packFull(30)).toBe(true);
  });

  // Purpose (delta review of PR 1053, finding 2): a bundle's weight is for the whole bundle (07), so one bundle of 6
  // torches that weighs 30 takes 30 coins of room, not 180: it fits the 50 coins of room left beside the kettle, and two
  // bundles (60) do not.
  it('weighs a bundle as one weight for the whole bundle', () => {
    const kettle = line('Copper kettle', { weightCoin: 350, containerLineId: backpack.id });
    const packFull = (bundles: number) =>
      addPlaces({ category: 'gear', slot: '', qty: bundles * 6, weightCoin: 30, perUnits: 6 }, [backpack, kettle], 'coin').places.find((p) => p.line === backpack)?.full;
    expect(packFull(1)).toBe(false);
    expect(packFull(2)).toBe(true);
  });

  // Purpose (F1): `holds` is read as Move to reads it: an empty list, or one of blanks, limits nothing.
  it('reads holds as Move to does', () => {
    const tin = line('Tin box', { details: { container: { capacityCoin: 50, holds: [] } } });
    const blanks = line('Reed box', { details: { container: { capacityCoin: 50, holds: [' '] } } });
    const { places } = addPlaces({ category: 'gear', slot: '' }, [tin, blanks], 'coin');
    expect(places.filter((p) => p.kind === 'container').map((p) => p.line?.name)).toEqual(['Reed box', 'Tin box']);
  });

  // Purpose: for the Party stash (no character) there is no At hand and no Worn: Carried loose, where a thing starts, and
  // the containers.
  it('gives the Party stash only Carried loose and its containers', () => {
    const { places, first } = addPlaces({ category: 'armour', slot: 'armour' }, [backpack], 'coin', { character: false });
    expect(places.map((p) => p.kind)).toEqual(['carried', 'container']);
    expect(first.kind).toBe('carried');
  });
});
