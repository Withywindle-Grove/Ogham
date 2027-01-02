// The town screen's pure part (M5b step 6c; ST3; 07 Settlements, st-2, and Downtime's lodgings and lifestyles).
// Invented rules only.
import { describe, expect, it } from 'vitest';
import { entryOf, inTownOrder, leftoversOf, packTownPlaces, playerWords, rateWords, readTown, readTownState, shownOf, shownWords, thingsToDoOf, townOverview, townPlaceName, townPlacesOf, withEntry } from './town.ts';
import { mapKeyOf, readFreeAfter, readStoredPlaces } from './townFields.ts';

const base = {
  settlement: {
    services: [
      { id: 'buy-gear', name: 'Buy gear', kind: 'buy', note: 'Rope, lamps and the like.' },
      { id: 'sell-pelts', name: 'Sell pelts', kind: 'sell', rate: 40, note: '' },
      { id: 'strongroom', name: 'Strongroom', kind: 'store' },
      { id: 'gossip', name: 'Hear the gossip', kind: 'other', note: 'An evening at the well.' },
      { name: 'No id', kind: 'buy' },
    ],
  },
  downtime: { lodgings: [{ name: 'The Lantern Rest', rate: { sp: 2 }, per: 'night', sleeps: 2 }], lifestyles: [{ name: 'Modest', rate: { gp: 1 } }] },
};

describe('what the setting says about towns (readTown)', () => {
  // Purpose: the services, lodgings and lifestyles come from the pack's fields, entries without an id or name left out.
  it('reads services, lodgings and lifestyles', () => {
    const town = readTown([base])!;
    expect(town.services.map((s) => s.id)).toEqual(['buy-gear', 'sell-pelts', 'strongroom', 'gossip']);
    expect(town.lodgings).toEqual([{ name: 'The Lantern Rest', rate: '2 sp a night', price: { ask: '2 sp' }, sleeps: 2 }]);
    expect(town.lifestyles).toEqual([{ name: 'Modest', rate: '1 gp a day' }]);
  });

  // Purpose: the pack highest in the stack wins, as the other readers; a setting saying nothing gives null.
  it('takes the top pack and gives null when nothing is said', () => {
    const top = { settlement: { services: [{ id: 'ferry', name: 'Ferry crossing', kind: 'other' }] } };
    expect(readTown([base, top])!.services.map((s) => s.id)).toEqual(['ferry']);
    expect(readTown([base, top])!.lodgings).toHaveLength(1);
    expect(readTown([{ exploration: {} }])).toBeNull();
  });

  // Purpose: rates read as written, in coins, or with a longer period.
  it('says rates in words', () => {
    expect(rateWords({ gp: 1, sp: 5 }, 'night')).toBe('1 gp 5 sp a night');
    expect(rateWords('a song', '')).toBe('a song');
    expect(rateWords(3, 'per week')).toBe('3 per week');
    expect(rateWords(null, 'night')).toBe('');
  });
});

