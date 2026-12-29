// Tests for the pack checker's rules for what a town sells (scripts/pack-town-trade.mjs; #2242; docs/specs/town.md,
// TWN1; Testing seam 1), through the one entry check-pack.mjs calls. Invented packs only.
import { describe, expect, it } from 'vitest';
import { betweenAdventuresFindings } from './pack-between-adventures.mjs';

/** An invented town with every field written as 07 says: nothing to say. */
const good = () => ({
  rulesSets: [
    {
      id: 'fen',
      currency: [
        { key: 'crown', label: 'crowns', valueInBase: 100 },
        { key: 'heron', label: 'herons', valueInBase: 10 },
      ],
      betweenAdventures: { fullDayRest: { heal: '1d4', text: 'A day by the fire.' } },
      settlement: { services: [{ id: 'value-gem', name: 'Value a gem', kind: 'identify', price: { crown: 1 }, per: 'gem', onItem: true }] },
    },
  ],
  images: [{ id: 'art-quay', type: 'art', visibility: 'revealable', file: 'art/quay.webp', alt: 'A quay at dusk.' }],
  items: [{ id: 'hand-net', name: 'Hand net' }, { id: 'loft', name: 'Loft', establishment: 'poor', innList: 'lodging' }],
  npcs: [{ id: 'lanterns', name: 'The Reed Lanterns', group: true }],
  locations: [
    { id: 'reedmouth', name: 'Reedmouth', settlement: { size: 'City', arrival: 'art-quay', prices: { text: 'The road is long.', factor: 200, factors: { armour: 150 }, notSold: ['boat'], onlySold: { mount: ['mule'] } } } },
    { id: 'heron-rest', name: 'The Heron Rest', parentId: 'reedmouth', offers: ['shop', 'lodging'], quality: { lodging: 'fancy', food: 'common' }, gm: { text: { blocks: [{ box: [{ p: 'They watch the quay.' }], group: true }] } } },
  ],
  shops: [
    {
      id: 'nets',
      name: 'Nets',
      locationId: 'heron-rest',
      trades: [{ id: 'netting', name: 'Netting', icon: 'rope-coil', goods: [{ itemId: 'hand-net', inStock: true, price: { heron: 4 } }], makes: [{ id: 'tarred', name: 'Tarred', factor: 200, items: ['hand-net'], inStock: ['hand-net'] }, { id: 'silk', name: 'Silk', price: { crown: 5 } }], specialWork: 'A week.' }],
      buys: { kinds: ['net'], items: ['hand-net'], share: 60, text: 'In good condition.' },
      services: [{ name: 'Ferry', price: { from: { heron: 1 }, to: { heron: 9 } }, per: 'crossing' }, { name: 'A tale', price: 'A tale in return', special: true }],
    },
  ],
});

/** The findings of the good pack after one change to it. */
const after = (change) => {
  const pack = good();
  change(pack);
  return betweenAdventuresFindings(pack);
};

describe('a town written as 07 says', () => {
  // Purpose: every new field, written right, gives no error and no note; so does a pack that uses none of them.
  it('has nothing to say', () => {
    expect(betweenAdventuresFindings(good())).toEqual({ errors: [], notes: [] });
    expect(betweenAdventuresFindings({ locations: [{ id: 'hut', name: 'Hut' }], shops: [{ id: 's', name: 'S', stock: [{ itemId: 'x' }] }], items: [{ id: 'x' }], npcs: [{ id: 'n' }] })).toEqual({ errors: [], notes: [] });
  });
});

