// What a place in a town says of itself (#2242; docs/specs/town.md, TWN1): what it offers, an inn's quality and what the
// inn has, the town's own prices, its arrival picture, an item on an inn's list, and a common service's price. Invented
// places only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { keptPictures, readArrivalArt } from '../library/packArt.ts';
import { resolveStack, type StackPack } from '../library/stack.ts';
import { bookRowsOf, isGroup } from './bookRows.ts';
import { coinKeysOf, innAt, readTown } from './town.ts';
import { arrivalPictureOf, innRowOf, offersOf, qualityOf, townPricesOf } from './townFields.ts';

const currency = [
  { key: 'crown', label: 'crowns', valueInBase: 100 },
  { key: 'heron', label: 'herons', valueInBase: 10 },
];
const COINS = coinKeysOf([{ currency }]);

describe('what a place offers (offersOf)', () => {
  // Purpose: one word or a list says what a place offers, each once, in one order.
  it('reads one word, or more', () => {
    expect(offersOf({ offers: 'shop' })).toEqual(['shop']);
    expect(offersOf({ offers: ['lodging', 'shop', 'shop'] })).toEqual(['shop', 'lodging']);
    expect(offersOf({ offers: ['service'] })).toEqual(['service']);
  });

  // Purpose: a place that says nothing, or nothing the app knows, offers nothing.
  it('is empty when absent or written wrong', () => {
    for (const offers of [undefined, null, 'ferry', 3, {}, ['ferry', 4]]) expect(offersOf({ offers })).toEqual([]);
  });
});

describe("an inn's quality (qualityOf)", () => {
  // Purpose: one word stands for the rooms and the food; an inn may have fancy rooms and common food.
  it('reads one word for both, or one for each', () => {
    expect(qualityOf({ quality: 'poor' })).toEqual({ lodging: 'poor', food: 'poor' });
    expect(qualityOf({ quality: { lodging: 'fancy', food: 'common' } })).toEqual({ lodging: 'fancy', food: 'common' });
    expect(qualityOf({ quality: { food: 'common' } })).toEqual({ lodging: null, food: 'common' });
  });

  // Purpose: no quality, or a word the app does not know, is no quality.
  it('is null when absent or written wrong', () => {
    for (const quality of [undefined, 'splendid', 2, ['poor'], {}, { lodging: 'splendid' }]) expect(qualityOf({ quality })).toBeNull();
  });
});

describe('what an inn has (innAt)', () => {
  const rules = readTown([{ downtime: { lodgings: [{ name: 'Loft', rate: { heron: 2 }, per: 'night', placeId: 'heron-rest' }, { name: 'Barn', rate: { heron: 1 } }] } }]);
  const shop = { locationId: 'heron-rest', services: [{ name: 'Eel stew', price: { heron: 3 } }] };
  const at = (data: Record<string, unknown>, entryId = 'heron-rest') => innAt({ entryId, data }, rules, [shop, { ...shop, locationId: 'quay' }], COINS);

  // Purpose: an inn with no quality gives the rooms and the prices written on it, and no others.
  it('gives the rooms and prices written on an inn with no quality', () => {
    const inn = at({ offers: 'lodging' })!;
    expect(inn.quality).toBeNull();
    expect(inn.rooms.map((r) => r.name)).toEqual(['Loft']);
    expect(inn.lines.map((l) => [l.name, l.price])).toEqual([['Eel stew', { coins: { heron: 3 } }]]);
  });

  // Purpose: a merchant's line that is a room stands apart from its food (#2269), and an old pack's room has its rate as coins.
  it("splits the merchant's rooms from its food, and reads a rate as coins", () => {
    const setting = readTown([{ currency, downtime: { lodgings: [{ name: 'Loft', rate: { heron: 2 }, per: 'night', placeId: 'heron-rest' }] } }]);
    const inn = innAt({ entryId: 'heron-rest', data: { offers: 'lodging' } }, setting, [{ ...shop, services: [{ name: 'Attic', price: { heron: 5 }, innList: 'lodging', sleeps: 2 }, ...shop.services] }], COINS)!;
    expect(inn.ownRooms.map((l) => [l.name, l.sleeps])).toEqual([['Attic', 2]]);
    expect(inn.lines.map((l) => l.name)).toEqual(['Eel stew']);
    expect(inn.rooms.map((r) => r.price)).toEqual([{ coins: { heron: 2 } }]);
  });

  // Purpose: an inn with a quality keeps what is written on it beside that quality.
  it('gives the quality beside them', () => {
    expect(at({ offers: ['lodging'], quality: 'common' })).toMatchObject({ quality: { lodging: 'common', food: 'common' }, rooms: [{ name: 'Loft' }], lines: [{ name: 'Eel stew' }] });
  });

  // Purpose: with no quality, no room and no price the place has no Lodgings and food; nor has a merchant that is no inn.
  it('is null with none of them, and for a place that takes no guests', () => {
    expect(at({ offers: 'lodging' }, 'empty-house')).toBeNull();
    expect(at({ offers: 'service' }, 'quay')).toBeNull();
    expect(innAt({ entryId: 'heron-rest', data: { offers: 'lodging' } }, null, [], COINS)).toBeNull();
  });
});

