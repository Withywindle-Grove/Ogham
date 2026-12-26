// What the Pack page's readers share (spec pack-tab-lists-and-rules, The readers; seam A; LR-1, #1022). Purposes, in
// plain words:
//   The quiver says how many it holds of its most and which kinds it takes (G-280); with two kinds in it, the one the
//   bow fires is in use and the other says which mode would fire it.
//   A carrier limited by count or kind says why it cannot take a thing: the wrong kind, or full.
//   A band's movement splits into a turn figure and a round figure: a prime mark reads as feet; no round figure, none.
// Invented names, rules and numbers only (hard rule 2); every weight a whole number (hard rule 8).
import { describe, expect, it } from 'vitest';
import { combineEncumbrance } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { packPlaces } from './packPlaces.ts';
import { carrierLimit, cannotTake, turnAndRound } from './packTabView.ts';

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

/** The quiver's box on the new Pack page. */
const quiverIn = (lines: InventoryLine[]) => packPlaces({ lines, carrierId: 'actor-wenna', mode: 'coin', rules }).bags.find((b) => b.container.name === 'Quiver')!;

describe('the Pack’s places: the quiver (G-280)', () => {
  it('says how many it holds of its most and which kinds it takes', () => {
    const quiver = quiverIn(all(fenPack()));
    expect(quiver.holds).toEqual({ held: 22, of: 24 });
    expect(carrierLimit(quiver.container)).toEqual({ count: 24, holds: ['arrows'] });
  });

  it('marks the kind the bow fires in use, and says which mode would fire the other', () => {
    const p = fenPack();
    const rows = quiverIn(all(p)).rows.map((r) => ({ name: r.line.name, inUse: r.inUse ?? false, fires: r.fires ?? null }));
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
      quiverIn(all({ ...p, silver, bow })).rows.map((r) => ({ name: r.line.name, inUse: r.inUse ?? false, fires: r.fires?.modeId ?? null }));
    expect(rowsOf(p.bow)).toEqual([
      { name: 'Grey-fletched arrows', inUse: true, fires: null },
      { name: 'Reed arrows', inUse: true, fires: null },
    ]);
    expect(rowsOf({ ...p.bow, modeId: 'silver' }).map((r) => [r.inUse, r.fires])).toEqual([
      [false, 'reed'],
      [false, 'reed'],
    ]);
  });

  it('follows the mode the bow has stored', () => {
    const p = fenPack();
    const bow = { ...p.bow, modeId: 'silver' };
    const quiver = quiverIn([...all(p).filter((l) => l.id !== p.bow.id), bow]);
    expect(quiver.rows.filter((r) => r.inUse).map((r) => r.line.name)).toEqual(['Silver-tipped arrows']);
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