describe("a service's sizes and fee, a stored place and a map's key (#2241)", () => {
  // Purpose: a service reads its settlement sizes and its fee as a share; a service without them reads as before.
  it("reads a service's sizes and fee, and leaves them out when absent", () => {
    const set = {
      settlement: {
        services: [
          { id: 'reed-changer', name: 'Reed changer', kind: 'change', sizes: ['Small town', ' ', 'City'], fee: { share: 3, unit: 'percent' } },
          { id: 'odd-fee', name: 'Odd fee', kind: 'buy', sizes: 'City', fee: { share: 3, unit: 'coins' } },
        ],
      },
    };
    const [changer, odd] = readTown([set])!.services;
    expect(changer).toEqual({ id: 'reed-changer', name: 'Reed changer', kind: 'change', rate: null, note: '', sizes: ['Small town', 'City'], fee: { share: 3 } });
    expect(odd).toEqual({ id: 'odd-fee', name: 'Odd fee', kind: 'buy', rate: null, note: '' });
    expect(readTown([base])!.services[0]).toEqual({ id: 'buy-gear', name: 'Buy gear', kind: 'buy', rate: null, note: 'Rope, lamps and the like.' });
  });

  // Purpose: a money changer (kind `change`) is a place to go among the others, never a thing to do or a shop.
  it('lists a money changer as a place to go', () => {
    const rules = readTown([{ settlement: { services: [{ id: 'reed-changer', name: 'Reed changer', kind: 'change' }] } }]);
    expect(townPlacesOf(rules)).toEqual([{ key: 'service:reed-changer', name: 'Reed changer', group: 'other', words: 'Other, changes coins', note: '' }]);
    expect(thingsToDoOf(rules)).toEqual([]);
  });

  // Purpose: a stored place reads its fee, an amount or a share; the top pack wins, and one with no name is left out.
  it('reads stored places across the stack', () => {
    const low = { downtime: { storedPlaces: [{ name: 'Old vault', kind: 'vault' }] } };
    const top = {
      downtime: {
        storedPlaces: [
          { name: 'Heron strongbox', kind: 'safe', fee: { share: 2, unit: 'percent' } },
          { name: 'Eel cellar', kind: 'cellar', fee: { sp: 5 } },
          { name: 'Plain shelf', kind: 'shelf', fee: { share: 1 } },
          { name: 'Odd shelf', kind: 'shelf', fee: { share: -1 }, freeAfter: 3 },
          { name: 'Bare hut', kind: 'hut' },
          { kind: 'no name' },
        ],
      },
    };
    expect(readStoredPlaces([low])).toEqual([{ name: 'Old vault', kind: 'vault' }]);
    expect(readStoredPlaces([low, top])).toEqual([
      { name: 'Heron strongbox', kind: 'safe', fee: { share: 2 } },
      { name: 'Eel cellar', kind: 'cellar', fee: { amount: '5 sp' } },
      { name: 'Plain shelf', kind: 'shelf', fee: { share: 1 } },
      { name: 'Odd shelf', kind: 'shelf' },
      { name: 'Bare hut', kind: 'hut' },
    ]);
    expect(readStoredPlaces([{ exploration: {} }])).toEqual([]);
  });

  // Purpose: the time past which storing is free is days, or an amount with a unit; it is read in the fee or beside it,
  // for a share and for an amount, and never counts as a coin of the fee.
  it('reads freeAfter with its unit, in the fee or beside it', () => {
    const month = { amount: 1, unit: 'month' };
    const read = (place: Record<string, unknown>) => readStoredPlaces([{ downtime: { storedPlaces: [{ name: 'Vault', kind: 'safe', ...place }] } }])[0];
    expect(read({ fee: { share: 2, unit: 'percent', freeAfter: 30 } })).toEqual({ name: 'Vault', kind: 'safe', fee: { share: 2 }, freeAfter: { amount: 30, unit: 'day' } });
    expect(read({ fee: { share: 2, unit: 'percent' }, freeAfter: month })).toEqual({ name: 'Vault', kind: 'safe', fee: { share: 2 }, freeAfter: month });
    expect(read({ fee: { sp: 5, freeAfter: 30 } })).toEqual({ name: 'Vault', kind: 'safe', fee: { amount: '5 sp' }, freeAfter: { amount: 30, unit: 'day' } });
    expect(read({ fee: '1 gp', freeAfter: { amount: 2, unit: 'Weeks' } })?.freeAfter).toEqual({ amount: 2, unit: 'week' });
  });

  // Purpose: a freeAfter the app can't count is left out, never guessed.
  it('leaves out a freeAfter it cannot count', () => {
    const bad = [-1, 1.5, '30', null, {}, { amount: 1 }, { amount: 1, unit: 'tide' }, { amount: -1, unit: 'month' }];
    expect(bad.map(readFreeAfter)).toEqual(bad.map(() => null));
    expect(readFreeAfter(0)).toEqual({ amount: 0, unit: 'day' });
  });

  // Purpose: a stored place behind an option is read only while its option is on.
  it("keeps a stored place's option", () => {
    const set = { downtime: { storedPlaces: [{ name: 'Guild vault', kind: 'vault', option: 'guild-vaults' }] } };
    expect(readStoredPlaces([set])).toEqual([]);
    expect(readStoredPlaces([set], { 'guild-vaults': 'on' })).toEqual([{ name: 'Guild vault', kind: 'vault' }]);
  });

  // Purpose: a map's key reads each line with a mark and a name, a number mark as words; none gives an empty key.
  it("reads a map's key", () => {
    const map = { id: 'reedmouth-map', type: 'map', key: [{ mark: 1, name: 'The Reed Market' }, { mark: 'A', name: 'Heron gate' }, { mark: '', name: 'No mark' }, { mark: 2 }, 'odd'] };
    expect(mapKeyOf(map)).toEqual([
      { mark: '1', name: 'The Reed Market' },
      { mark: 'A', name: 'Heron gate' },
    ]);
    expect([mapKeyOf({ type: 'map' }), mapKeyOf({ key: 'none' }), mapKeyOf(undefined)]).toEqual([[], [], []]);
  });
});

