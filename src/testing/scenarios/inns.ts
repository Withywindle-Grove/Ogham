// The world of the inns of a town (#2269; townInn.scenario.ts, townInnHidden.scenario.ts, townInnUndo.scenario.ts): the
// expedition ended in a market town. Wren (Player A's) stands in the Heron Rest with some coin, Ash (Player B's) on the
// town's own page. The town has a tavern with food only, and an inn that nobody was told of. Every name is invented.
import type { TownPlaceRef } from '../../modules/expedition/town.ts';
import { serviceRowId } from '../../modules/expedition/bookRowShows.ts';
import { addCoin, type Coins } from '../../modules/inventory/purse.ts';
import { buyAtInn, leaveRoom, loadGmInn, loadOpenInn, shareRoom, takeRoom, type GmInn, type InnAsk, type InnPurchaseOutcome, type InnRow, type OpenInn, type RoomAsk, type RoomOutcome } from '../../modules/requests/townInn.ts';
import { CURRENCY } from '../townPriceCases.ts';
import { buyerOf, carrierOf, refusal, sentences, type Buying } from './buying.ts';
import { arrive, atTheHeron, everything, heron } from './heron.ts';
import { endTrip, everyTownRead, go } from './inTown.ts';
import type { CharacterHandle, PlaceHandle, Row } from './sceneBuilder.ts';
import { logRead, newestLine, readText, type ScenarioContext, type Who } from './scenario.ts';
import { eye, type Market, TOWN } from './stiltMarket.ts';

const inn = (id: string, name: string): TownPlaceRef => ({ key: `place:${id}`, name, group: 'other' });
export const REST = inn('heron-rest', 'The Heron Rest');
export const TAVERN = inn('mud-jug', 'The Mud Jug');
/** An inn whose eye stays shut. */
export const TOAD = inn('toad-house', 'The Toad House');
/** Words, ids and the price of the inn that nobody was told of. */
// The price is long, so no running number of a log line on a new database is the same.
export const TOAD_WORDS = ['Toad', 'toad-house', 'Croak', '7373737'];
/** The special lines of the Heron Rest. The last two name no item, so nobody opens them or pays for them (#2264). */
export const CELLAR_ROOM = serviceRowId('rest-host', 'eel-cellar');
export const NO_ITEM_ROOM = serviceRowId('rest-host', 'bat-loft');
export const NO_ITEM_DISH = serviceRowId('rest-host', 'grave-ale');
export const NO_ITEM_WORDS = ['Bat loft', 'bat-loft', 'Grave ale', 'grave-ale'];
export const SPECIAL_WORDS = ['Eel cellar', 'eel-cellar', 'Black pie', 'black-pie', ...NO_ITEM_WORDS];

