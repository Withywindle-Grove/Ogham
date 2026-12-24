import { describe, expect, it } from 'vitest';
import { combineEncumbrance } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { amountText, atHandAction, packRowLine, rowWeight, atHandLines, inWeaponBlock, lightCarriesUse, oneUpVerb, countWords, groupPack, markerOf, possessive, roomLeft, shownName, sparkShown, stackable, typeHidden, wornText } from './packView.ts';

// Invented items only (hard rule 2).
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
const rules = combineEncumbrance([{ treasureWeights: { gem: 1, trinket: null } }]);

describe('words for some of a stack (words batch 1, ruled 2026-10-26)', () => {
  it("uses the pack's unitName and pluralName, else the name and ×N", () => {
    const torch = line('Torch', { details: { unitName: 'torch', pluralName: 'torches' } });
    expect(countWords(torch, 1)).toBe('torch');
    expect(countWords(torch, 3)).toBe('3 torches');
    expect(countWords(line('Reed arrow'), 3)).toBe('Reed arrow ×3');
    expect(countWords(line('Lantern'), 1)).toBe('Lantern');
  });

  it('a name stored in lower case shows with a capital first letter; the unit words stay as the pack wrote them', () => {
    // Purpose: the display guard: "bog candle" reads "Bog candle", and "Bog candle ×3" for more, never "bog candle ×3".
    expect(shownName('bog candle')).toBe('Bog candle');
    expect(shownName('Eel trap')).toBe('Eel trap');
    expect(shownName('')).toBe('');
    expect(countWords(line('bog candle'), 3)).toBe('Bog candle ×3');
    expect(countWords(line('bog candle'), 1)).toBe('Bog candle');
    expect(countWords(line('Torch', { details: { unitName: 'torch' } }), 1)).toBe('torch');
  });
});

describe('room left in a container (B19)', () => {
  const sack = line('Sack', { details: { container: { capacityCoin: 200, capacitySlots: 4 } } });
  const inside = [line('Rope', { containerLineId: sack.id, weightCoin: 10, slots: 1, qty: 3, stack: 1 }), line('Chalk', { containerLineId: sack.id, weightCoin: 1, slots: 1, qty: 5, stack: 10 })];
  it('subtracts what is inside, in coins or slots; nothing in other modes or without a capacity', () => {
    expect(roomLeft(sack, [sack, ...inside], 'coin')).toEqual({ left: 165, of: 200 });
    expect(roomLeft(sack, [sack, ...inside], 'slot')).toEqual({ left: 0, of: 4 });
    expect(roomLeft(sack, [sack, ...inside], 'armour')).toBeNull();
    expect(roomLeft(line('Basket', { details: { container: {} } }), [], 'coin')).toBeNull();
  });
});