describe('the places in town and things to do', () => {
  // Purpose: places to go are grouped shops, lodgings, others; kind `other` is a thing to do, not a place.
  it('groups the places and lists the things to do', () => {
    const rules = readTown([base]);
    const places = townPlacesOf(rules);
    expect(places.map((p) => [p.key, p.group])).toEqual([
      ['service:buy-gear', 'shop'],
      ['service:sell-pelts', 'shop'],
      ['lodging:the lantern rest', 'lodging'],
      ['service:strongroom', 'other'],
    ]);
    expect(places[1]!.words).toBe('Shop, buys at 40% of the price');
    expect(places[2]!.words).toBe('Lodging, 2 sp a night, sleeps 2');
    expect(thingsToDoOf(rules).map((t) => t.name)).toEqual(['Hear the gossip']);
    expect(townPlacesOf(null)).toEqual([]);
  });

  // Purpose (2c, pf-5): a lodging's grade is said after "Lodging", and the pack's inn that offers it is kept on the
  // place for the town page; a lodging without them reads as before.
  it("says a lodging's grade and keeps its inn", () => {
    const rules = readTown([{ downtime: { lodgings: [{ name: 'A room above the quay', grade: 'Comfortable', placeId: 'eel-and-lantern', rate: { sp: 2 }, per: 'night' }] } }]);
    expect(rules!.lodgings).toEqual([{ name: 'A room above the quay', rate: '2 sp a night', price: { ask: '2 sp' }, sleeps: null, grade: 'Comfortable', placeId: 'eel-and-lantern' }]);
    const [room] = townPlacesOf(rules);
    expect(room!.words).toBe('Lodging, Comfortable, 2 sp a night');
    expect(room!.placeId).toBe('eel-and-lantern');
    expect(townPlacesOf(readTown([base]))[2]!.placeId).toBeUndefined();
  });

  // Purpose: a place nobody touched is hidden and open; a change keeps the other field and the other places.
  it('keeps what the GM set, one place at a time', () => {
    const [stall, , inn] = townPlacesOf(readTown([base]));
    expect(entryOf({}, stall!)).toEqual({ name: 'Buy gear', kind: 'shop', shown: false, open: true });
    const shown = withEntry({}, stall!, { shown: true });
    const closed = withEntry(shown, inn!, { open: false });
    expect(closed).toEqual({
      'service:buy-gear': { name: 'Buy gear', kind: 'shop', shown: true, open: true },
      'lodging:the lantern rest': { name: 'The Lantern Rest', kind: 'lodging', shown: false, open: false },
    });
    expect(shownWords(townPlacesOf(readTown([base])), closed)).toBe('1 of 4 shown to players');
  });

  // Purpose: stored entries that aren't written right are left out when read back.
  it('reads the stored town safely', () => {
    expect(readTownState({ a: { name: 'Stall', kind: 'shop', shown: true, open: false }, b: { name: '', shown: true, open: true }, c: 'odd' })).toEqual({
      a: { name: 'Stall', kind: 'shop', shown: true, open: false },
    });
    expect(readTownState(null)).toEqual({});
  });

  // Purpose: a player's line says what the place does (from their own pack when it has it) and whether it's open.
  it("says a player's line", () => {
    const places = townPlacesOf(readTown([base]));
    expect(playerWords({ key: 'service:sell-pelts', kind: 'shop', open: false }, places)).toBe('Shop, buys at 40% of the price, Closed');
    expect(playerWords({ key: 'service:gone', kind: 'lodging', open: true }, places)).toBe('Lodging, Open');
  });
});