describe('mistakes that would charge a wrong sum or lose a picture are errors', () => {
  // Purpose: a factor or a share that isn't a whole percentage is an error that names the entry and the field.
  it('names each factor and share', () => {
    const { errors, notes } = after((pack) => {
      Object.assign(pack.locations[0].settlement.prices, { factor: 1.5, factors: { armour: '150' } });
      pack.shops[0].trades[0].makes[0].factor = 2.5;
      pack.shops[0].buys.share = 0.5;
    });
    expect(notes).toEqual([]);
    expect(errors).toEqual([
      'locations: "reedmouth": settlement.prices.factor should be a whole percentage (150 is half as much again).',
      'locations: "reedmouth": settlement.prices.factors.armour should be a whole percentage (150 is half as much again).',
      'shops: "nets": trade "netting": make "tarred": factor should be a whole percentage of the item\'s price (200 is twice the price).',
      'shops: "nets": buys.share should be a whole percentage of the price (50 is half).',
    ]);
    expect(after((pack) => (pack.locations[0].settlement.prices.factors = [150])).errors).toEqual(['locations: "reedmouth": settlement.prices.factors should be { "<item category>": 150 }, each a whole percentage.']);
  });

  // Purpose: an arrival picture that is a map, or that the pack lacks, is an error: a map would name the town's places.
  it('names an arrival picture players may not get', () => {
    expect(after((pack) => (pack.images[0].type = 'map')).errors).toEqual(['locations: "reedmouth": settlement.arrival names "art-quay", which is of type "map", not art; no picture is kept.']);
    expect(after((pack) => (pack.images = [])).errors).toEqual(['locations: "reedmouth": settlement.arrival names "art-quay", which isn\'t one of this pack\'s images; no picture is kept.']);
  });
});