describe('the Pack screen’s groups (05: by where things are carried)', () => {
  const sack = line('Sack', { details: { container: { capacityCoin: 200 } } });
  const satchel = line('Satchel', { details: { container: { capacityCoin: 100 } } });
  const lines = [
    line('Quilted coat', { equipped: true, details: { slot: 'armour' } }),
    sack,
    line('Pearls', { category: 'gem', qty: 3, containerLineId: sack.id }),
    line('Chalk', { containerLineId: satchel.id }),
    satchel,
    line('Rope'),
  ];

  it('worn and in hand, then one group per container, then everything carried loose; A–Z in each group', () => {
    const groups = groupPack(lines, 'coin', combineEncumbrance([{ ...rules, containers: 'add' }]));
    expect(groups.map((g) => [g.title, g.note ?? '', g.lines.map((l) => l.name)])).toEqual([
      ['Worn and in hand', '', ['Quilted coat']],
      ['In the Sack', 'adds capacity', ['Pearls']],
      ['In the Satchel', 'adds capacity', ['Chalk']],
      ['Carried', '', ['Rope', 'Sack', 'Satchel']],
    ]);
    expect(groupPack(lines, 'coin', rules)[1]!.note).toBe('holds things; doesn’t add capacity');
  });

  // Purpose: a container whose name starts with "The" heads its group "In The Old Satchel", never "In the The …"
  // (words rule 13).
  it('a container named "The Old Satchel" heads its group "In The Old Satchel"', () => {
    const old = line('The Old Satchel', { details: { container: { capacityCoin: 100 } } });
    const groups = groupPack([old, line('Chalk', { containerLineId: old.id })], 'coin', rules);
    expect(groups.map((g) => g.title)).toContain('In The Old Satchel');
  });

  it('armour mode: treasure stays where it is, marked counted; ordinary gear goes in a collapsed Gear group', () => {
    const groups = groupPack(lines, 'armour', rules);
    expect(groups.map((g) => [g.title, g.collapsible ?? false, g.lines.map((l) => l.name)])).toEqual([
      ['Worn and in hand', false, ['Quilted coat']],
      ['In the Sack', false, ['Pearls']],
      ['Gear', true, ['Chalk', 'Rope', 'Sack', 'Satchel']],
    ]);
  });

  it('things that are not carried go in an "Other" section, one group per category; with no list, animal and vehicle blocks count', () => {
    const mule = { ...line('Mule'), category: 'animal' };
    const cart = { ...line('Cart'), category: 'vehicle', details: { vehicle: { capacityCoin: 4000 } } };
    const listed = combineEncumbrance([{ ...rules, separateCategories: ['animal', 'vehicle'] }]);
    expect(groupPack([line('Rope'), mule, cart], 'coin', listed, (id) => (id === 'animal' ? 'Animals' : 'Vehicles')).map((g) => [g.title, g.other ?? false, g.lines.map((l) => l.name)])).toEqual([
      ['Carried', false, ['Rope']],
      ['Animals', true, ['Mule']],
      ['Vehicles', true, ['Cart']],
    ]);
    // No list in the rules set: only the vehicle block marks it.
    expect(groupPack([line('Rope'), mule, cart], 'coin', rules).map((g) => g.title)).toEqual(['Carried', 'vehicle']);
  });

  // Purpose: the stash's own screen heads its loose things "Loose" (pk-4, frame PK4), then one "In the …" per container.
  it('the Party stash has only its containers: loose things first under "Loose", then "In the …" per container (N18, PK4)', () => {
    const mule = { ...line('Mule'), category: 'animal' };
    const listed = combineEncumbrance([{ ...rules, separateCategories: ['animal'] }]);
    const stash = [...lines.map((l) => ({ ...l, equipped: false })), mule];
    for (const mode of ['coin', 'armour', 'slot', 'none'] as const) {
      expect(groupPack(stash, mode, listed, (id) => id, { stash: true }).map((g) => [g.title, g.collapsible ?? false, g.other ?? false, g.lines.map((l) => l.name)])).toEqual([
        ['Loose', false, false, ['Mule', 'Quilted coat', 'Rope', 'Sack', 'Satchel']],
        ['In the Sack', false, false, ['Pearls']],
        ['In the Satchel', false, false, ['Chalk']],
      ]);
    }
    expect(groupPack([], 'coin', rules, (id) => id, { stash: true })).toEqual([]);
  });

  it('leaves out empty groups', () => {
    expect(groupPack([line('Rope')], 'coin', rules).map((g) => g.title)).toEqual(['Carried']);
    expect(groupPack([], 'coin', rules)).toEqual([]);
  });
});