describe("town entries' options and a rules overlay's lists (fix-town-options-and-stack)", () => {
  /** readTown with the campaign's choices (the fix's second argument). */
  const readWith = readTown as unknown as (sets: readonly Record<string, unknown>[], choices: Record<string, string>) => ReturnType<typeof readTown>;

  // Purpose: a service, lodging or lifestyle carrying `option` is in play only while its choice is on (of-3).
  it('keeps an entry only while its option is on', () => {
    const sets = [
      {
        settlement: { services: [{ id: 'valuer', name: 'The Valuer', kind: 'identify', option: 'valuing' }, { id: 'stall', name: 'Stall', kind: 'buy' }] },
        downtime: { lodgings: [{ name: 'The Net Loft', rate: { sp: 1 }, per: 'night', option: 'lofts=on' }], lifestyles: [{ name: 'Threadbare', rate: { sp: 1 }, option: 'living-costs=on' }] },
      },
    ];
    const off = readWith(sets, { valuing: 'off', lofts: 'off', 'living-costs': 'off' })!;
    expect(off.services.map((s) => s.id)).toEqual(['stall']);
    expect(off.lodgings).toEqual([]);
    expect(off.lifestyles).toEqual([]);
    const on = readWith(sets, { valuing: 'on', lofts: 'on', 'living-costs': 'on' })!;
    expect(on.services.map((s) => s.id)).toEqual(['valuer', 'stall']);
    expect(on.lodgings.map((l) => l.name)).toEqual(['The Net Loft']);
    expect(on.lifestyles).toEqual([{ name: 'Threadbare', rate: '1 sp a day' }]);
  });

  // Purpose: an entry whose `option` is a list (of-12) is in play while any of its choices is made, and only then.
  it('reads an option list on a town entry', () => {
    const sets = [{ settlement: { services: [{ id: 'tide-clerk', name: 'The Tide Clerk', kind: 'store', option: ['tides=high', 'tides=spring'] }, { id: 'stall', name: 'Stall', kind: 'buy' }] } }];
    expect(readWith(sets, { tides: 'spring' })!.services.map((s) => s.id)).toEqual(['tide-clerk', 'stall']);
    expect(readWith(sets, { tides: 'high' })!.services.map((s) => s.id)).toEqual(['tide-clerk', 'stall']);
    expect(readWith(sets, { tides: 'low' })!.services.map((s) => s.id)).toEqual(['stall']);
    expect(readWith(sets, {})!.services.map((s) => s.id)).toEqual(['stall']);
  });

  // Purpose: a rules overlay's fragment (`extends` the base's rules set, ov-1) merges the town's lists by id: the base's
  // order kept, the overlay's copy of the same id in its place, new ids after; lodgings without an id merge by name.
  it('merges an overlay into the base by id, lodgings by name', () => {
    const base = {
      id: 'quay-rules',
      settlement: { services: [{ id: 'a', name: 'Stall A', kind: 'buy' }, { id: 'b', name: 'Stall B', kind: 'buy' }] },
      downtime: { lodgings: [{ name: 'The Lantern Rest', rate: { sp: 2 }, per: 'night' }] },
    };
    const overlay = {
      id: 'harbour-rules',
      extends: 'quay-rules',
      settlement: { services: [{ id: 'a', name: 'Stall A, rebuilt', kind: 'buy' }, { id: 'c', name: 'Stall C', kind: 'buy' }] },
      downtime: { lodgings: [{ name: 'The Lantern Rest', rate: { sp: 3 }, per: 'night' }, { name: 'The Net Loft', rate: { sp: 1 }, per: 'night' }] },
    };
    const town = readWith([base, overlay], {})!;
    expect(town.services.map((s) => s.name)).toEqual(['Stall A, rebuilt', 'Stall B', 'Stall C']);
    expect(town.lodgings.map((l) => `${l.name}: ${l.rate}`)).toEqual(['The Lantern Rest: 3 sp a night', 'The Net Loft: 1 sp a night']);
  });
});

