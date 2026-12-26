// The Pack tab's view model (spec pack-tab-lists-and-rules, The readers; seam A; LR-1, #1022). Purposes, in plain words:
//   The groups come in their order: At hand (pinned with an action), Worn and in hand, Carried loose, each container as
//   its own box, the quiver, Tiny things; a pinned thing leaves its own group, a container is its box and not a row.
//   A container with nothing in it still has its box.
//   Sorting by name goes A to Z and turned round Z to A; by weight heaviest first and turned round lightest first; the
//   groups keep their order either way. A stack sorts by its whole weight; "small" (no weight of its own) sorts as 0.
//   A folded box says how many things are in it and the first names, in the order it shows them.
//   The quiver says how many it holds of its most and which kinds it takes (G-280); with two kinds in it, the one the
//   bow fires is in use and the other says which mode would fire it.
//   A carrier limited by count or kind says why it cannot take a thing: the wrong kind, or full.
//   The heaviest three weigh a container with all in it as one thing (B4), ties by name; nothing weightless is listed.
//   The tiles: the load, its turn and round figures, what waits for the GM, the stash's count, the foot's count.
//   An untold magic thing kept apart is grouped with no category for a player (one last group); the GM's own view keeps it.
//   A band's movement splits into a turn figure and a round figure: a prime mark reads as feet; no round figure, none.
// Invented names, rules and numbers only (hard rule 2); every weight a whole number (hard rule 8).
import { describe, expect, it } from 'vitest';
import { combineEncumbrance } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { carrierLimit, cannotTake, packTabView, turnAndRound, type PackSort, type PackTabGroup, type PackTabInput } from './packTabView.ts';