describe('a row', () => {
  it('marks magic and treasure, from the category', () => {
    expect(markerOf(line('Pearls', { category: 'gem' }), rules)).toBe('treasure');
    expect(markerOf(line('Glow wand', { category: 'magic-wand' }), rules)).toBe('magic');
    expect(markerOf(line('Rope'), rules)).toBeNull();
  });

  // Purpose: the spark waits for the GM (MG-4 #1034, pt-25; 85-F1, 85-F1b): a hidden magic item looks plain to a player
  // until the GM tells "magic", then keeps it; a magic item never hidden has it; the GM sees it always.
  describe('the spark (MG-4)', () => {
    const ring = (over: Partial<InventoryLine> = {}) => line('Plain silver ring', { category: 'magic-ring', identified: false, revealedFields: [], ...over });

    it('hides the spark from a player while "magic" is untold', () => {
      expect(sparkShown(ring(), false)).toBe(false);
      expect(markerOf(ring(), rules)).toBeNull();
      expect(markerOf(ring(), rules, { gm: false })).toBeNull();
    });

    it('shows the spark to a player once the GM tells "magic", and with the true name told too', () => {
      expect(sparkShown(ring({ revealedFields: ['magic'] }), false)).toBe(true);
      expect(markerOf(ring({ identified: true, revealedFields: ['magic', 'name'] }), rules)).toBe('magic');
    });

    it('shows the spark once "magic" is told on a magic item whose category says nothing (a bonus sword)', () => {
      expect(markerOf(line('Old sword', { category: 'weapon', identified: false, revealedFields: ['magic'] }), rules)).toBe('magic');
    });

    it('hides it again from a player when the GM shuts the spark while the true name stays told (B5, B6)', () => {
      expect(markerOf(ring({ identified: true, revealedFields: ['name'] }), rules)).toBeNull();
    });

    it('shows the spark on a magic item that was never hidden', () => {
      expect(markerOf(line('Glow wand', { category: 'magic-wand', identified: true, revealedFields: [] }), rules)).toBe('magic');
      expect(markerOf(line('Glow wand', { category: 'magic-wand' }), rules)).toBe('magic');
    });

    it('always shows the spark to the GM, hidden or not', () => {
      expect(sparkShown(ring(), true)).toBe(true);
      expect(markerOf(ring(), rules, { gm: true })).toBe('magic');
      expect(markerOf(ring({ identified: true, revealedFields: ['name'] }), rules, { gm: true })).toBe('magic');
    });

    // Purpose (#1674; scene-build SB4): a pack's magic item shown row by row has the spark from its first shown row,
    // before its type's own mark; with none shown it looks plain.
    it('shows the spark on an item with a row shown, whatever its type', () => {
      const shown = line('Pearls', { category: 'gem', magicShown: [] });
      expect(sparkShown(shown, false)).toBe(true);
      expect(markerOf(shown, rules)).toBe('magic');
      expect(markerOf(line('Pearls', { category: 'gem' }), rules)).toBe('treasure');
    });

    // Purpose (review of PR 1060, finding 1, second delta finding 3, third delta finding 3; pt-25; Francis's ruling (b)
    // of 20 Dec): a player reads no type on a thing still hidden, whatever category its line carries (the face's "ring"
    // as the database sends it, or the true one), so a plain unidentified thing says none either; once "magic" is told,
    // on one never hidden, or with the true name told (the line then carries the face's category, "Type Ring"), the type
    // shows; the GM always reads it.
    it('leaves the type out for a player while the thing is not identified and its magic untold, whatever its category', () => {
      expect(typeHidden(ring(), false)).toBe(true);
      expect(typeHidden(ring({ category: 'ring' }), false)).toBe(true);
      expect(typeHidden(line('Rope', { identified: false }), false)).toBe(true);
      expect(typeHidden(ring({ identified: true, revealedFields: ['name'], category: 'ring' }), false)).toBe(false);
      expect(typeHidden(ring({ revealedFields: ['magic'] }), false)).toBe(false);
      expect(typeHidden(line('Old sword', { category: 'weapon', identified: false, revealedFields: ['magic'] }), false)).toBe(false);
      expect(typeHidden(line('Glow wand', { category: 'magic-wand' }), false)).toBe(false);
      expect(typeHidden(line('Rope'), false)).toBe(false);
      expect(typeHidden(ring(), true)).toBe(false);
      expect(typeHidden(ring({ category: 'ring' }), true)).toBe(false);
    });

    it('gives a plain thing no spark, for anyone', () => {
      expect(markerOf(line('Rope', { identified: false }), rules, { gm: true })).toBeNull();
      expect(markerOf(line('Rope'), rules)).toBeNull();
    });
  });

  // Purpose: an item marked `treasure: true` is treasure whatever its category (bq3-9): the row's marker says so.
  it('marks an item that says treasure: true as treasure', () => {
    expect(markerOf(line('Heron idol', { category: 'art', details: { treasure: true } }), rules)).toBe('treasure');
  });

  // Purpose (FB-10, #1395; Francis, 20 Dec, first review of PR 1060 finding 3): once one piece of an item's magic is
  // told (its bonus, and with it "That it's magic"), a player's row shows the magic marker though its category is plain;
  // nothing told, no marker; the GM's own row shows it too ("to the GM always"), and on an untold plain thing shows none;
  // treasure still wins over a told magic.
  it('marks a plain item magic for a player and the GM once a piece of its magic is told', () => {
    const cutlass = line('Notched cutlass', { category: 'weapon', identified: false, revealedFields: ['magic', 'bonus'] });
    expect(markerOf(cutlass, rules)).toBe('magic');
    expect(markerOf({ ...cutlass, revealedFields: [] }, rules)).toBeNull();
    expect(markerOf({ ...cutlass, revealedFields: ['bonus'] }, rules)).toBeNull();
    expect(markerOf(cutlass, rules, { gm: true })).toBe('magic');
    expect(markerOf({ ...cutlass, revealedFields: [] }, rules, { gm: true })).toBeNull();
    expect(markerOf(line('Glow wand', { category: 'magic-wand' }), rules, { gm: true })).toBe('magic');
    expect(markerOf({ ...cutlass, category: 'gem' }, rules)).toBe('treasure');
  });

  it('shows weight or slots in the campaign’s mode, and a dash for nothing', () => {
    expect(amountText(line('Arrows', { weightCoin: 1, qty: 20, stack: 20 }), 'coin', rules)).toBe('20 coins');
    expect(amountText(line('Rations', { slots: 1, stack: 4, qty: 5 }), 'slot', rules)).toBe('2 slots');
    expect(amountText(line('Rope', { slots: 1 }), 'slot', rules)).toBe('1 slot');
    expect(amountText(line('Ring'), 'coin', rules)).toBe('—');
    expect(amountText(line('Pearls', { category: 'gem', qty: 3 }), 'armour', rules)).toBe('3 coins’ weight, counted');
    expect(amountText(line('Rope', { weightCoin: 10 }), 'armour', rules)).toBe('');
    expect(amountText(line('Rope', { weightCoin: 10 }), 'none', rules)).toBe('');
  });

  // Purpose: a weight of a thousand or more carries its thousands mark, as the load line writes figures (review of PR
  // 1053: "4995 coins" on 999 rations read as one long number).
  it('writes a weight of a thousand or more with its thousands mark', () => {
    expect(amountText(line('Rations', { weightCoin: 5, qty: 999, stack: 999 }), 'coin', rules)).toBe('4,995 coins');
    expect(amountText(line('Rations', { slots: 1, stack: 1, qty: 1200 }), 'slot', rules)).toBe('1,200 slots');
  });

  // Purpose: a bag that weighs by fill (eq-5) shows what it weighs of its full weight and how full it is
  // ("Bag, 300 of 600, half full"); equal weights show as a fixed weight.
  it('shows a bag by fill as "300 of 600, half full"', () => {
    const bag = line('Heron satchel', { weightCoin: 600, details: { container: { capacityCoin: 1000, weightEmpty: 0, weightFull: 600 } } });
    const stones = line('River stones', { weightCoin: 500, containerLineId: bag.id });
    expect(amountText(bag, 'coin', rules, [bag, stones])).toBe('300 of 600, half full');
    expect(amountText(bag, 'coin', rules, [bag])).toBe('0 of 600, empty');
    const fixed = line('Lead box', { weightCoin: 40, details: { container: { capacityCoin: 100, weightEmpty: 40, weightFull: 40 } } });
    expect(amountText(fixed, 'coin', rules, [fixed])).toBe('40 coins');
    expect(amountText(bag, 'armour', rules, [bag, stones])).toBe('');
  });

  // Purpose: the Pack row's one quiet line (pir-1) reads the state words first, with commas, then the item's
  // description after ". "; either alone stands alone, and with neither the row has no line at all.
  it("reads the row's line as the state words, then the description", () => {
    expect(packRowLine(['Worn'], null)).toBe('Worn');
    expect(packRowLine([], 'Padded cloth armour, stitched in tight diamonds.')).toBe('Padded cloth armour, stitched in tight diamonds.');
    expect(packRowLine(['Waiting for the GM', 'Magic', '3 charges left'], 'A heavy cloak.')).toBe('Waiting for the GM, Magic, 3 charges left. A heavy cloak.');
    expect(packRowLine(['', 'Treasure', ''], '  Small grey pearls.  ')).toBe('Treasure. Small grey pearls.');
    expect(packRowLine([], null)).toBe('');
    expect(packRowLine(['', ''], '   ')).toBe('');
  });

  // Purpose: the row's weight at the right (pir-1, pir-2) is the stack's weight; small gear, counted in the small-gear
  // lump with no weight of its own, says "small"; a weightless tiny thing shows nothing, and so does a thing with no
  // weight that is not small gear (F-068: only the dash rows go blank).
  it('shows the stack’s weight at the right, "small" for small gear and nothing for a weightless tiny thing', () => {
    const coin = combineEncumbrance([{ coin: { maxLoadCoin: 1600, tiers: [], miscGearCoin: 80, miscGearCategories: ['gear'] } }]);
    expect(rowWeight(line('Arrows', { weightCoin: 1, qty: 20, stack: 20 }), 'coin', coin)).toEqual({ weight: '20 coins', holds: null });
    expect(rowWeight(line('Chalk'), 'coin', coin)).toEqual({ weight: 'small', holds: null });
    expect(rowWeight(line('Chalk'), 'coin', coin, [], { tiny: true })).toEqual({ weight: '', holds: null });
    expect(rowWeight(line('Ring', { category: 'jewellery' }), 'coin', coin)).toEqual({ weight: '', holds: null });
    expect(rowWeight(line('Rope'), 'slot', coin)).toEqual({ weight: '', holds: null });
    // A thing of a small-gear kind with its own weight shows that weight.
    expect(rowWeight(line('Grapnel', { weightCoin: 999, qty: 1 }), 'coin', coin)).toEqual({ weight: '999 coins', holds: null });
    // No small gear outside the coin mode.
    expect(rowWeight(line('Rope', { slots: 1 }), 'slot', coin)).toEqual({ weight: '1 slot', holds: null });
    expect(rowWeight(line('Rope', { weightCoin: 10 }), 'none', coin)).toEqual({ weight: '', holds: null });
  });

  // Purpose: a bag whose weight changes as it fills (eq-5) shows what it weighs now at the right and "Holds 300 of 600,
  // half full" first in its line (pir-1); a bag of one fixed weight is a plain weight.
  it('shows a filling bag’s weight now at the right and "Holds … of …" for its line', () => {
    const bag = line('Heron satchel', { weightCoin: 600, details: { container: { capacityCoin: 1000, weightEmpty: 0, weightFull: 600 } } });
    const stones = line('River stones', { weightCoin: 500, containerLineId: bag.id });
    expect(rowWeight(bag, 'coin', rules, [bag, stones])).toEqual({ weight: '300 coins', holds: 'Holds 300 of 600, half full' });
    expect(rowWeight(bag, 'coin', rules, [bag])).toEqual({ weight: '0 coins', holds: 'Holds 0 of 600, empty' });
    const fixed = line('Lead box', { weightCoin: 40, details: { container: { capacityCoin: 100, weightEmpty: 40, weightFull: 40 } } });
    expect(rowWeight(fixed, 'coin', rules, [fixed])).toEqual({ weight: '40 coins', holds: null });
  });

  // Purpose: treasure in the coin mode weighs what its own weight says (FX3-16); the coin mode gives a treasure with
  // no weight of its own none, so it shows nothing (F-068).
  it('shows treasure’s own weight in the coin mode, and nothing where it has none', () => {
    expect(rowWeight(line('Pearls', { category: 'gem', weightCoin: 1, qty: 6 }), 'coin', rules)).toEqual({ weight: '6 coins', holds: null });
    expect(rowWeight(line('Pearls', { category: 'gem', qty: 6 }), 'coin', rules)).toEqual({ weight: '', holds: null });
  });

  it('says worn or in hand, and shows a count only for stackable things', () => {
    expect(wornText(line('Coat', { equipped: true, details: { slot: 'armour' } }))).toBe('Worn');
    expect(wornText(line('Sword', { equipped: true, details: { slot: 'hand' } }))).toBe('In hand');
    expect(wornText(line('Sword'))).toBe('');
    expect(stackable(line('Arrows', { stack: 20 }))).toBe(true);
    expect(stackable(line('Torch', { qty: 3 }))).toBe(true);
    expect(stackable(line('Rope'))).toBe(false);
  });
});