const place = (id: string, name: string, extra: Row): Row => ({ id, name, type: 'location', parentId: 'market', ...extra });
const PLACES: Row[] = [
  { id: 'market', name: TOWN, type: 'location', settlement: { size: 'Village', prices: { text: 'Everything is dear.', factor: 300 } } },
  place('heron-rest', REST.name, { offers: ['lodging'], quality: 'common' }),
  place('mud-jug', TAVERN.name, { offers: ['lodging'], quality: { food: 'common' } }),
  place('toad-house', TOAD.name, { offers: ['lodging'] }),
];
const ITEMS: Row[] = [
  { id: 'reed-bed', name: 'Reed bed', category: 'lodging', value: { heron: 1 }, per: 'night', establishment: 'common', innList: 'lodging', sleeps: 1 },
  { id: 'silk-bed', name: 'Silk bed', category: 'lodging', value: { crown: 9 }, establishment: 'fancy', innList: 'lodging' },
  { id: 'dark-pie', name: 'Dark pie', category: 'food', value: { heron: 9 }, establishment: 'fancy', innList: 'food' },
  { id: 'soup', name: 'Barley soup', category: 'food', value: { bit: 4 }, establishment: 'common', innList: 'food' },
  { id: 'odd-broth', name: 'Broth of far fens', category: 'food', value: { heron: 7 }, establishment: 'common', innList: 'food', startsUnidentified: true, appearsAs: 'Grey broth' },
  { id: 'rope', name: 'Tarred rope', category: 'gear', value: { heron: 2 } },
];
const SHOPS: Row[] = [
  {
    id: 'rest-host',
    name: 'Fenna the host',
    locationId: 'heron-rest',
    services: [
      { id: 'attic', name: 'The attic', price: { heron: 3 }, per: 'night', innList: 'lodging', sleeps: 2, note: 'Under the thatch.' },
      { id: 'loft', name: 'The loft', price: 'Ask Fenna', innList: 'lodging' },
      { id: 'eel-cellar', name: 'Eel cellar', itemId: 'silk-bed', price: { heron: 1 }, innList: 'lodging', special: true },
      { id: 'bat-loft', name: 'Bat loft', price: { heron: 1 }, innList: 'lodging', special: true },
      { id: 'stew', name: 'Eel stew', price: { heron: 2 } },
      { id: 'bath', name: 'A hot bath', price: { bit: 5 } },
      { id: 'water', name: 'Well water', price: { heron: 0 } },
      { id: 'black-pie', name: 'Black pie', itemId: 'dark-pie', price: { heron: 1 }, special: true },
      { id: 'grave-ale', name: 'Grave ale', price: { heron: 1 }, special: true },
      { id: 'rope', name: 'A rope', itemId: 'rope' },
      { id: 'mend', name: 'Mend a net', price: { heron: 1 }, onItem: true },
    ],
  },
  { id: 'toad-host', name: 'Croak', locationId: 'toad-house', services: [{ id: 'toad-room', name: 'Toad room', price: { bit: 7373737 }, innList: 'lodging', sleeps: 2 }] },
];
export const ALL_WAYS = ['byDay', 'inAdvance', 'afterwards'];

export interface Inns extends Buying {
  tavern: TownPlaceRef;
}

/** Everyone in town, Wren in the Heron Rest with these coins. `pay`: the setting's ways to pay; null: it gives none. `time`: its parts of the day; `lifestyles`, `items` and `options`: more of the setting (living.ts); `rules` and `between`: more fields of its rules set and of `betweenAdventures` (rests.ts). */
export async function atTheInn(ctx: ScenarioContext, { coins = { crown: 2, heron: 5 } as Coins, pay = ALL_WAYS as unknown, rooms = [] as Row[], time = null as Row | null, lifestyles = [] as Row[], items = [] as Row[], options = [] as Row[], rules = {} as Row, between = {} as Row } = {}): Promise<Inns> {
  const h = await atTheHeron(ctx, [...heron(), ...PLACES], {
    items: [...ITEMS, ...items],
    // `rooms`: more lines of the Heron Rest's host.
    shops: SHOPS.map((shop) => (shop.id === 'rest-host' ? { ...shop, services: [...(shop.services as Row[]), ...rooms] } : shop)),
    rulesSets: [
      {
        id: 'fen-rules', name: 'Fen rules', currency: CURRENCY,
        ...(pay === null ? {} : { betweenAdventures: { lodging: { pay }, ...(time ? { time } : {}), ...between } }),
        ...rules,
        // A room of the rules set that names an inn, as old packs have it: players never read it there.
        downtime: { lodgings: [{ name: 'Old room', rate: { heron: 1 }, placeId: 'heron-rest' }], ...(lifestyles.length > 0 ? { lifestyles } : {}) },
      },
    ],
    ...(options.length > 0 ? { options } : {}),
  });
  const market: PlaceHandle = await h.place('market', { settlement: { size: 'Village' } });
  const hut = await h.place('hut');
  await arrive(ctx, market);
  const at = { campaignId: h.campaign.id, townId: market.id };
  const m: Inns = { h, market, hut, smith: { ...at, shop: 'shop:rest-host' }, stall: { ...at, shop: 'shop:rest-host' }, tavern: TAVERN };
  await endTrip(ctx, m);
  for (const open of [REST, TAVERN]) await eye(ctx, m, open, true);
  if (Object.keys(coins).length > 0) await ctx.as('gm', addCoin, { to: carrierOf(h.wren), coins });
  await go(ctx, 'playerA', m, [h.wren], REST);
  return m;
}