describe("an item on an inn's list (innRowOf)", () => {
  // Purpose: an item with both words is on the list of the inns of that quality, as a room or as food.
  it('reads the quality and the list', () => {
    expect(innRowOf({ establishment: 'fancy', innList: 'lodging' })).toEqual({ quality: 'fancy', list: 'lodging' });
    expect(innRowOf({ establishment: 'poor', innList: 'food' })).toEqual({ quality: 'poor', list: 'food' });
  });

  // Purpose: with one of the two missing or wrong, no inn lists the item.
  it('is null when either is absent or written wrong', () => {
    for (const item of [{}, { establishment: 'poor' }, { innList: 'food' }, { establishment: 'grand', innList: 'food' }, { establishment: 'poor', innList: 'bath' }]) expect(innRowOf(item)).toBeNull();
  });
});

describe("a town's own prices (townPricesOf)", () => {
  const of = (prices: unknown) => townPricesOf({ settlement: { size: 'City', prices } });

  // Purpose: a town's rule reads its words, a factor for all and for each kind, what is not sold and what alone is.
  it('reads each part of the rule', () => {
    expect(of({ text: 'The road is long.', factor: 200, factors: { armour: 150 }, notSold: ['boat'], onlySold: { mount: ['mule', 'fen-rules:goat'] } })).toEqual({
      text: 'The road is long.',
      factor: 200,
      factors: { armour: 150 },
      notSold: ['boat'],
      onlySold: { mount: ['mule', 'goat'] },
    });
  });

  // Purpose: a town with no rule has none; a rule with no factor leaves prices as the book has them.
  it('has a default for each absent part', () => {
    expect(townPricesOf({})).toBeNull();
    expect(townPricesOf({ settlement: { size: 'City' } })).toBeNull();
    expect(of({ text: 'No boats.' })).toEqual({ text: 'No boats.', factor: 100, factors: {}, notSold: [], onlySold: {} });
  });

  // Purpose: a part written wrong is left out and the rest still reads.
  it('leaves out each bad shape', () => {
    expect(of('dear')).toBeNull();
    expect(of({ text: 3, factor: 1.5, factors: { armour: 1.5, boat: -20, mount: 300 }, notSold: 'boat', onlySold: { mount: 'mule', armour: [4, 'reed-coat'] } })).toEqual({ text: '', factor: 100, factors: { mount: 300 }, notSold: [], onlySold: { armour: ['reed-coat'] } });
    expect(of({ factors: ['armour'], onlySold: ['mule'] })).toMatchObject({ factors: {}, onlySold: {} });
  });
});

describe("a town's arrival picture", () => {
  const art = { id: 'art-quay', type: 'art', visibility: 'revealable', file: 'art/quay.webp', alt: 'A quay at dusk.' };
  const file = (arrival: unknown, image: Record<string, unknown> = art) => ({ images: [image], locations: [{ id: 'reedmouth', name: 'Reedmouth', settlement: { size: 'City', arrival } }] });

  // Purpose: the settlement names its picture by the image's id, and the import keeps that picture with the pack.
  it('is read by its id, and kept by the import', () => {
    expect(arrivalPictureOf(file('art-quay').locations[0]!)).toBe('art-quay');
    expect(keptPictures(file('art-quay')).map((a) => a.id)).toEqual(['art-quay']);
    expect(readArrivalArt(file('art-quay')).problems).toEqual([]);
  });

  // Purpose: a town with none gives none, and nothing is said.
  it('is empty when absent or written wrong', () => {
    for (const place of [{}, { settlement: { size: 'City' } }, { settlement: { arrival: 4 } }]) expect(arrivalPictureOf(place)).toBe('');
    expect(readArrivalArt({ locations: [{ id: 'hut', name: 'Hut' }] })).toEqual({ art: [], problems: [] });
    expect(readArrivalArt(null)).toEqual({ art: [], problems: [] });
  });

  // Purpose: a map, a picture kept from the players, and one the pack lacks are never kept as an arrival.
  it('is never a map, nor a picture the players may not see', () => {
    for (const image of [{ ...art, type: 'map' }, { ...art, visibility: 'gm' }, { ...art, id: 'other' }]) {
      const read = readArrivalArt(file('art-quay', image));
      expect(read.art).toEqual([]);
      expect(read.problems).toEqual([expect.stringContaining('locations: "reedmouth": settlement.arrival names "art-quay", which')]);
    }
    expect(readArrivalArt(file(7)).problems).toEqual(['locations: "reedmouth": settlement.arrival should be the id of one of the pack\'s images; no picture is kept.']);
  });
});

