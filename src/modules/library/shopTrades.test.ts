// What a merchant sells, buys and does for coins (#2242; docs/specs/town.md, TWN1; 07 §6): the readers in packShops.ts
// of `trades`, `buys`, service lines and a price. Invented shops and coins only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { CURRENCY } from '../../testing/townPriceCases.ts';
import { denominationsOf } from '../inventory/coinWords.ts';
import { readPackJson } from './packFile.ts';
import { packReferences } from './packReferences.ts';
import { readTownPrice, shopBuys, shopServices, shopTrades } from './packShops.ts';
import { resolveStack, type StackPack } from './stack.ts';

const COINS = new Set(['crown', 'heron', 'bit']);

/** An invented net maker with every field of a trade. */
const NETS = {
  id: 'reed-nets',
  name: 'Reed nets',
  locationId: 'quay',
  trades: [
    {
      id: 'netting',
      name: 'Netting',
      icon: 'rope-coil',
      goods: [
        { itemId: 'hand-net', inStock: true, note: 'Woven while you watch' },
        { itemRef: 'fen-rules:eel-spear', price: { heron: 4 }, inStock: false },
        { itemId: 'float', availability: { chance: '2-in-6' } },
      ],
      makes: [
        { id: 'plain', name: 'Plain', factor: 125 },
        { id: 'tarred', name: 'Tarred', factor: 200, conditionId: 'tarred', items: ['hand-net', 'fen-rules:eel-spear'], inStock: ['hand-net'], note: 'Black and stiff' },
        { id: 'silk', name: 'Silk', price: { crown: 5 }, inStock: false },
        { name: 'Knotted' },
      ],
      specialWork: 'A net to order takes a week.',
    },
  ],
};

describe('a price in a town (readTownPrice)', () => {
  // Purpose: coins the setting names, in whole numbers, are a price; a price of nothing is a price too.
  it('reads coins the setting names', () => {
    expect(readTownPrice({ crown: 2, heron: 5 }, COINS)).toEqual({ coins: { crown: 2, heron: 5 } });
    expect(readTownPrice({ bit: 0 }, COINS)).toEqual({ coins: { bit: 0 } });
  });

  // Purpose: a price with no coin the setting names gives Ask, never a sum; a price with one such coin among others too.
  it('gives Ask for a coin the setting does not name', () => {
    expect(readTownPrice({ shell: 3 }, COINS)).toEqual({ ask: '3 shell' });
    expect(readTownPrice({ crown: 1, shell: 3 }, COINS)).toEqual({ ask: '1 crown 3 shell' });
    expect(readTownPrice({ crown: 1 }, new Set())).toEqual({ ask: '1 crown' });
  });

  // Purpose: a price with a lower and an upper end gives Ask with both ends in words, and one end alone says which it is.
  it('gives Ask for a range', () => {
    expect(readTownPrice({ from: { heron: 5 }, to: { crown: 2 } }, COINS)).toEqual({ ask: '5 heron to 2 crown' });
    expect(readTownPrice({ from: { heron: 5 } }, COINS)).toEqual({ ask: 'from 5 heron' });
    expect(readTownPrice({ to: 'a boat' }, COINS)).toEqual({ ask: 'up to a boat' });
    expect(readTownPrice({ from: null }, COINS)).toEqual({ ask: '' });
  });

  // Purpose (#571): read by the setting's coins whole, an Ask says their names; a coin that the setting does not name, and
  // an amount that is no whole number, stay as the pack wrote them. What is a price and what is an Ask does not change.
  it('says the setting’s names for its coins where it has them', () => {
    const coins = denominationsOf([{ currency: CURRENCY }]);
    expect(readTownPrice({ from: { heron: 1000 }, to: { crown: 200, bit: 5 } }, coins)).toEqual({ ask: '1,000 herons to 200 crowns, 5 bits' });
    expect(readTownPrice({ crown: 1, shell: 3 }, coins)).toEqual({ ask: '1 crowns, 3 shell' });
    expect(readTownPrice({ crown: 1.5, heron: 2 }, coins)).toEqual({ ask: '1.5 crown 2 heron' });
    expect(readTownPrice({ from: 'a song', to: { heron: 0 } }, coins)).toEqual({ ask: 'a song to 0 heron' });
    expect(readTownPrice({ crown: 2, heron: 5 }, coins)).toEqual({ coins: { crown: 2, heron: 5 } });
  });

  // Purpose: words, a part of a coin, a debt and any other shape are Ask: nothing is guessed and nothing is thrown.
  it('gives Ask for words and for each bad shape', () => {
    expect(readTownPrice(' One true secret ', COINS)).toEqual({ ask: 'One true secret' });
    expect(readTownPrice({ crown: 1.5 }, COINS)).toEqual({ ask: '1.5 crown' });
    expect(readTownPrice({ crown: -1 }, COINS)).toHaveProperty('ask');
    for (const bad of [undefined, null, 3, [], {}, true]) expect(readTownPrice(bad, COINS)).toEqual({ ask: '' });
  });
});