describe("a place in town as an ask names it (townPlaceName; TC13 piece B)", () => {
  // Purpose: a shop with a map number reads it first, with the place page's full stop ("3. The Reed Market"), and a name that already starts with it isn't doubled.
  it('with a map number: "3. The Reed Market"', () => {
    expect(townPlaceName({ name: 'The Reed Market', mapNumber: '3' })).toBe('3. The Reed Market');
    expect(townPlaceName({ name: '3 The Reed Market', mapNumber: '3' })).toBe('3. The Reed Market');
  });

  // Purpose: a shop with no map number, as every service is today, keeps its plain name.
  it('with none: the plain name', () => {
    expect(townPlaceName({ name: 'The Reed Market' })).toBe('The Reed Market');
    expect(townPlaceName({ name: 'The Reed Market', mapNumber: null })).toBe('The Reed Market');
  });
});

describe("the town's Overview on the GM's card (piece E, TC1; TW1)", () => {
  // Purpose: Overview says Safe or Hostile and the cost of living, in TW1's words: "Safe. Living: Comfortable, 2 herons a day."
  it('reads Safe and the cost of living as one line', () => {
    expect(townOverview('safe', { services: [], lodgings: [], lifestyles: [{ name: 'Comfortable', rate: '2 herons a day' }] })).toBe('Safe. Living: Comfortable, 2 herons a day.');
    expect(townOverview('hostile', null)).toBe('Hostile.');
  });

  // Purpose: a lifestyle with no rate is its name alone, two lifestyles are two sentences, and a town with neither says nothing.
  it('keeps each lifestyle, and is empty with nothing to say', () => {
    const rules = { services: [], lodgings: [], lifestyles: [{ name: 'Poor', rate: '' }, { name: 'Modest', rate: '1 gp a day.' }] };
    expect(townOverview(null, rules)).toBe('Living: Poor. Living: Modest, 1 gp a day.');
    expect(townOverview(null, null)).toBe('');
    expect(townOverview(null, { services: [], lodgings: [], lifestyles: [] })).toBe('');
  });
});

describe("a town's own places from its pack (piece F, TC2; tn-3)", () => {
  const inside = [
    { entryId: 'tanner', name: 'Hob Tanner’s', key: '10' },
    { entryId: 'shed', name: 'The net shed', key: null },
    { entryId: 'chapel', name: 'The Lantern Chapel', key: '1' },
    { entryId: 'market', name: 'The Reed Market', key: '3' },
    { entryId: 'annex', name: 'The chapel annex', key: '1a' },
    { entryId: 'alley', name: 'An alley', key: '' },
  ];
  // Purpose: the places come in the map key's order (numbers as numbers, "1a" after "1"), then those with no number by name.
  it("lists them in the map key's order, then the unnumbered by name", () => {
    const list = packTownPlaces(inside, new Set(), new Map());
    expect(list.map((p) => townPlaceName(p))).toEqual(['1. The Lantern Chapel', '1a. The chapel annex', '3. The Reed Market', '10. Hob Tanner’s', 'An alley', 'The net shed']);
    expect(list.map((p) => p.key)).toEqual(['place:chapel', 'place:annex', 'place:market', 'place:tanner', 'place:alley', 'place:shed']);
  });

  // Purpose (sh-1, piece C): a place a pack's shop names is stored as a shop, every other as "other"; the few words are the pack's line.
  it('makes a shop of a place a shop names, and gives each its line', () => {
    const list = packTownPlaces(inside, new Set(['market']), new Map([['chapel', 'A squat stone chapel.']]));
    const market = list.find((p) => p.key === 'place:market')!;
    expect(market.group).toBe('shop');
    expect(withEntry({}, market, { shown: true })['place:market']).toEqual({ name: 'The Reed Market', kind: 'shop', shown: true, open: true });
    expect(list.find((p) => p.key === 'place:chapel')).toMatchObject({ group: 'other', words: 'A squat stone chapel.' });
    expect(list.find((p) => p.key === 'place:shed')!.words).toBe('');
  });
});