describe('other mistakes are notes', () => {
  // Purpose: a place's offers and quality outside the known words, and a quality on a place that takes no guests, are said.
  it("names a place's offers and quality", () => {
    const inn = 'locations: "heron-rest"';
    expect(after((pack) => Object.assign(pack.locations[1], { offers: ['shop', 'ferry'], quality: 'splendid' }))).toEqual({
      errors: [],
      notes: [
        `${inn}: offers "ferry" isn't one the app knows (shop, service, lodging); it is left out.`,
        `${inn}: quality "splendid" isn't one the app knows (poor, common, fancy); it is left out.`,
        `${inn}: it has a quality and doesn't offer "lodging"; write "lodging" in offers.`,
      ],
    });
    expect(after((pack) => (pack.locations[1].quality = { food: 'grand' })).notes).toEqual([`${inn}: quality.food "grand" isn't one the app knows (poor, common, fancy); it is left out.`]);
    expect(after((pack) => (pack.locations[1].quality = {})).notes).toEqual([`${inn}: quality should be one of poor, common, fancy, or { lodging, food }.`]);
  });

  // Purpose: a town's price rule of a wrong shape, and one with no words for the shop, are said.
  it("names a town's price rule", () => {
    const at = 'locations: "reedmouth": settlement.prices';
    expect(after((pack) => (pack.locations[0].settlement.prices = 'dear')).notes).toEqual([`${at} should be { text, factor, factors, notSold, onlySold }; the app reads no rule.`]);
    expect(after((pack) => (pack.locations[0].settlement.prices = { notSold: 'boat', onlySold: { mount: 'mule' } })).notes).toEqual([
      `${at}.notSold should be a list of item categories.`,
      `${at}.onlySold should be { "<item category>": [item ids] }.`,
      `${at} has no text; a shop then changes its prices and doesn't say why.`,
    ]);
  });

  // Purpose: each mistake in a trade and its makes is said with the merchant, the trade and the make.
  it('names each mistake in a trade', () => {
    const trade = 'shops: "nets": trade "netting"';
    const { errors, notes } = after((pack) => {
      Object.assign(pack.shops[0].trades[0], {
        icon: 'no-such-icon',
        specialWork: 7,
        goods: [{ price: { heron: 1 } }, { itemId: 'hand-net', inStock: 'often' }],
        makes: [{ factor: 200 }, { id: 'tarred', name: 'Tarred', factor: 200, price: { heron: 1 }, items: ['eel-spear'], inStock: 3 }, { id: 'tarred', name: 'Tarred again' }],
      });
    });
    expect(errors).toEqual([]);
    expect(notes).toEqual([
      `${trade}: icon "no-such-icon" isn't in the app's icon set.`,
      `${trade}: specialWork should be words, the book's line on the time for special work.`,
      `${trade}: goods line 1 names no item, so the app leaves it out; give its itemId (this pack) or itemRef ("<pack>:<item id>").`,
      `${trade}: goods line 2: inStock should be true or false; it is left out.`,
      `${trade}: makes: entry 1 has no name; the app leaves it out.`,
      `${trade}: makes: two entries have the id "tarred"; each needs its own.`,
      `${trade}: make "tarred": it has a price and a factor; the price is read.`,
      `${trade}: make "tarred": items names "eel-spear", which isn't one of the trade's goods.`,
      `${trade}: make "tarred": inStock should be true, false or a list of item ids; it is left out.`,
    ]);
  });

  // Purpose: trades, goods or makes that are no list, and stock beside trades, are said.
  it('names a list that is none, and stock beside trades', () => {
    expect(after((pack) => (pack.shops[0].trades = 'nets')).notes).toEqual(['shops: "nets": trades should be a list; the app reads the stock as one trade, "Goods".']);
    expect(after((pack) => Object.assign(pack.shops[0].trades[0], { goods: 'nets', makes: {} })).notes).toEqual([
      'shops: "nets": trade "netting": goods should be a list of lines ({ "itemId": … }); the trade sells nothing.',
      'shops: "nets": trade "netting": makes should be a list; the app reads none.',
    ]);
    expect(after((pack) => (pack.shops[0].stock = [{ itemId: 'hand-net' }])).notes).toEqual(['shops: "nets": it has trades, so its stock lines are no trade of their own; put them in a trade\'s goods.']);
  });

  // Purpose: what a merchant buys, in words alone or in a wrong shape, is said; `false` is right.
  it('names what a merchant buys', () => {
    const at = 'shops: "nets": buys';
    expect(after((pack) => (pack.shops[0].buys = false)).notes).toEqual([]);
    expect(after((pack) => (pack.shops[0].buys = 'Pelts')).notes).toEqual([`${at} is words alone, which limit nothing: the merchant buys anything with a price. Write { kinds, items, share, text }, or false for nothing.`]);
    expect(after((pack) => (pack.shops[0].buys = 7)).notes).toEqual([`${at} should be { kinds, items, share, text }, or false for nothing; the merchant buys anything with a price.`]);
    expect(after((pack) => (pack.shops[0].buys = { kinds: 'net', items: [3] })).notes).toEqual([`${at}.kinds should be a list of item categories.`, `${at}.items should be a list of item ids.`]);
  });

  // Purpose: a service line's price with a coin the pack's setting lacks or of no known shape, and its other fields written
  // wrong, are said, for a merchant and for a common service.
  it('names a service line', () => {
    const line = 'shops: "nets": service "Ferry"';
    expect(after((pack) => (pack.shops[0].services = [{ name: 'Ferry', price: { from: { shell: 1 }, to: 4 }, per: 3, onItem: 'yes', special: 1 }])).notes).toEqual([
      `${line}: price.from should be whole numbers of the setting's coins (crown, heron); the row shows Ask.`,
      `${line}: price.to should be coins ({ "<coin>": 3 }), { from, to } or words; the row shows Ask.`,
      `${line}: per should be words, the unit of the price ("night").`,
      `${line}: onItem should be true or false; it reads as false.`,
      `${line}: special should be true or false; it reads as false.`,
    ]);
    expect(after((pack) => (pack.rulesSets[0].settlement.services[0].price = { shell: 2 })).notes).toEqual(['rulesSets: "fen": settlement.services "value-gem": price should be whole numbers of the setting\'s coins (crown, heron); the row shows Ask.']);
    expect(after((pack) => (pack.shops[0].services = [{ price: { heron: 1 } }])).notes).toEqual(['shops: "nets": services: entry 1 has no name; the app leaves it out.']);
  });

  // Purpose: an inn's room written right is silent; a wrong list word, wrong beds, beds on food, and a room where nobody sleeps are said (#2269).
  it("names an inn's room that is not read", () => {
    const line = 'shops: "nets": service "Attic"';
    const of = (fields, place = 'heron-rest') =>
      after((pack) => {
        pack.shops[0].locationId = place;
        pack.shops[0].services = [{ name: 'Attic', price: { heron: 5 }, ...fields }];
      }).notes;
    expect(of({ innList: 'lodging', sleeps: 2 })).toEqual([]);
    expect(of({ innList: 'food' })).toEqual([]);
    expect(of({ innList: 'bath' })).toEqual([`${line}: innList should be "lodging" or "food"; it reads as food.`]);
    expect(of({ innList: 'lodging', sleeps: 0 })).toEqual([`${line}: sleeps should be a whole number above 0, the room's beds; it is left out.`]);
    expect(of({ sleeps: 2 })).toEqual([`${line}: it has beds (sleeps) and isn't a room; write innList "lodging".`]);
    expect(of({ innList: 'lodging' }, 'reedmouth')).toEqual([`${line}: it is a room, and the merchant's place doesn't offer "lodging"; nobody can take it.`]);
  });

  // Purpose: a room of the rules set that names an inn is said, as players never read it; one that names none is not (#2269).
  it('names a room of the rules set that names an inn', () => {
    const of = (room) => after((pack) => (pack.rulesSets[0].downtime = { lodgings: [{ name: 'Loft', rate: { heron: 2 }, ...room }] })).notes;
    expect(of({})).toEqual([]);
    expect(of({ placeId: 'heron-rest' })).toEqual(['rulesSets: "fen": downtime.lodgings "Loft" has a placeId; players never read such a room. Write it as a line of the inn\'s merchant (shops, services) with innList "lodging".']);
  });

  // Purpose: an adventure names no coins, so any coin passes there; a price in parts of a coin does not.
  it('checks only the numbers where the pack names no coins', () => {
    const shops = (price) => betweenAdventuresFindings({ shops: [{ id: 's', name: 'S', services: [{ name: 'Ferry', price }] }] }).notes;
    expect(shops({ shell: 2 })).toEqual([]);
    expect(shops({ shell: 2.5 })).toEqual(['shops: "s": service "Ferry": price should be whole numbers of the setting\'s coins; the row shows Ask.']);
  });

  // Purpose: the group mark that isn't true or false, or that stands on a block that is no box, is said.
  it('names a group mark that is not read', () => {
    expect(after((pack) => (pack.npcs[0].group = 'gang')).notes).toEqual(['npcs: "lanterns": group should be true or false; it reads as false.']);
    expect(after((pack) => (pack.locations[1].gm.text.blocks = [{ p: 'A quay.', group: true }, { box: [], group: 1 }])).notes).toEqual([
      'locations: "heron-rest": gm.text block 1: group is read on a box only; it is not read here.',
      'locations: "heron-rest": gm.text block 2: group should be true or false; it reads as false.',
    ]);
  });

  // Purpose: an item on an inn's list with one of its two words missing or unknown is said.
  it("names an item on no inn's list", () => {
    expect(after((pack) => delete pack.items[1].innList).notes).toEqual(['items: "loft": it has an establishment and no innList; an inn lists it only with both.']);
    expect(after((pack) => Object.assign(pack.items[1], { establishment: 'grand', innList: 'bath' })).notes).toEqual([
      'items: "loft": establishment "grand" isn\'t one the app knows (poor, common, fancy); no inn lists it.',
      'items: "loft": innList should be "lodging" or "food"; no inn lists it.',
    ]);
  });

  // Purpose: a full day of rest of a wrong shape, with a wrong amount or with no words, is said.
  it('names a full day of rest', () => {
    const at = 'rulesSets: "fen": betweenAdventures.fullDayRest';
    expect(after((pack) => (pack.rulesSets[0].betweenAdventures.fullDayRest = 1)).notes).toEqual([`${at} should be { heal, text }; the app offers no full day of rest.`]);
    expect(after((pack) => (pack.rulesSets[0].betweenAdventures.fullDayRest = { heal: 'a lot' })).notes).toEqual([`${at}.heal should be a whole number above 0, or dice ("1d4").`, `${at} has no text, the rule in the book's words.`]);
  });
});