describe("a merchant's trades (shopTrades)", () => {
  // Purpose: a trade reads its name, icon, goods with their stock, its makes with each one's cost, and the line on special work.
  it('reads each field of a trade', () => {
    const [netting, ...rest] = shopTrades(NETS, COINS);
    expect(rest).toEqual([]);
    expect(netting).toMatchObject({ id: 'netting', name: 'Netting', icon: 'rope-coil', specialWork: 'A net to order takes a week.' });
    expect(netting!.goods).toEqual([
      { itemId: 'hand-net', price: null, availability: undefined, inStock: true, note: 'Woven while you watch' },
      { itemId: 'eel-spear', price: { coins: { heron: 4 } }, availability: undefined, inStock: false, note: '' },
      { itemId: 'float', price: null, availability: { chance: '2-in-6' }, inStock: null, note: '' },
    ]);
    expect(netting!.makes).toEqual([
      { id: 'plain', name: 'Plain', note: '', conditionId: '', cost: { factor: 125 }, items: null, inStock: null },
      { id: 'tarred', name: 'Tarred', note: 'Black and stiff', conditionId: 'tarred', cost: { factor: 200 }, items: ['hand-net', 'eel-spear'], inStock: ['hand-net'] },
      { id: 'silk', name: 'Silk', note: '', conditionId: '', cost: { coins: { crown: 5 } }, items: null, inStock: false },
      { id: 'knotted', name: 'Knotted', note: '', conditionId: '', cost: null, items: null, inStock: null },
    ]);
  });

  // Purpose: a merchant with no trades gives one trade, "Goods", of its stock lines; with no stock either, an empty one.
  it('gives one trade, "Goods", when the pack names none', () => {
    const goods = [{ itemId: 'eel-pie', price: { coins: { heron: 2 } }, availability: undefined, inStock: null, note: 'Fresh daily' }];
    const stock = [{ itemId: 'eel-pie', price: { heron: 2 }, qty: '1d6', note: 'Fresh daily' }];
    const one = { id: 'goods', name: 'Goods', icon: '', makes: [], specialWork: '' };
    expect(shopTrades({ stock }, COINS)).toEqual([{ ...one, goods }]);
    for (const trades of [[], 'netting', [{ goods: [] }], [7]]) expect(shopTrades({ stock, trades }, COINS)).toEqual([{ ...one, goods }]);
    expect(shopTrades({}, COINS)).toEqual([{ ...one, goods: [] }]);
  });

  // Purpose: a part written wrong is left out or is Ask, and the rest of the trade still reads: a wrong factor never
  // sells a thing at its plain price.
  it('holds with each bad shape', () => {
    const [trade] = shopTrades(
      { trades: [{ name: 'Odd', icon: 7, specialWork: 3, goods: [{ price: { heron: 1 } }, 'net', { itemId: 'net', inStock: 'often' }], makes: [{ factor: 200 }, { name: 'Half', factor: 12.5 }, { name: 'Free', factor: 0 }, { name: 'Both', factor: 200, price: { heron: 9 } }, { name: 'Lists', items: 'net', inStock: 4 }] }] },
      COINS,
    );
    expect(trade).toMatchObject({ id: 'odd', icon: '', specialWork: '' });
    expect(trade!.goods).toEqual([{ itemId: 'net', price: null, availability: undefined, inStock: null, note: '' }]);
    expect(trade!.makes.map((m) => [m.name, m.cost])).toEqual([['Half', { ask: '' }], ['Free', { factor: 0 }], ['Both', { coins: { heron: 9 } }], ['Lists', null]]);
    expect(trade!.makes[3]).toMatchObject({ items: null, inStock: null });
    expect(shopTrades({ trades: [{ name: 'Bare', goods: 'nets', makes: {} }] }, COINS)).toEqual([{ id: 'bare', name: 'Bare', icon: '', goods: [], makes: [], specialWork: '' }]);
  });
});

describe('what a merchant buys (shopBuys)', () => {
  // Purpose: the kinds, the items and the share a merchant pays are read, with the book's words.
  it('reads what it buys and the share it pays', () => {
    expect(shopBuys({ buys: { kinds: ['pelt', ' herb '], items: ['fen-rules:amber'], share: 80, text: 'In good condition.' } })).toEqual({ buys: true, kinds: ['pelt', 'herb'], items: ['amber'], share: 80, text: 'In good condition.' });
  });

  // Purpose: with no `buys` the merchant buys anything with a price, at the setting's own share; `false` buys nothing.
  it('buys anything when the pack says nothing, and nothing when it says false', () => {
    const anything = { buys: true, kinds: null, items: null, share: null, text: '' };
    expect(shopBuys({})).toEqual(anything);
    expect(shopBuys({ buys: false })).toEqual({ ...anything, buys: false });
  });

  // Purpose: words alone, as older packs write it, are kept and limit nothing; a bad shape reads as nothing said.
  it('keeps words alone, and holds with each bad shape', () => {
    const anything = { buys: true, kinds: null, items: null, share: null, text: '' };
    expect(shopBuys({ buys: 'Pelts at half value' })).toEqual({ ...anything, text: 'Pelts at half value' });
    expect(shopBuys({ buys: { kinds: 'pelt', items: 3, share: 12.5, text: 9 } })).toEqual(anything);
    for (const bad of [7, null, []]) expect(shopBuys({ buys: bad })).toEqual(anything);
  });
});