export const innFor = async (ctx: ScenarioContext, m: Market, { who = 'playerA' as Who, character = m.h.wren, at = REST, asPlayer = undefined as Who | undefined } = {}): Promise<OpenInn | null> =>
  ctx.read(who, async (db) => {
    const read = await loadOpenInn(db, { campaignId: m.h.campaign.id, who: character.id, key: at.key }, asPlayer ? ctx.who(asPlayer).userId : undefined);
    if (!read) throw new Error(`The inn could not be read (${ctx.side})`);
    return read.inn;
  });
export const gmInn = async (ctx: ScenarioContext, m: Market, at = REST, who: Who = 'gm'): Promise<GmInn | null> =>
  ctx.read(who, async (db) => {
    const read = await loadGmInn(db, { campaignId: m.h.campaign.id, townId: m.market.id, key: at.key });
    if (!read) throw new Error(`The GM's inn could not be read (${ctx.side})`);
    return read.inn;
  });

/** A row of the inn as Wren's player reads it now, as the ask that its button sends. */
export async function ask(ctx: ScenarioContext, m: Market, name: string, at = REST): Promise<InnAsk> {
  const read = await innFor(ctx, m, { at });
  const row: InnRow | undefined = [...(read?.rooms ?? []), ...(read?.food ?? [])].find((r) => r.name === name);
  if (!row) throw new Error(`${name} is not at the inn (${ctx.side})`);
  return { buyer: buyerOf(m.h.wren), key: at.key, ref: row.ref, price: row.price ?? {} };
}
export type Way = { pay: 'byDay' | 'afterwards' } | { pay: 'inAdvance'; nights: number };
export const take = (ctx: ScenarioContext, who: Who, asked: InnAsk, way: Way = { pay: 'byDay' }): Promise<RoomOutcome> => ctx.as(who, takeRoom, { ...asked, ...way } as RoomAsk);
/** A room that must be taken: its row's id. */
export async function taken(ctx: ScenarioContext, who: Who, asked: InnAsk, way?: Way): Promise<string> {
  const done = await take(ctx, who, asked, way);
  if (!done.bought) throw new Error(`Not taken (${ctx.side}): ${done.message}`);
  return done.roomId;
}
export const eat = (ctx: ScenarioContext, who: Who, asked: InnAsk, count = 1): Promise<InnPurchaseOutcome> => ctx.as(who, buyAtInn, { ...asked, count });
export const refused = refusal;

const withoutTick = (read: string): string => JSON.stringify(JSON.parse(read, (key, value: unknown) => (key === 'tick' ? undefined : value)));
/** Everything a person's device can ask for: the Scene, the town, the log, the tables, and each inn for each character. */
export const allOf = async (ctx: ScenarioContext, who: Who, m: Inns, more: readonly CharacterHandle[] = []): Promise<string[]> => [
  withoutTick((await everything(ctx, who, m.h)).all),
  withoutTick(`[${(await everyTownRead(ctx, who, m)).replace(/([}\]])(?=[[{])/, '$1,')}]`),
  (await logRead(ctx, who, m.h.campaign.id)).all,
  await ctx.read(who, async (db) => {
    const campaign = m.h.campaign.id;
    const tables = await Promise.all((['town_rooms', 'town_nights', 'lifestyle_picks', 'lifestyle_days', 'town_rests', 'town_rest_gains', 'town_room_shares', 'town_leavings', 'events', 'purses', 'messages', 'requests', 'place_row_shows', 'campaign_clocks'] as const).map(async (table) => (await db.from(table as 'events').select('*').eq('campaign_id', campaign)).data));
    const inns: unknown[] = [];
    for (const at of [REST, TAVERN, TOAD]) {
      for (const c of [m.h.wren, m.h.ash, ...more]) inns.push((await db.rpc('town_inn_for_players', { campaign, who: c.id, entry_key: at.key })).data);
      inns.push((await db.rpc('town_nights_due', { campaign })).data);
      inns.push((await db.rpc('town_inn_for_gm', { campaign, town: m.market.id, entry_key: at.key })).data);
    }
    for (const c of [m.h.wren, m.h.ash, ...more]) inns.push((await db.rpc('lifestyles_for_players', { campaign, who: c.id })).data);
    inns.push((await db.rpc('lifestyles_for_gm', { campaign })).data, (await db.rpc('lifestyle_days_due', { campaign })).data);
    for (const c of [m.h.wren, m.h.ash, ...more]) inns.push((await db.rpc('town_rest_for_players', { campaign, who: c.id })).data);
    for (const c of [m.h.wren, m.h.ash, ...more]) inns.push((await db.rpc('town_waking', { campaign, who: c.id })).data);
    inns.push((await db.rpc('town_rests_for_gm', { campaign })).data, (await db.rpc('town_rooms_left', { campaign })).data);
    return readText([tables, inns]);
  }),
];