describe('At hand (ruled 2026-10-23)', () => {
  const charges = { dice: {}, rechargeable: false, hidden: false };
  it('fills itself with what’s in hand and worn things with charges; worn armour and loose gear stay on the Pack tab', () => {
    const lines = [
      line('Reed spear', { equipped: true, details: { weapon: { damage: '1d6' } } }),
      line('Quilted coat', { equipped: true, details: { slot: 'armour' } }),
      line('Glow ring', { equipped: true, details: { slot: 'armour', charges: { initial: 3 } } }),
      line('Coil of rope'),
    ];
    expect(atHandLines(lines, charges).map((l) => l.name)).toEqual(['Reed spear', 'Glow ring']);
  });

  it('adds pins, each once; leaves out what the player hid, unless it is pinned', () => {
    const lines = [
      line('Reed spear', { equipped: true, pinned: true, details: { weapon: { damage: '1d6' } } }),
      line('Moss potion', { pinned: true, category: 'potion' }),
      line('Bone knife', { equipped: true, atHandHidden: true, details: { weapon: { damage: '1d4' } } }),
    ];
    expect(atHandLines(lines, charges).map((l) => l.name)).toEqual(['Reed spear', 'Moss potion']);
  });

  // Purpose (Francis, 2026-11-07, on #552): At hand holds only what has an action; a thing with nothing to do (in hand
  // or pinned) stays in its own group.
  it('holds only what has an action: an in-hand lantern with no light and a pinned rope stay out', () => {
    const lines = [
      line('Plain lantern', { equipped: true, details: { slot: 'hand' } }),
      line('Coil of rope', { pinned: true }),
      line('Reed spear', { equipped: true, details: { weapon: { damage: '1d6' } } }),
    ];
    expect(atHandLines(lines, charges).map((l) => l.name)).toEqual(['Reed spear']);
  });

  // Purpose (Design on #552: the category guess accepted): each known category id gives its verb, a `food` field gives
  // Eat, and any other stack falls back to Use; a single thing of no such kind has none.
  it.each([
    ['ammunition', 'Fire'], ['ammo', 'Fire'], ['arrows', 'Fire'], ['bolts', 'Fire'], ['quarrels', 'Fire'], ['shot', 'Fire'], ['bullets', 'Fire'], ['sling-bullets', 'Fire'],
    ['potion', 'Drink'], ['potions', 'Drink'], ['draught', 'Drink'], ['drink', 'Drink'], ['elixir', 'Drink'], ['tonic', 'Drink'], ['philtre', 'Drink'], ['magic-potions', 'Drink'],
    ['food', 'Eat'], ['rations', 'Eat'], ['provisions', 'Eat'],
  ] as const)('category %s says %s', (category, verb) => {
    expect(oneUpVerb({ category, details: {}, stack: 1, qty: 1 })).toBe(verb);
  });
  it('a food field says Eat; any other stack says Use; a single plain thing says nothing', () => {
    expect(oneUpVerb({ category: 'gear', details: { food: 'fresh' }, stack: 1, qty: 1 })).toBe('Eat');
    expect(oneUpVerb({ category: 'gear', details: {}, stack: 12, qty: 6 })).toBe('Use');
    expect(oneUpVerb({ category: 'gear', details: {}, stack: 1, qty: 3 })).toBe('Use');
    expect(oneUpVerb({ category: 'gear', details: {}, stack: 1, qty: 1 })).toBeNull();
    // A kind's word inside another word isn't that kind ("gemstones" is no ammunition).
    expect(oneUpVerb({ category: 'gemstones', details: {}, stack: 1, qty: 1 })).toBeNull();
  });

  // Purpose: each row's action word by kind: Use a charge, Light, Fire for ammunition, Drink for a draught, Eat for food,
  // Use for another stack, for a weapon with nothing to count Wield while it isn't in hand and Attack once it is (ah-2),
  // none for a plain thing.
  it('names each At hand action by the item’s kind', () => {
    const glow = line('Glow ring', { details: { charges: { initial: 3 } } });
    expect(atHandAction(glow, charges)).toBe('charge');
    expect(atHandAction(line('Rushlight', { qty: 3, stack: 10, details: { lightTypeId: 'rush' } }), charges)).toBe('light');
    expect(atHandAction(line('Reed arrows', { category: 'ammunition', qty: 18, stack: 20 }), charges)).toBe('Fire');
    expect(atHandAction(line('Moss draught', { category: 'potion' }), charges)).toBe('Drink');
    expect(atHandAction(line('Dried eel', { details: { food: 'preserved' } }), charges)).toBe('Eat');
    expect(atHandAction(line('Iron spikes', { qty: 6, stack: 12 }), charges)).toBe('Use');
    expect(atHandAction(line('Reed spear', { category: 'weapon' }), charges)).toBe('Wield');
    expect(atHandAction(line('Reed spear', { category: 'weapon', equipped: true, details: { slot: 'hand' } }), charges)).toBe('Attack');
    // A weapon worn (a blade on the worn slot) is ready too: Attack, since Wield would have nothing to do.
    expect(atHandAction(line('Spur blade', { category: 'weapon', equipped: true, details: { slot: 'worn' } }), charges)).toBe('Attack');
    expect(atHandAction(line('Coil of rope'), charges)).toBeNull();
  });
});

