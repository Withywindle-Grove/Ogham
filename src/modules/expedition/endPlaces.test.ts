// Near here for End expedition (#2496; the drawing `near-and-tree`, "Near here: what the app knows, and what it picks"):
// up from the party's place until it is outside the dungeon, then its rules in order. Invented places only.
import { describe, expect, it } from 'vitest';
import type { TimeUnits } from './clock.ts';
import { endPlaceLine, nearToEnd, packHexesBeside } from './endPlaces.ts';
import type { PackPlace } from './placeTree.ts';

const UNITS: TimeUnits = { turn: 600, hour: 3600, day: 86_400 };

const at = (entryId: string, type: string, parentId: string | null, extra: Partial<PackPlace> = {}): PackPlace => ({
  packId: 'pack-mere', packName: 'The Mere', packKind: 'setting', entryId, name: entryId, type, parentId, key: null, hex: null, settlement: false, terrain: null, ...extra,
});
const town = (entryId: string, parentId: string | null, key: string | null, extra: Partial<PackPlace> = {}) => at(entryId, 'location', parentId, { key, settlement: true, ...extra });

type Route = Parameters<typeof nearToEnd>[2][number];
const way = (from: string, to: string, hours: number | null, extra: Partial<Route> = {}): Route => ({ from, to, oneWay: false, ways: hours === null ? [] : [{ by: '', name: '', value: hours, unit: 'hour' }], ...extra });

/** What Near here lists, and its pick, by their ids. */
function near(places: readonly PackPlace[], from: string | null, ways: readonly Route[] = []) {
  const found = nearToEnd(places, places.find((p) => p.entryId === from) ?? null, ways, UNITS);
  return { places: found.places.map((p) => p.entryId), pick: found.pick?.entryId ?? null };
}

/** A Region of one Area: a chapel with a crypt under it, and three settlements. */
const BANKS = [
  at('fen', 'region', null),
  at('banks', 'area', 'fen'),
  at('chapel', 'location', 'banks', { key: '4', exploration: 'dungeon' }),
  at('crypt', 'room', 'chapel', { key: '1' }),
  town('low', 'banks', '3'),
  town('moss', 'banks', '1'),
  town('inn', 'banks', '2'),
  at('marsh', 'area', 'fen'),
  town('eel', 'marsh', '1'),
];

describe('nearToEnd: a settlement in the same Area or hex', () => {
  // Purpose: with no routes, the Area's settlements stand in the pack's number order and the first is picked; another
  // Area's is not listed.
  it('with no way between them, takes the pack’s order', () => {
    expect(near(BANKS, 'crypt')).toEqual({ places: ['moss', 'inn', 'low'], pick: 'moss' });
  });

  // Purpose: with routes, the shortest way decides before the order, over several parts, and one with no way comes last.
  it('takes the shortest way in the pack’s routes first', () => {
    const ways = [way('chapel', 'low', 5), way('chapel', 'ford', 1), way('ford', 'inn', 1)];
    expect(near([...BANKS, at('ford', 'location', 'banks', { key: '9' })], 'crypt', ways)).toEqual({ places: ['inn', 'low', 'moss'], pick: 'inn' });
  });

  // Purpose: a one-way route is no way back, and a way to a place inside a settlement (its gate) is a way to it.
  it('goes by one-way routes and to a settlement’s own places', () => {
    const places = [...BANKS, at('gate', 'location', 'low')];
    expect(near(places, 'chapel', [way('moss', 'chapel', 1, { oneWay: true }), way('chapel', 'gate', 8)]).pick).toBe('low');
  });

  // Purpose: a way whose time the pack does not give is not taken for a short one.
  it('puts a way with no time after one with a time', () => {
    expect(near(BANKS, 'chapel', [way('chapel', 'moss', null), way('chapel', 'inn', 30)]).places).toEqual(['inn', 'moss', 'low']);
  });

  // Purpose: three rows at most.
  it('lists three at most', () => {
    expect(near([...BANKS, town('weir', 'banks', '5'), town('dyke', 'banks', '6')], 'chapel').places).toHaveLength(3);
  });

  // Purpose: an Area played as a dungeon, or marked as one, is still inside: the search goes on up to the Area round it.
  it.each([{ areaMode: 'dungeon' as const }, { exploration: 'dungeon' as const }])('goes up out of an Area that is itself the dungeon (%o)', (mark) => {
    const places = [...BANKS, at('mill', 'area', 'banks', mark), at('pit', 'location', 'mill'), town('camp', 'mill', '1')];
    expect(near(places, 'pit')).toEqual({ places: ['moss', 'inn', 'low'], pick: 'moss' });
  });

  // Purpose: under a settlement, that settlement is the nearest, whatever its number.
  it('picks the settlement the dungeon is under', () => {
    expect(near([...BANKS, at('sewer', 'area', 'low', { areaMode: 'dungeon' }), at('drain', 'location', 'sewer')], 'drain').pick).toBe('low');
  });

  // Purpose: a settlement that is off in this campaign is not listed.
  it('leaves out a place that is not in play', () => {
    expect(near(BANKS.map((p) => (p.entryId === 'moss' ? { ...p, off: true as const } : p)), 'chapel').pick).toBe('inn');
  });
});