/** The one who pays, or the GM, says who shares the room from now on: the id of a row that changed, null for none. */
export const shareWith = (ctx: ScenarioContext, who: Who, payer: CharacterHandle, roomId: string, sharers: readonly { id: string }[]): Promise<string | null> =>
  ctx.as(who, shareRoom, { payer: buyerOf(payer), roomId, sharerIds: sharers.map((c) => c.id) });
export const leaveIt = (ctx: ScenarioContext, who: Who, sharer: CharacterHandle, roomId: string): Promise<string> => ctx.as(who, leaveRoom, { sharer: buyerOf(sharer), roomId });
/** The newest line of sharing, or of leaving, on that row. */
export const shareLine = (ctx: ScenarioContext, m: Market, row: string | null, command: 'lodging.shareRoom' | 'lodging.leaveRoom' = 'lodging.shareRoom'): Promise<string> =>
  newestLine(ctx, { campaignId: m.h.campaign.id, table: 'town_room_shares', id: String(row) }, command);
/** Undo of who shares a room, or of leaving it, from the newest such line on that row, or from `line`: null, or why not. */
export const undoShare = async (ctx: ScenarioContext, who: Who, m: Market, row: string | null, command?: 'lodging.shareRoom' | 'lodging.leaveRoom', line?: string): Promise<string | null> =>
  refusal(ctx.undo(who, { campaignId: m.h.campaign.id, eventId: line ?? (await shareLine(ctx, m, row, command)) }));

/** Undo of a room, from the line that it was taken with, or of a payment, from the purse's newest: null, or why not. */
export const undoAt = async (ctx: ScenarioContext, who: Who, m: Market, command: 'lodging.takeRoom' | 'lodging.buy', id: string, table = command === 'lodging.buy' ? 'purses' : 'town_rooms'): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  // A room that another replaced has a second line, of the other's request.
  const made = table === 'town_rooms' ? (await ctx.stored('events', { campaign_id: campaignId, target_table: table, target_id: id, type: command })).find((e) => e.before === null) : undefined;
  return refusal(ctx.undo(who, { campaignId, eventId: made ? String(made.id) : await newestLine(ctx, { campaignId, table, id }, command) }));
};
/** The rooms of a character as they stand: name, how paid, nights ahead, how it ended; an undone one is left out. */
export const roomsOf = async (ctx: ScenarioContext, c: CharacterHandle): Promise<unknown[]> =>
  (await ctx.stored('town_rooms', { actor_id: c.id })).filter((r) => r.undone !== true).map((r) => [r.name, r.pay, r.nights_ahead, r.ended_by ?? null]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
/** The lines of the log at an inn that a person reads, the newest first. */
export const innLines = async (ctx: ScenarioContext, who: Who, m: Inns): Promise<string[]> => (await sentences(ctx, who, m)).filter((s) => / (took a room|bought|undid taking|undid buying) /.test(`${s} `));