describe("a merchant's service lines (shopServices)", () => {
  // Purpose: a line reads its price, its unit in words, if it works on an item, if it starts hidden, and the item that holds its price.
  it('reads each field of a line', () => {
    const services = [
      { id: 'read-ring', name: 'Read a ring', price: { crown: 3 }, onItem: true, note: 'By lamplight' },
      { name: 'Ferry', price: { from: { bit: 1 }, to: { bit: 9 } }, per: 'crossing' },
      { name: 'Marsh gin', itemRef: 'fen-rules:marsh-gin', special: true },
    ];
    const plain = { note: '', per: '', onItem: false, special: false, item: null, innList: null, sleeps: null };
    expect(shopServices({ services }, COINS)).toEqual([
      { ...plain, id: 'read-ring', name: 'Read a ring', note: 'By lamplight', price: { coins: { crown: 3 } }, onItem: true },
      { ...plain, id: 'ferry', name: 'Ferry', price: { ask: '1 bit to 9 bit' }, per: 'crossing' },
      { ...plain, id: 'marsh gin', name: 'Marsh gin', price: null, special: true, item: { field: 'itemRef', id: 'marsh-gin', pack: 'fen-rules' } },
    ]);
  });

  // Purpose: a line with no price and no item is Ask; a line with no name is left out; a list that isn't one is empty.
  it('holds with absent fields and each bad shape', () => {
    expect(shopServices({ services: [{ name: 'A tale' }, { price: { bit: 1 } }, 'ferry', { name: 'Odd', per: 4, onItem: 'yes', special: 1 }] }, COINS)).toEqual([
      { id: 'a tale', name: 'A tale', note: '', price: { ask: '' }, per: '', onItem: false, special: false, item: null, innList: null, sleeps: null },
      { id: 'odd', name: 'Odd', note: '', price: { ask: '' }, per: '', onItem: false, special: false, item: null, innList: null, sleeps: null },
    ]);
    expect(shopServices({}, COINS)).toEqual([]);
    expect(shopServices({ services: 'ferry' }, COINS)).toEqual([]);
  });

  // Purpose: a line at an inn says if it is a room or food, and a room its beds; a word or number of no use reads as not said.
  it("reads an inn's room and its beds", () => {
    const of = (line: Record<string, unknown>) => shopServices({ services: [{ name: 'Loft', ...line }] }, COINS).map((read) => [read.innList, read.sleeps]);
    expect(of({ innList: 'lodging', sleeps: 2 })).toEqual([['lodging', 2]]);
    expect(of({ innList: 'food' })).toEqual([['food', null]]);
    for (const line of [{}, { innList: 'bath', sleeps: 0 }, { innList: 1, sleeps: 1.5 }, { innList: null, sleeps: 'two' }]) expect(of(line)).toEqual([[null, null]]);
  });
});

describe('a merchant across the packs', () => {
  const entry = (packId: string, data: Record<string, unknown>) => ({ id: `${packId}-${String(data.id)}`, packId, packName: packId, kind: 'shop' as const, packEntryId: String(data.id), name: String(data.name), data });
  const link = (packId: string, priority: number): StackPack => ({ id: packId, packId, name: packId, priority, kind: 'homebrew', overrides: {} });

  // Purpose: where two packs have the same merchant, the top pack's trades, buys and service lines are the ones read.
  it('reads the top pack’s merchant', () => {
    const top = { id: 'reed-nets', name: 'Reed nets', trades: [{ name: 'Ropes', goods: [] }], buys: { share: 60 }, services: [{ name: 'Splice a rope', price: { bit: 2 } }] };
    const [shop] = resolveStack([entry('low', NETS), entry('high', top)] as Parameters<typeof resolveStack>[0], [link('low', 1), link('high', 2)]);
    expect(shopTrades(shop!.data, COINS).map((t) => t.name)).toEqual(['Ropes']);
    expect(shopBuys(shop!.data).share).toBe(60);
    expect(shopServices(shop!.data, COINS).map((s) => s.name)).toEqual(['Splice a rope']);
  });

  // Purpose: the import keeps a merchant's new fields as the pack wrote them, for the GM alone.
  it('is kept whole by the import', () => {
    const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { name: 'Nets', version: '1', kind: 'adventure' }, locations: [{ id: 'quay', name: 'The quay', type: 'location' }], shops: [NETS] }));
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.entries.find((e) => e.kind === 'shop')!.data).toEqual(NETS);
  });

  // Purpose: the stack's check finds an item that a trade's goods line or a service line names, as it does for a stock line.
  it('names its items for the stack’s check', () => {
    const refs = packReferences({ shops: [{ ...NETS, services: [{ name: 'Marsh gin', itemRef: 'fen-rules:marsh-gin' }] }] }).map((r) => r.id);
    expect(refs).toEqual(['hand-net', 'eel-spear', 'float', 'marsh-gin']);
  });
});