describe("a common service's price (readTown)", () => {
  const services = (list: unknown[]) => readTown([{ currency, settlement: { services: list } }])!.services;

  // Purpose: a service of the setting reads its price, its unit, if it works on an item, and the item that holds its price.
  it('reads the price, the unit, the item it works on and the item it is', () => {
    const [value, guide] = services([
      { id: 'value-gem', name: 'Value a gem', kind: 'identify', price: { crown: 1 }, per: 'gem', onItem: true },
      { id: 'guide', name: 'Marsh guide', itemId: 'marsh-guide', price: { from: { heron: 5 }, to: { crown: 1 } } },
    ]);
    expect(value).toMatchObject({ price: { coins: { crown: 1 } }, per: 'gem', onItem: true });
    expect(guide).toMatchObject({ price: { ask: '5 heron to 1 crown' }, item: { field: 'itemId', id: 'marsh-guide' } });
  });

  // Purpose: a coin that the setting does not name gives Ask; a service with none of the fields reads as before.
  it('gives Ask for an unknown coin, and adds nothing to a service without them', () => {
    const [odd, plain] = services([{ id: 'odd', name: 'Odd', kind: 'other', price: { shell: 2 }, per: 3, onItem: 'yes' }, { id: 'plain', name: 'Plain', kind: 'other' }]);
    expect(odd).toEqual({ id: 'odd', name: 'Odd', kind: 'other', rate: null, note: '', price: { ask: '2 shell' } });
    expect(plain).toEqual({ id: 'plain', name: 'Plain', kind: 'other', rate: null, note: '' });
  });

  // Purpose: the coins are those of the top pack that names any, so a price in the lower pack's coins is Ask.
  it('takes the coins of the top pack', () => {
    const top = { id: 'top', currency: [{ key: 'shell', label: 'shells', valueInBase: 1 }], settlement: { services: [{ id: 'a', name: 'A', price: { shell: 2 } }, { id: 'b', name: 'B', price: { crown: 2 } }] } };
    expect(readTown([{ currency }, top])!.services.map((s) => s.price)).toEqual([{ coins: { shell: 2 } }, { ask: '2 crown' }]);
  });
});

describe('a group (a gang, a guild, a society)', () => {
  const box = (more: Record<string, unknown>) => ({ box: [{ p: 'They watch the quay.' }], title: 'The Reed Lanterns', ...more });
  const rows = (blocks: unknown[], people: { kind: string; packEntryId: string; data: Record<string, unknown> }[] = []) => bookRowsOf({ gm: { text: { blocks } } }, people);

  // Purpose: a box marked as a group reads as one, and so does the box of a person whose entry is marked.
  it('is read from the box, or from the person the box opens', () => {
    const lanterns = { kind: 'npc', packEntryId: 'lanterns', data: { group: true } };
    const wren = { kind: 'npc', packEntryId: 'wren', data: {} };
    const read = rows([box({ group: true }), box({ tap: { npc: 'lanterns' } }), box({ tap: { npc: 'wren' } })], [lanterns, wren]);
    expect(read.map((r) => r.group)).toEqual([true, true, undefined]);
    expect([isGroup(lanterns.data), isGroup(wren.data), isGroup(null)]).toEqual([true, false, false]);
  });

  // Purpose: with no mark, a mark that isn't `true`, or a mark on a paragraph, there is no group, and the words are the same.
  it('is no group when absent or written wrong', () => {
    const read = rows([box({}), box({ group: 'yes' }), { p: 'A quiet quay.', group: true }]);
    expect(read.every((r) => !('group' in r))).toBe(true);
    expect(read[0]!.block).toEqual(read[1]!.block);
  });
});

describe('a place across the packs', () => {
  const entry = (packId: string, data: Record<string, unknown>) => ({ id: packId, packId, packName: packId, kind: 'location' as const, packEntryId: 'reedmouth', name: 'Reedmouth', data });
  const link = (packId: string, priority: number): StackPack => ({ id: packId, packId, name: packId, priority, kind: 'homebrew', overrides: {} });

  // Purpose: where two packs have the same place, what the top pack says it offers, its quality, prices and picture are read.
  it('reads the top pack’s place', () => {
    const low = { offers: 'shop', quality: 'poor', settlement: { prices: { factor: 200 }, arrival: 'art-low' } };
    const high = { offers: 'lodging', quality: 'fancy', settlement: { prices: { factor: 150 }, arrival: 'art-high' } };
    const [place] = resolveStack([entry('low', low), entry('high', high)] as Parameters<typeof resolveStack>[0], [link('low', 1), link('high', 2)]);
    expect(offersOf(place!.data)).toEqual(['lodging']);
    expect(qualityOf(place!.data)?.lodging).toBe('fancy');
    expect(townPricesOf(place!.data)?.factor).toBe(150);
    expect(arrivalPictureOf(place!.data)).toBe('art-high');
  });
});