/** A Region with a grid: the party's hex 0412 with a barrow in it, two hexes beside it, and one that is not. */
const HEXES = [
  at('fen', 'region', null, { grid: { coords: 'offset-odd-columns', keyFormat: 'CCRR' } }),
  ...['0413', '0412', '0312', '0415'].map((hex) => at(`h${hex}`, 'location', 'fen', { hex, key: hex })),
  at('barrow', 'area', 'h0412', { areaMode: 'dungeon' }),
  at('tomb', 'location', 'barrow'),
  town('far', 'fen', '9'),
];

describe('nearToEnd: the hex outside the dungeon', () => {
  // Purpose: with no settlement in the hex, the hex is picked, then the hexes beside it that the pack has.
  it('picks the hex, and lists the hexes beside it', () => {
    expect(near(HEXES, 'tomb')).toEqual({ places: ['h0412', 'h0312', 'h0413'], pick: 'h0412' });
    expect(near(HEXES, 'h0412').pick).toBe('h0412');
  });

  // Purpose: a settlement in the hex comes before the hex itself.
  it('picks a settlement in the hex first', () => {
    expect(near([...HEXES, town('hollow', 'h0412', null)], 'tomb')).toEqual({ places: ['hollow'], pick: 'hollow' });
  });

  // Purpose: an Area with no settlement inside a hex gives way to the hex, not to the Region.
  it('goes on from an Area with none to the hex round it', () => {
    expect(near([...HEXES, at('wood', 'area', 'h0413'), at('glade', 'location', 'wood')], 'glade').pick).toBe('h0413');
  });

  // Purpose: with no grid that the app can read, the hex stands alone; a hex of another Region's grid is never beside it.
  it('guesses no neighbor', () => {
    const [fen, ...rest] = HEXES;
    expect(near([{ ...fen!, grid: undefined } as unknown as PackPlace, ...rest], 'tomb').places).toEqual(['h0412']);
    const other = [...HEXES.filter((p) => p.entryId !== 'h0413'), at('moor', 'region', null, { grid: HEXES[0]!.grid! }), at('m0413', 'location', 'moor', { hex: '0413' })];
    expect(packHexesBeside(other, other.find((p) => p.entryId === 'h0412')!).map((p) => p.entryId)).toEqual(['h0312']);
  });
});

/** Two Regions under one top Region that has the grid: the hex 0412 of the North stands at the border with the South. */
const BORDER = [
  at('setting', 'region', null, { grid: { coords: 'offset-odd-columns', keyFormat: 'CCRR' } }),
  at('north', 'region', 'setting'),
  at('south', 'region', 'setting'),
  at('h0412', 'location', 'north', { hex: '0412', key: '0412' }),
  at('barrow', 'location', 'h0412', { exploration: 'dungeon' }),
  ...['0413', '0312'].map((hex) => at(`h${hex}`, 'location', 'south', { hex, key: hex })),
  at('waste', 'area', 'north'),
  at('ruin', 'location', 'waste'),
  town('low', 'north', '2'),
  town('far', 'south', '1'),
];

describe('nearToEnd: Regions inside a Region', () => {
  // Purpose: the grid is found on the top place, over the hex's own Region, and the hexes beside it are found by their
  // numbers in the whole pack, also where they are another Region's.
  it('lists the hexes beside one at the border, from the other Region', () => {
    expect(near(BORDER, 'barrow')).toEqual({ places: ['h0412', 'h0312', 'h0413'], pick: 'h0412' });
  });

  // Purpose: "the Region's settlements" are the nearest Region's, not every one of the setting's; the line names it too.
  it('lists the settlements of the nearest Region alone', () => {
    expect(near(BORDER, 'ruin')).toEqual({ places: ['low'], pick: null });
    expect(endPlaceLine(BORDER, BORDER.find((p) => p.entryId === 'h0413')!)).toBe('Hex 0413, south');
  });
});

describe('nearToEnd: neither', () => {
  // Purpose: with no settlement in the Area and no hex, the Region's settlements are listed and none is picked.
  it('lists the Region’s settlements, and picks none', () => {
    expect(near([...BANKS, at('waste', 'area', 'fen'), at('ruin', 'location', 'waste')], 'ruin')).toEqual({ places: ['moss', 'inn', 'low'], pick: null });
  });

  // Purpose: a place that is no pack's, or in no Region, has nothing near it.
  it('lists none for a place no pack has, or one in no Region', () => {
    expect(near(BANKS, null)).toEqual({ places: [], pick: null });
    expect(near([at('cave', 'location', null)], 'cave')).toEqual({ places: [], pick: null });
  });
});

describe('the rows', () => {
  // Purpose: the line under a name says what the place is and its Region, and leaves out what the pack does not say.
  it('says a settlement’s size or a hex’s number, and the Region', () => {
    const places = [at('Saltmere Fen', 'region', null), town('moss', 'Saltmere Fen', '1', { size: 'Small town' }), town('low', 'Saltmere Fen', '3'), at('mere', 'location', 'Saltmere Fen', { hex: '0412' }), town('lone', null, null)];
    expect(places.slice(1).map((p) => endPlaceLine(places, p))).toEqual(['Small town, Saltmere Fen', 'Saltmere Fen', 'Hex 0412, Saltmere Fen', '']);
  });
});