let next = 0;
const line = (name: string, extra: Partial<InventoryLine> = {}): InventoryLine => ({
  id: `line-${++next}`,
  campaignId: 'campaign-saltmere',
  actorId: 'actor-wenna',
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

const rules = combineEncumbrance([
  {
    mode: 'coin',
    coin: {
      maxLoadCoin: 1000,
      tiers: [
        { label: 'Unhurried', max: 250, effect: '', movement: '120’ (40’)' },
        { label: 'Laden', max: 500, effect: '', movement: '90 ft' },
      ],
      overMax: 'Rooted',
      miscGearCoin: 7,
      miscGearCategories: ['gear-small'],
    },
    treasureWeights: { gem: 1 },
    separateCategories: ['mount'],
  },
]);
const charges = { hidden: false, dice: {}, rechargeable: null };
const byName: PackSort = { by: 'name', reversed: false };

function input(lines: InventoryLine[], extra: Partial<PackTabInput> = {}): PackTabInput {
  return { lines, carrierId: 'actor-wenna', mode: 'coin', rules, charges, tinyCategories: new Set(['trinket']), treasureSwitch: null, sort: byName, purse: null, scores: null, ...extra };
}
const names = (group: PackTabGroup | undefined) => group?.rows.map((r) => r.line.name);
const kinds = (groups: readonly PackTabGroup[]) => groups.map((g) => g.kind);

// The fen pack: worn, in hand, loose, a backpack, a belt pouch inside it, a quiver of two kinds, tiny things.
function fenPack() {
  const coat = line('Quilted coat', { equipped: true, weightCoin: 100, details: { slot: 'armour' } });
  const cloak = line('Fen cloak', { equipped: true, category: 'gear-small', details: { slot: 'worn' } });
  const knife = line('Eel knife', { equipped: true, weightCoin: 10, pinned: true, category: 'weapon', details: { slot: 'hand', weapon: {} } });
  const flask = line('Flask of oil', { weightCoin: 10, pinned: true, stack: 3 });
  const lantern = line('Storm lantern', { weightCoin: 30 });
  const ladle = line('Copper ladle', { weightCoin: 5 });
  const backpack = line('Backpack', { weightCoin: 20, details: { container: { capacityCoin: 400 } } });
  const rations = line('Dry rations', { weightCoin: 5, qty: 3, stack: 7, containerLineId: backpack.id });
  const rope = line('Coil of rope', { weightCoin: 25, containerLineId: backpack.id });
  const pouch = line('Belt pouch', { weightCoin: 1, containerLineId: backpack.id, details: { container: { capacityCoin: 50 } } });
  const chalk = line('Chalk', { weightCoin: 1, containerLineId: pouch.id });
  const rushlights = line('Rushlights', { weightCoin: 1, qty: 4, stack: 10, containerLineId: pouch.id });
  const quiver = line('Quiver', { weightCoin: 2, details: { container: { capacityCount: 24, holds: ['arrows'] } } });
  const reed = line('Reed arrows', { weightCoin: 1, qty: 18, stack: 20, category: 'arrows', sourceEntryId: 'reed-arrows', containerLineId: quiver.id });
  const silver = line('Silver-tipped arrows', { weightCoin: 1, qty: 4, stack: 20, category: 'arrows', sourceEntryId: 'silver-arrows', containerLineId: quiver.id });
  const bow = line('Yew bow', {
    weightCoin: 3,
    category: 'weapon',
    details: { weapon: { modes: { button: 'quiver', list: [{ id: 'reed', name: 'Reed', draws: { itemId: 'reed-arrows' } }, { id: 'silver', name: 'Silver', draws: { itemId: 'silver-arrows' } }] } } },
  });
  const needle = line('Needle', { category: 'trinket' });
  const twine = line('Twine', { category: 'trinket', containerLineId: backpack.id });
  return { coat, cloak, knife, flask, lantern, ladle, backpack, rations, rope, pouch, chalk, rushlights, quiver, reed, silver, bow, needle, twine };
}
const all = (p: ReturnType<typeof fenPack>) => Object.values(p);

describe('the Pack tab view model: the groups', () => {
  it('gives the groups in their order, a pinned thing in At hand only, each container as its own box and the quiver after', () => {
    const p = fenPack();
    const view = packTabView(input(all(p)));
    expect(kinds(view.groups)).toEqual(['atHand', 'worn', 'loose', 'box', 'box', 'quiver', 'tiny']);
    expect(names(view.groups[0])).toEqual(['Eel knife', 'Flask of oil']);
    expect(names(view.groups[1])).toEqual(['Fen cloak', 'Quilted coat']);
    expect(names(view.groups[2])).toEqual(['Copper ladle', 'Storm lantern', 'Yew bow']);
    const [backpack, pouch] = view.groups.filter((g) => g.kind === 'box');
    expect(backpack?.kind === 'box' && backpack.container.name).toBe('Backpack');
    expect(names(backpack)).toEqual(['Coil of rope', 'Dry rations']);
    expect(pouch?.kind === 'box' && pouch.container.name).toBe('Belt pouch');
    expect(names(view.groups.find((g) => g.kind === 'tiny'))).toEqual(['Needle', 'Twine']);
  });

  it('gives a container with nothing in it its box, with its room', () => {
    const sack = line('Sack', { weightCoin: 1, details: { container: { capacityCoin: 200 } } });
    const box = packTabView(input([sack])).groups.find((g) => g.kind === 'box');
    expect(box?.kind === 'box' && { rows: box.rows.length, room: box.room, count: box.fold.count }).toEqual({ rows: 0, room: { held: 0, of: 200 }, count: 0 });
  });

  it('leaves a pinned thing with no action in its own group, and a thing waiting for the GM out of every group', () => {
    const ladle = line('Copper ladle', { weightCoin: 5, pinned: true });
    const whistle = line('Bone whistle', { approval: 'pending' });
    const view = packTabView(input([ladle, whistle]));
    expect(kinds(view.groups)).toEqual(['loose']);
    expect(names(view.groups[0])).toEqual(['Copper ladle']);
  });

  it('gives a box its room, its whole weight and its fold summary in the order it shows', () => {
    const p = fenPack();
    const backpack = packTabView(input(all(p))).groups.find((g) => g.kind === 'box');
    expect(backpack?.kind === 'box' && backpack.room).toEqual({ held: 15 + 25 + 1, of: 400 });
    // Backpack 20 + rations 15 + rope 25 + pouch 1 + chalk 1 + rushlights 4 (twine is weightless).
    expect(backpack?.kind === 'box' && backpack.weight).toBe(66);
    expect(backpack?.kind === 'box' && { count: backpack.fold.count, first: backpack.fold.first.map((l) => l.name) }).toEqual({ count: 2, first: ['Coil of rope', 'Dry rations'] });
  });

  it('names at most three in a fold summary', () => {
    const bag = line('Backpack', { weightCoin: 20, details: { container: { capacityCoin: 400 } } });
    const inside = ['Awl', 'Bell', 'Candle', 'Dice'].map((n) => line(n, { weightCoin: 1, containerLineId: bag.id }));
    const box = packTabView(input([bag, ...inside])).groups.find((g) => g.kind === 'box');
    expect(box?.kind === 'box' && { count: box.fold.count, first: box.fold.first.map((l) => l.name) }).toEqual({ count: 4, first: ['Awl', 'Bell', 'Candle'] });
  });
});

describe('the Pack tab view model: the quiver (G-280)', () => {
  it('says how many it holds of its most and which kinds it takes', () => {
    const quiver = packTabView(input(all(fenPack()))).groups.find((g) => g.kind === 'quiver');
    expect(quiver?.kind === 'quiver' && { held: quiver.held, limit: quiver.limit }).toEqual({ held: 22, limit: { count: 24, holds: ['arrows'] } });
  });

  it('marks the kind the bow fires in use, and says which mode would fire the other', () => {
    const p = fenPack();
    const quiver = packTabView(input(all(p))).groups.find((g) => g.kind === 'quiver');
    const rows = quiver?.rows.map((r) => ({ name: r.line.name, inUse: r.inUse ?? false, fires: r.fires ?? null }));
    expect(rows).toEqual([
      { name: 'Reed arrows', inUse: true, fires: null },
      { name: 'Silver-tipped arrows', inUse: false, fires: { weaponLineId: p.bow.id, modeId: 'silver' } },
    ]);
  });

  // Purpose (#1964): an unidentified stack is fired as plain arrows, so its row reads In use with them and offers no mode
  // of its own; with that mode stored, the rows offer the plain one alone.
  it('offers no mode for an unidentified stack, which is in use with the plain kind', () => {
    const p = fenPack();
    const silver = { ...p.silver, name: 'Grey-fletched arrows', identified: false, details: { baseId: 'reed-arrows' } };
    const rowsOf = (bow: InventoryLine) =>
      packTabView(input(all({ ...p, silver, bow })))
        .groups.find((g) => g.kind === 'quiver')
        ?.rows.map((r) => ({ name: r.line.name, inUse: r.inUse ?? false, fires: r.fires?.modeId ?? null }));
    expect(rowsOf(p.bow)).toEqual([
      { name: 'Grey-fletched arrows', inUse: true, fires: null },
      { name: 'Reed arrows', inUse: true, fires: null },
    ]);
    expect(rowsOf({ ...p.bow, modeId: 'silver' })?.map((r) => [r.inUse, r.fires])).toEqual([
      [false, 'reed'],
      [false, 'reed'],
    ]);
  });

  it('follows the mode the bow has stored', () => {
    const p = fenPack();
    const bow = { ...p.bow, modeId: 'silver' };
    const quiver = packTabView(input([...all(p).filter((l) => l.id !== p.bow.id), bow])).groups.find((g) => g.kind === 'quiver');
    expect(quiver?.rows.filter((r) => r.inUse).map((r) => r.line.name)).toEqual(['Silver-tipped arrows']);
  });

  it('reads a carrier limited by count and kind, and nothing from a plain bag', () => {
    const p = fenPack();
    expect(carrierLimit(p.quiver)).toEqual({ count: 24, holds: ['arrows'] });
    expect(carrierLimit(p.backpack)).toBeNull();
    expect(carrierLimit(line('Bad quiver', { details: { container: { capacityCount: 2.5, holds: 'arrows' } } }))).toBeNull();
  });

  it('says why a carrier cannot take a thing: the wrong kind, then full; a bag with room takes it', () => {
    const p = fenPack();
    const lines = all(p);
    expect(cannotTake(p.quiver, p.lantern, lines, 'coin')).toBe('kind');
    expect(cannotTake(p.quiver, line('Bone arrows', { category: 'arrows', qty: 3 }), lines, 'coin')).toBe('full');
    expect(cannotTake(p.quiver, line('Bone arrows', { category: 'arrows', qty: 2 }), lines, 'coin')).toBeNull();
    expect(cannotTake(p.backpack, p.lantern, lines, 'coin')).toBeNull();
    expect(cannotTake(p.pouch, p.lantern, lines, 'coin')).toBeNull();
    expect(cannotTake(p.pouch, line('Anvil', { weightCoin: 60 }), lines, 'coin')).toBe('full');
  });

  it('does not count a thing already in the carrier against it', () => {
    const p = fenPack();
    expect(cannotTake(p.quiver, p.reed, all(p), 'coin')).toBeNull();
  });
});

describe('the Pack tab view model: sorting', () => {
  const sorted = (sort: PackSort) => {
    const p = fenPack();
    const view = packTabView(input(all(p), { sort }));
    return { kinds: kinds(view.groups), loose: names(view.groups[2]), worn: names(view.groups[1]), backpack: names(view.groups[3]) };
  };

  it('sorts by name A to Z, and turned round Z to A, the groups keeping their order', () => {
    expect(sorted({ by: 'name', reversed: false }).loose).toEqual(['Copper ladle', 'Storm lantern', 'Yew bow']);
    const back = sorted({ by: 'name', reversed: true });
    expect(back.loose).toEqual(['Yew bow', 'Storm lantern', 'Copper ladle']);
    expect(back.kinds).toEqual(['atHand', 'worn', 'loose', 'box', 'box', 'quiver', 'tiny']);
  });

  it('sorts by weight heaviest first, and turned round lightest first, "small" as 0', () => {
    const heavy = sorted({ by: 'weight', reversed: false });
    expect(heavy.loose).toEqual(['Storm lantern', 'Copper ladle', 'Yew bow']);
    expect(heavy.worn).toEqual(['Quilted coat', 'Fen cloak']);
    const light = sorted({ by: 'weight', reversed: true });
    expect(light.worn).toEqual(['Fen cloak', 'Quilted coat']);
    expect(light.kinds).toEqual(['atHand', 'worn', 'loose', 'box', 'box', 'quiver', 'tiny']);
  });

  it('sorts a stack by its whole weight', () => {
    // Rations: 3 × 5 = 15, under the rope's 25; one ration alone would be 5.
    expect(sorted({ by: 'weight', reversed: false }).backpack).toEqual(['Coil of rope', 'Dry rations']);
    const lots = line('Dry rations', { weightCoin: 5, qty: 6, stack: 7 });
    const rope = line('Coil of rope', { weightCoin: 25 });
    expect(names(packTabView(input([lots, rope], { sort: { by: 'weight', reversed: false } })).groups[0])).toEqual(['Dry rations', 'Coil of rope']);
  });

  it('gives each row its weight in the mode, "small" as 0', () => {
    const p = fenPack();
    const worn = packTabView(input(all(p))).groups[1];
    expect(worn?.rows.map((r) => [r.line.name, r.weight])).toEqual([
      ['Fen cloak', 0],
      ['Quilted coat', 100],
    ]);
  });
});

describe('the Pack tab view model: the tiles', () => {
  it('lists the heaviest three, a container with all in it as one thing, ties by name', () => {
    const p = fenPack();
    const heaviest = packTabView(input(all(p))).tiles.heaviest.map((r) => [r.line.name, r.weight]);
    expect(heaviest).toEqual([
      ['Quilted coat', 100],
      ['Backpack', 66],
      ['Storm lantern', 30],
    ]);
    const a = line('Anchor', { weightCoin: 40 });
    const b = line('Bell', { weightCoin: 40 });
    const c = line('Cauldron', { weightCoin: 40 });
    const d = line('Drum', { weightCoin: 40 });
    expect(packTabView(input([d, c, b, a])).tiles.heaviest.map((r) => r.line.name)).toEqual(['Anchor', 'Bell', 'Cauldron']);
  });

  it('leaves weightless things out of the heaviest, and things kept apart', () => {
    const mule = line('Grey mule', { category: 'mount', weightCoin: 900 });
    const needle = line('Needle', { category: 'trinket' });
    const knife = line('Eel knife', { weightCoin: 10 });
    expect(packTabView(input([mule, needle, knife])).tiles.heaviest.map((r) => r.line.name)).toEqual(['Eel knife']);
  });

  it('gives the load, its turn and round figures, what waits, the stash count and the foot count', () => {
    const p = fenPack();
    const whistle = line('Bone whistle', { approval: 'pending' });
    const flute = line('Reed flute', { approval: 'pending' });
    const stashed = [line('Silver ewer', { actorId: null, locationId: 'stash' }), line('Old map', { actorId: null, locationId: 'stash' })];
    const view = packTabView(input([...all(p), flute, whistle], { stashLines: stashed }));
    // Coat 100 + knife 10 + flask 10 + lantern 30 + ladle 5 + backpack 66 + quiver 2 + arrows 22 + bow 3 + small gear 7.
    expect(view.tiles.load.mode === 'coin' && view.tiles.load.load).toBe(255);
    // 255 is past Unhurried's 250: Laden, "90 ft", with no round figure.
    expect(view.tiles.move).toEqual({ turn: 90, round: null, unit: 'ft' });
    expect(view.tiles.waiting).toEqual({ count: 2, first: whistle });
    expect(view.tiles.stash).toEqual({ things: 2 });
    // Every thing carried, a stack counting each: 18 + 4 arrows, 3 rations, 4 rushlights, 14 single things.
    expect(view.count).toBe(18 + 4 + 3 + 4 + 14);
  });

  // Purpose (FB-11, #1399): the load tile counts the carrier's own coin, one weight a coin; the Party stash's coin is
  // nobody's load, so a stash full of things changes nothing.
  it('the load counts the carrier’s own coin, one weight a coin, and nothing from the stash', () => {
    const stashed = [line('Silver ewer', { actorId: null, locationId: 'stash', weightCoin: 50 })];
    const view = packTabView(input([line('Storm lantern', { weightCoin: 30 })], { purse: { heron: 200, bit: 40 }, stashLines: stashed }));
    expect(view.tiles.load).toMatchObject({ load: 270, coins: 240, tier: { label: 'Laden' } });
  });

  it('gives the turn and round figures of the band the load is in', () => {
    const view = packTabView(input([line('Storm lantern', { weightCoin: 30 })]));
    expect(view.tiles.move).toEqual({ turn: 120, round: 40, unit: 'ft' });
    expect(packTabView(input([line('Storm lantern', { weightCoin: 30 })], { mode: 'none' })).tiles.move).toBeNull();
  });

  it('gives no stash tile without the stash, and nothing waiting as none', () => {
    const view = packTabView(input([line('Storm lantern', { weightCoin: 30 })]));
    expect(view.tiles.stash).toBeNull();
    expect(view.tiles.waiting).toEqual({ count: 0, first: null });
  });
});

describe('the Pack tab view model: things kept apart whose type is hidden', () => {
  // Purpose: an untold magic thing kept apart (here by its vehicle block, the setting naming no category to keep apart)
  // is never grouped under its category's name for a player, so "Magic misc" never heads it (delta review of PR 1060,
  // finding 1; hard rule 5); the GM's own view keeps the category, and a plain or told thing keeps its group.
  const noApart = combineEncumbrance([{ mode: 'coin', coin: { maxLoadCoin: 1000, tiers: [], overMax: 'Rooted', miscGearCoin: 0, miscGearCategories: [] } }]);
  const barge = () => line('Reed barge', { category: 'magic-misc', identified: false, details: { vehicle: {} } });
  const cart = () => line('Peat cart', { category: 'vehicle', details: { vehicle: {} } });
  const skiff = () => line('Gull skiff', { category: 'magic-misc', revealedFields: ['magic'], details: { vehicle: {} } });
  const others = (groups: readonly PackTabGroup[]) => groups.flatMap((g) => (g.kind === 'other' ? [[g.category, names(g)]] : []));

  // Purpose (second delta review of PR 1060, finding 3; Francis's ruling (b), 20 Dec): the database sends a hidden magic
  // thing's face category ("misc" for "magic-misc"); a player's Pack still puts it in the last group with no category,
  // never under "Misc", and a plain kept-apart thing beside it keeps its own group.
  it('puts a hidden thing carrying its face’s category in the last group with no category, for a player', () => {
    const face = line('Reed barge', { category: 'misc', identified: false, details: { vehicle: {} } });
    const view = packTabView(input([face, cart()], { rules: noApart }));
    expect(others(view.groups)).toEqual([
      ['vehicle', ['Peat cart']],
      ['', ['Reed barge']],
    ]);
  });

  it('puts an untold magic thing kept apart in one group with no category, last, for a player', () => {
    const view = packTabView(input([barge(), cart(), skiff()], { rules: noApart }));
    expect(others(view.groups)).toEqual([
      ['magic-misc', ['Gull skiff']],
      ['vehicle', ['Peat cart']],
      ['', ['Reed barge']],
    ]);
  });

  it('keeps the category for a player when nothing kept apart is hidden', () => {
    expect(others(packTabView(input([cart()], { rules: noApart })).groups)).toEqual([['vehicle', ['Peat cart']]]);
  });

  it('keeps the untold thing under its category in the GM’s own view', () => {
    const view = packTabView(input([barge(), skiff()], { rules: noApart, gm: true }));
    expect(others(view.groups)).toEqual([['magic-misc', ['Gull skiff', 'Reed barge']]]);
  });
});

describe('a band’s movement as a turn and a round', () => {
  it('reads a prime mark as feet, and the figure in brackets as the round', () => {
    expect(turnAndRound('120’ (40’)')).toEqual({ turn: 120, round: 40, unit: 'ft' });
    expect(turnAndRound('90′ (30′)')).toEqual({ turn: 90, round: 30, unit: 'ft' });
    expect(turnAndRound('120 ft (40 ft)')).toEqual({ turn: 120, round: 40, unit: 'ft' });
  });

  it('gives no round figure for a band without one', () => {
    expect(turnAndRound('120 ft')).toEqual({ turn: 120, round: null, unit: 'ft' });
    expect(turnAndRound('7 paces')).toEqual({ turn: 7, round: null, unit: 'paces' });
    expect(turnAndRound('1,200 ft')).toEqual({ turn: 1200, round: null, unit: '' });
  });

  it('gives nothing for text with no figure', () => {
    expect(turnAndRound('Cannot move')).toBeNull();
    expect(turnAndRound('')).toBeNull();
    expect(turnAndRound(null)).toBeNull();
  });
});