describe('places still shown from before, and what Hide all hides (piece F, TW1d)', () => {
  const rules = readTown([base]);
  const own = packTownPlaces([{ entryId: 'chapel', name: 'The Lantern Chapel', key: '1' }, { entryId: 'hall', name: 'Wardens’ Hall', key: '2' }], new Set(), new Map());
  const state = {
    'place:chapel': { name: 'The Lantern Chapel', kind: 'other', shown: true, open: true },
    'service:buy-gear': { name: 'Buy gear', kind: 'shop', shown: true, open: true },
    'lodging:the lantern rest': { name: 'The Lantern Rest', kind: 'lodging', shown: false, open: true },
    'service:gone': { name: 'A stall the choices took away', kind: 'shop', shown: true, open: true },
  };
  // Purpose: a leftover is an entry still shown that is not in the town's own list; a hidden one, and one players can't see, are not.
  it('lists the shown entries outside the town list, with their words', () => {
    const left = leftoversOf(state, own, rules);
    expect(left.map((p) => p.key)).toEqual(['service:buy-gear']);
    expect(left[0]).toMatchObject({ name: 'Buy gear', group: 'shop', words: 'Shop, sells' });
    expect(left[0]!.mapNumber).toBeUndefined();
    expect(leftoversOf({}, own, rules)).toEqual([]);
  });

  // Purpose (hx-2): Hide all hides exactly what is shown, the town's own and the leftovers; nothing shown, nothing to hide.
  it('hides exactly the rows shown', () => {
    const rows = [...own, ...leftoversOf(state, own, rules)];
    expect(shownOf(rows, state).map((p) => p.key)).toEqual(['place:chapel', 'service:buy-gear']);
    expect(shownOf(own, {})).toEqual([]);
  });
});

describe('a place in town an Update renamed (#533)', () => {
  const [chapel] = packTownPlaces([{ entryId: 'chapel-now', name: 'The Lantern Chapel', key: '1', oldIds: ['chapel'] }], new Set(), new Map());
  const entry = (shown: boolean, open = true) => ({ name: 'The Lantern Chapel', kind: 'other', shown, open });

  // Purpose: shown again after the rename, it comes back as one line, under the key its campaign place was made with: players
  // read its pieces by that key.
  it('shows it again under the key it was made with, and no other', () => {
    const [was, now] = ['place:chapel', 'place:chapel-now'];
    expect(withEntry({ [was]: entry(false), [now]: entry(false) }, chapel!, { shown: true }, was)).toEqual({ [was]: entry(true), [now]: entry(false) });
    expect(withEntry({ [now]: entry(true) }, chapel!, { shown: true }, was)).toEqual({ [was]: entry(true), [now]: entry(false) });
    expect(withEntry({}, chapel!, { shown: true }, was)).toEqual({ [was]: entry(true) });
    expect(withEntry({ [was]: entry(true), [now]: entry(true) }, chapel!, { shown: false }, was)).toEqual({ [was]: entry(false), [now]: entry(false) });
  });

  // Purpose: a place never made in the campaign has no pieces shown, so the key the list holds will do, still as one line.
  it('shows one never made under the key the list holds', () => {
    expect(withEntry({ 'place:chapel': entry(false) }, chapel!, { shown: true })).toEqual({ 'place:chapel': entry(true) });
    expect(withEntry({ 'place:chapel': entry(false), 'place:chapel-now': entry(false) }, chapel!, { shown: true })).toEqual({ 'place:chapel': entry(false), 'place:chapel-now': entry(true) });
    expect(withEntry({}, chapel!, { shown: true })).toEqual({ 'place:chapel-now': entry(true) });
  });

  // Purpose: closed for the day, the line players read says so, and nothing is shown or hidden by it.
  it('closes it under every key, showing and hiding nothing', () => {
    expect(withEntry({ 'place:chapel': entry(true), 'place:chapel-now': entry(false) }, chapel!, { open: false })).toEqual({ 'place:chapel': entry(true, false), 'place:chapel-now': entry(false, false) });
  });
});

describe("the one order of places in a town (inTownOrder; cs-6, town-rest l.450)", () => {
  // Purpose: numbered places come first, by number as numbers ("4a" after "4", "10" after "9"), then those with no number by name, whatever the names.
  it('puts numbers first as numbers, then the unnumbered by name', () => {
    const list = [
      { key: null, name: 'Ash Yard' },
      { key: '10', name: 'Bell Tower' },
      { key: '4a', name: 'Cooper' },
      { key: ' ', name: 'Apple Stall' },
      { key: '4', name: 'Weir Market' },
      { key: '1', name: 'Zed Inn' },
    ];
    expect(inTownOrder(list, (p) => p.key, (p) => p.name).map((p) => p.name)).toEqual(['Zed Inn', 'Weir Market', 'Cooper', 'Bell Tower', 'Apple Stall', 'Ash Yard']);
  });
});