describe('the weapon block takes what is in hand (pib-1, pib-2; frame P5b)', () => {
  const charges = { dice: {}, rechargeable: false, hidden: false };
  const blade = (name: string, extra: Partial<InventoryLine> = {}) => line(name, { category: 'weapon', details: { slot: 'hand', weapon: { damage: '1d6' } }, ...extra });

  // Purpose: every weapon in hand gets a block, with no cap; three in hand are three blocks (pib-2).
  it('takes every weapon in hand, three of three', () => {
    const lines = [blade('Reed spear', { equipped: true }), blade('Eel knife', { equipped: true }), blade('Bone club', { equipped: true })];
    expect(lines.filter((l) => inWeaponBlock(l, charges)).map((l) => l.name)).toEqual(['Reed spear', 'Eel knife', 'Bone club']);
  });

  // Purpose: a weapon worn ready (horns on the worn slot) is never a block, though its action is Attack (pib-1); a
  // pinned weapon not equipped is never a block (its action is Wield).
  it('leaves out a weapon worn ready and a pinned weapon not in hand', () => {
    const horns = blade('Bog-ox horns', { equipped: true, pinned: true, details: { slot: 'worn', weapon: { damage: '1d6' } } });
    const knife = blade('Eel knife', { pinned: true });
    expect(atHandAction(horns, charges)).toBe('Attack');
    expect(inWeaponBlock(horns, charges)).toBe(false);
    expect(inWeaponBlock(knife, charges)).toBe(false);
    expect(inWeaponBlock(blade('Reed spear', { equipped: true }), charges)).toBe(true);
  });

  // Purpose: only a weapon whose action is Attack: a wand in hand with charges, or a lantern in hand, is no block.
  it('leaves out what is in hand but is no weapon to attack with', () => {
    expect(inWeaponBlock(line('Heron wand', { equipped: true, details: { slot: 'hand', charges: { initial: 3 } }, chargesLeft: 3 }), charges)).toBe(false);
    expect(inWeaponBlock(line('Rushlight', { equipped: true, details: { slot: 'hand', lightTypeId: 'rush' } }), charges)).toBe(false);
  });
});

describe('a name’s possessive (Home Two’s audit of #50, finding 7; Francis, 26 Nov)', () => {
  // Purpose: a name takes ’s, and a name that ends in s takes the mark alone, so it never reads "Wardens’s".
  it('adds ’s, and after a final s only ’', () => {
    expect(possessive('Wren')).toBe('Wren’s');
    expect(possessive('Wren of the Lantern Wardens')).toBe('Wren of the Lantern Wardens’');
    expect(possessive('the Reed Boots')).toBe('the Reed Boots’');
    expect(possessive('MOSS')).toBe('MOSS’');
  });
});

describe('a lit light with charges in At hand (Player sitting piece 9; frame 47-3, C2)', () => {
  const charges = { dice: {}, rechargeable: false, hidden: false };
  const lantern = (extra: Partial<InventoryLine> = {}) => line('Wisp lantern', { details: { lightTypeId: 'wisp-lantern', charges: { initial: 3 } }, chargesLeft: 2, ...extra });

  // Purpose: the light's row carries Use only when its light is lit and its line is At hand itself with Use a charge;
  // then the item's own row is not drawn (one row, pss-17).
  it('carries Use when the lit light is At hand itself and has charges', () => {
    const pinned = lantern({ pinned: true });
    expect(lightCarriesUse(pinned, true, atHandLines([pinned], charges), charges)).toBe(true);
    const held = lantern({ equipped: true });
    expect(lightCarriesUse(held, true, atHandLines([held], charges), charges)).toBe(true);
  });

  // Purpose (C2): not lit or burnt out, the item keeps its own row with Use, as built: the light's row carries nothing.
  it('carries nothing while the light is not lit', () => {
    const pinned = lantern({ pinned: true });
    expect(lightCarriesUse(pinned, false, atHandLines([pinned], charges), charges)).toBe(false);
  });

  // Purpose: a lit light that is not At hand itself (not pinned, not in hand, or hidden), or has no charges, carries
  // nothing: no Use appears that wasn't At hand before.
  it('carries nothing for a light not At hand itself, or with no charges', () => {
    const loose = lantern();
    expect(lightCarriesUse(loose, true, atHandLines([loose], charges), charges)).toBe(false);
    const hidden = lantern({ equipped: true, atHandHidden: true });
    expect(lightCarriesUse(hidden, true, atHandLines([hidden], charges), charges)).toBe(false);
    const plain = line('Reed lamp', { pinned: true, details: { lightTypeId: 'reed-lamp' } });
    expect(lightCarriesUse(plain, true, atHandLines([plain], charges), charges)).toBe(false);
    expect(lightCarriesUse(null, true, [], charges)).toBe(false);
  });
});
