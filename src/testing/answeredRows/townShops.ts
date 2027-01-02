// What the GM sets in a town's shop, with the row each command answers (#2257; answeredRows.ts). Every name is invented
// (hard rule 2).
import { changeCoins, setChangeFee, type CoinsToChange } from '../../modules/requests/moneyChanger.ts';
import { askCoins, cancelCoins, giveCoins, storeCoins, takeCoins, type CoinsToAsk, type StoredRequestRef } from '../../modules/requests/storedCoins.ts';
import { buyAtInn, leaveRoom, shareRoom, takeRoom, type InnAsk } from '../../modules/requests/townInn.ts';
import { collectLeftItem, leaveItem, refuseLeftItem, type LeaveAsk, type LeftRef } from '../../modules/requests/townLeftItems.ts';
import { payDay, pickLifestyle } from '../../modules/requests/townLifestyle.ts';
import { answerLeaving } from '../../modules/requests/townLeaving.ts';
import { giveUpRoom, payNight } from '../../modules/requests/townNights.ts';
import { answerShopAsk, askInShop, dropShopAsk, orderShopAsk, type ShopAsking, type ShopAskRef } from '../../modules/requests/townOrders.ts';
import { healInTown, prepareInTown } from '../../modules/requests/townHeal.ts';
import { endRest, restHere, setRestEnd } from '../../modules/requests/townRest.ts';
import { payForService, type ServicePayment } from '../../modules/requests/townServices.ts';
import { answerSale, askSale, dropSale, sellInShop, type Sale } from '../../modules/requests/townSell.ts';
import { answerServiceAsk, askForService, dropServiceAsk, type ServiceAsking } from '../../modules/requests/townServiceAsks.ts';
import { buyInShop, type Purchase } from '../../modules/requests/townShopBuy.ts';
import { addShopItem, commonShop, setShopBuying, setShopPrice, setShopStock, showShopMake, merchantShop, type TownShopRef } from '../../modules/requests/townShops.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

/** A town with a general shop, and Marl's forge in it: a knife in a plain make. */
function town(w: RowWorld, shop = merchantShop('marl')): TownShopRef {
  const t = w.fake.tables;
  const entry = (kind: string, id: string, data: Record<string, unknown>) => t.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-forge', kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  t.packs.push({ id: 'pack-forge', owner_user_id: w.gm.id, campaign_id: null, name: 'The forge', version: '0.1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-12-28T12:00:00Z', extra_meta: {} });
  t.campaign_packs.push({ id: 'link-forge', campaign_id: w.campaignId, pack_id: 'pack-forge', pack_name: 'The forge', option_choices: {}, overrides: {}, priority: 1 });
  entry('rulesSet', 'rules', { currency: [{ key: 'heron', valueInBase: 1 }], settlement: { services: [{ id: 'general', name: 'General goods', kind: 'buy' }] } });
  for (const id of ['knife', 'rope']) entry('item', id, { category: 'gear', value: { heron: 5 } });
  entry('location', 'market', { type: 'settlement' });
  entry('shop', 'marl', { locationId: 'market', trades: [{ id: 'blades', name: 'Blades', goods: [{ itemId: 'knife' }], makes: [{ id: 'plain', name: 'Plain' }] }] });
  t.places.push({ id: 'place-market', campaign_id: w.campaignId, name: 'Moth Market', pack_id: 'pack-forge', pack_entry_id: 'market', safety: 'safe', settlement: null, town: {}, undone: false, version: 1 });
  return { campaignId: w.campaignId, townId: 'place-market', shop };
}
/** The party stands in that town, and its general shop sells a rope (#2259). */
function inTown(w: RowWorld): Purchase {
  const { campaignId, townId } = town(w);
  const t = w.fake.tables;
  t.expeditions.push({ id: 'trip-market', campaign_id: campaignId, mode: 'dungeon', started_at: 0, ended_at: null, undone: false, version: 1 });
  t.group_places.push({ id: 'visit-market', campaign_id: campaignId, expedition_id: 'trip-market', group_number: 1, place_id: townId, arrived_at: 0, undone: false, version: 1 });
  t.library_entries.find((e) => e.id === 'entry-rope')!.data = { id: 'rope', name: 'rope', category: 'gear', value: { heron: 0 }, availability: { chance: 'always' } };
  return { buyer: { id: w.wrenId, campaignId, ownerUserId: w.player.id }, key: commonShop('general'), trade: 'goods', make: '', ref: 'rope', count: 2, price: { heron: 0 } };
}
/** The setting has a money changer too (#2266). */
const changer = (w: RowWorld) =>
  Object.assign(w.fake.tables.library_entries.find((e) => e.id === 'entry-rules')!.data as object, {
    currency: [{ key: 'heron', valueInBase: 10 }, { key: 'bit', valueInBase: 1 }], betweenAdventures: { coinChanging: true }, settlement: { services: [{ id: 'scales', name: 'The scales', kind: 'change' }] },
  });
/** The party stands in that town, and Wren has ten bits. */
function coinsToChange(w: RowWorld): CoinsToChange {
  const { buyer } = inTown(w);
  changer(w);
  w.fake.tables.purses.push({ id: 'purse-wren', campaign_id: w.campaignId, actor_id: w.wrenId, location_id: null, coins: { bit: 10 }, version: 1 });
  return { who: buyer, key: commonShop('scales'), from: 'bit', count: 10, into: 'heron', seen: { fee: {}, get: { heron: 1 } } };
}
/** The party stands in that town, whose money changer stores coins; Wren has ten bits there, and ten in the purse (#2268). */
function atStore(w: RowWorld, fee: boolean): CoinsToAsk & { request: StoredRequestRef } {
  const { who, key } = coinsToChange(w);
  const t = w.fake.tables;
  Object.assign(t.library_entries.find((e) => e.id === 'entry-rules')!.data as object, { downtime: { storedPlaces: [{ name: 'The strongbox', kind: 'bank', ...(fee ? { fee: { share: 10, unit: 'percent' } } : {}) }] } });
  const place = { campaign_id: w.campaignId, actor_id: w.wrenId, town_id: 'place-market', coin: 'bit', count: 10 };
  t.town_deposits.push({ id: 'deposit-wren', ...place, count_left: 10, stored_seconds: 0, undone: false, created_at: '2026-12-29T12:00:00Z' });
  return { who, key, coin: 'bit', count: 10, seen: { bit: 1 }, request: { id: 'ask-wren', campaignId: w.campaignId, ownerUserId: w.player.id } };
}
/** And a request of Wren's for those ten waits for the GM. */
function asked(w: RowWorld): StoredRequestRef {
  const { request } = atStore(w, true);
  w.fake.tables.town_coin_asks.push({ id: request.id, campaign_id: w.campaignId, actor_id: w.wrenId, town_id: 'place-market', coin: 'bit', count: 10, asked_seconds: 0, ended_by: null, ended_seconds: null, fee: null });
  return request;
}
/** The expedition ended there, and Wren stands in an inn with coin (#2269). */
function atInn(w: RowWorld, row: 'bunk' | 'stew'): InnAsk {
  const { campaignId, townId } = town(w);
  const t = w.fake.tables;
  t.library_entries.push(
    { id: 'entry-rest', pack_id: 'pack-forge', kind: 'location', pack_entry_id: 'rest', name: 'rest', data: { id: 'rest', name: 'rest', parentId: 'market', offers: 'lodging' }, removed: false },
    { id: 'entry-host', pack_id: 'pack-forge', kind: 'shop', pack_entry_id: 'host', name: 'host', data: { id: 'host', name: 'host', locationId: 'rest', services: [{ id: 'bunk', name: 'A bunk', price: { heron: 1 }, innList: 'lodging', sleeps: 2 }, { id: 'stew', name: 'Eel stew', price: { heron: 1 } }] }, removed: false },
  );
  t.expeditions.push({ id: 'trip-market', campaign_id: campaignId, mode: 'dungeon', started_at: 0, ended_at: 0, undone: false, version: 1 });
  t.group_places.push({ id: 'visit-market', campaign_id: campaignId, expedition_id: 'trip-market', group_number: 1, place_id: townId, arrived_at: 0, undone: false, version: 1 });
  t.character_settlements.push({ id: 'settled-wren', campaign_id: campaignId, actor_id: w.wrenId, place_id: townId, expedition_id: 'trip-market', spot: 'place:rest', named_by_move: true, left_by: null, undone: false });
  t.purses.push({ id: 'purse-wren', campaign_id: campaignId, actor_id: w.wrenId, location_id: null, coins: { heron: 3 }, version: 1 });
  return { buyer: { id: w.wrenId, campaignId, ownerUserId: w.player.id }, key: 'place:rest', ref: `service:host:${row}`, price: { heron: 1 } };
}
/** Wren pays for a bunk there, and another character of that player is in the town: in the bunk's other bed, or not yet (#2270). */
function sharedBunk(w: RowWorld, shared: boolean) {
  const { buyer: payer, key: inn, ref: room } = atInn(w, 'bunk');
  const { campaignId } = payer;
  const t = w.fake.tables;
  const sharer = { id: w.fake.addCharacter(campaignId, 'Ash', { ownerId: w.player.id }), campaignId, ownerUserId: w.player.id };
  const open = { ended_seconds: null, ended_by: null, undone: false };
  t.town_rooms.push({ id: 'room-bunk', campaign_id: campaignId, actor_id: payer.id, town_id: 'place-market', inn, room, name: 'A bunk', price: { heron: 1 }, pay: 'byDay', nights_ahead: 0, nights_slept: 0, taken_seconds: 0, ...open });
  if (shared) t.town_room_shares.push({ id: 'share-bunk', campaign_id: campaignId, room_id: 'room-bunk', actor_id: sharer.id, began_seconds: 0, ...open });
  return { payer, sharer, roomId: 'room-bunk' };
}
/** The setting has a common service too, which Wren pays for from that inn (#2264). */
function atTeller(w: RowWorld): ServicePayment {
  const { buyer } = atInn(w, 'stew');
  Object.assign(w.fake.tables.library_entries.find((e) => e.id === 'entry-rules')!.data as object, { settlement: { services: [{ id: 'teller', name: 'Bone teller', kind: 'identify', price: { heron: 1 } }] } });
  return { buyer, key: 'service:teller', ref: 'service:teller', price: { heron: 1 }, count: 1 };
}
/** The setting has a way of living, and Wren, in that inn, owes a day of it (#2275). */
function owesDay(w: RowWorld) {
  const { buyer } = atInn(w, 'bunk');
  Object.assign(w.fake.tables.library_entries.find((e) => e.id === 'entry-rules')!.data as object, { downtime: { lifestyles: [{ name: 'Modest', rate: { heron: 1 } }] } });
  w.fake.tables.lifestyle_days.push({ id: 'day-modest', campaign_id: buyer.campaignId, actor_id: buyer.id, town_id: 'place-market', way: 'modest', name: 'Modest', at_seconds: 0, what: 'due', price: { heron: 1 }, room_id: null, undone: false });
  return { buyer, price: { heron: 1 } };
}
/** Wren, with a room in that inn, is in the middle of a full day of rest (#2273). */
function resting(w: RowWorld) {
  const { payer } = sharedBunk(w, false);
  w.fake.tables.town_rests.push({ id: 'rest-wren', campaign_id: payer.campaignId, actor_id: payer.id, town_id: 'place-market', kind: 'day', began_seconds: 0, ends_seconds: 5 * 86400, ended_by: null, ended_seconds: null, undone: false });
  return { campaignId: payer.campaignId, restId: 'rest-wren' };
}
/** Wren slept there, with a wound; the night heals 1 (#2274). */
function slept(w: RowWorld) {
  const { payer } = sharedBunk(w, false);
  Object.assign(w.fake.tables.actors.find((a) => a.id === payer.id)!, { hp_current: 1, hp_max: 6 });
  w.fake.tables.town_rest_gains.push({ id: 'gain-wren', campaign_id: payer.campaignId, rest_id: 'rest-wren', actor_id: payer.id, town_id: 'place-market', at_seconds: 0, what: 'night', heal: 1, used: false, prepared: false, undone: false });
  return payer;
}
/** Wren left that room with an expedition, and its question waits (#2272). */
function leftBunk(w: RowWorld) {
  const { payer, roomId } = sharedBunk(w, false);
  w.fake.tables.town_leavings.push({ id: 'left-bunk', campaign_id: payer.campaignId, expedition_id: 'trip-2', actor_id: payer.id, town_id: 'place-market', room_id: roomId, left_seconds: 0, answers: null, nights: null, until_seconds: null, paid: null, undone: false });
  return { guest: payer, questionId: 'left-bunk', nights: 2, price: { heron: 1 } };
}
/** At that inn a page is mended too, and Wren has a torn map (#2265); `left`: it is there already. */
function mapToLeave(w: RowWorld, left: string | null = null): LeaveAsk {
  const { buyer, key, price } = atInn(w, 'stew');
  const { fake: { tables: t }, campaignId } = w;
  (t.library_entries.find((e) => e.id === 'entry-host')!.data as { services: object[] }).services.push({ id: 'mend', name: 'A page mended', price: { heron: 1 }, onItem: true });
  t.inventory_lines.push({ id: 'line-map', campaign_id: campaignId, actor_id: left ? null : w.wrenId, location_id: null, container_line_id: null, left_item_id: left, name: 'Torn map', category: 'gear', stack: 1, qty: 1, equipped: false, approval: 'approved', how_got: 'found', version: 1 });
  return { buyer, key, ref: 'service:host:mend', price, line: { id: 'line-map' } };
}
/** That map, left there and ready. */
function leftMap(w: RowWorld): LeftRef {
  const { buyer: { campaignId, ownerUserId }, key, ref, price } = mapToLeave(w, 'left-map');
  w.fake.tables.town_left_items.push({ id: 'left-map', campaign_id: campaignId, actor_id: w.wrenId, town_id: 'place-market', place_key: key, service_ref: ref, service: 'A page mended', price, left_seconds: 0, ready_days: 0, ended_by: null, ended_seconds: null, line_id: null, undone: false });
  w.fake.tables.town_left_answers.push({ id: 'left-map', campaign_id: campaignId, answer: '' });
  return { id: 'left-map', campaignId, ownerUserId };
}
/** A rope that the general shop has not in stock (#2261), as Wren's player asks for it. */
function ropeToAsk(w: RowWorld): ShopAsking {
  const { buyer, key, trade, make, ref, count } = inTown(w);
  const mark = { id: 'mark-rope', campaign_id: w.campaignId, town_id: 'place-market', shop: commonShop('general'), trade, make, item: ref, what: 'stock', value: false, undone: false };
  w.fake.tables.town_shop_marks.push(mark);
  return { buyer, key, trade, make, ref, count };
}
/** That rope, asked for, and offered when it is `offered`. */
function askedRope(w: RowWorld, offered: boolean): ShopAskRef {
  const { key, trade, make, ref, count } = ropeToAsk(w);
  w.fake.tables.requests.push({
    id: 'ask-rope', campaign_id: w.campaignId, group_number: 1, requester_id: w.player.id, actor_id: w.wrenId, kind: 'shopAsk', direction: 'playerAsks', prompt: { name: 'rope', count }, status: offered ? 'answered' : 'waiting',
    answer: offered ? { kind: 'shopAsk', price: { heron: 1 }, days: 0 } : null, reply: null, ready_seconds: null, closed: null, undone: false, version: 1, created_at: '2026-12-30T12:00:00Z',
    shop_ask: { town_id: 'place-market', entry_key: key, shop_name: 'General goods', trade, make, make_name: '', ref, item: ref, written: null, condition_id: null, true_name: null },
  });
  return { id: 'ask-rope', campaignId: w.campaignId, ownerUserId: w.player.id, version: 1 };
}
/** A cup of Wren's in that town (#2263): worth 4 herons, which the general shop takes at half, or of no price. */
function cupToSell(w: RowWorld, priced: boolean): Sale {
  const { buyer, key } = inTown(w);
  w.fake.tables.town_shop_marks.push({ id: 'mark-share', campaign_id: w.campaignId, town_id: 'place-market', shop: commonShop('general'), trade: '', make: '', item: '', what: 'share', value: 50, undone: false });
  w.fake.tables.inventory_lines.push({ id: 'line-cup', campaign_id: w.campaignId, actor_id: w.wrenId, name: 'Tin cup', category: 'gear', qty: 1, per_units: 1, item_data: priced ? { madeValue: { heron: 4 } } : {}, conditions: [], identified: true, approval: 'approved', version: 1 });
  return { seller: buyer, key, lineId: 'line-cup', count: 1, price: { heron: 2 } };
}
/** That cup with no price, offered to the shop, and the GM named a price when it is `answered`. */
function askedCup(w: RowWorld, answered: boolean): ShopAskRef {
  const { key } = cupToSell(w, false);
  w.fake.tables.requests.push({
    id: 'ask-cup', campaign_id: w.campaignId, group_number: 1, requester_id: w.player.id, actor_id: w.wrenId, kind: 'shopSell', direction: 'playerAsks', prompt: { name: 'Tin cup', count: 1, line: 'line-cup' }, status: answered ? 'answered' : 'waiting',
    answer: answered ? { kind: 'shopSell', price: { heron: 5 }, look: '' } : null, reply: null, ready_seconds: null, closed: null, undone: false, version: 1, created_at: '2026-12-30T12:00:00Z',
    shop_sale: { town_id: 'place-market', entry_key: key, shop_name: 'General goods' },
  });
  return { id: 'ask-cup', campaignId: w.campaignId, ownerUserId: w.player.id, version: 1 };
}
/** The party stands in that town, whose setting has a common service of no one price (#2680). */
function tellerToAsk(w: RowWorld): ServiceAsking {
  const { buyer } = inTown(w);
  Object.assign(w.fake.tables.library_entries.find((e) => e.id === 'entry-rules')!.data as object, { settlement: { services: [{ id: 'teller', name: 'Bone teller', kind: 'identify' }] } });
  return { buyer, key: 'service:teller', ref: 'service:teller' };
}
/** That service, asked for by Wren's player, and the GM named a price when it is `answered`. */
function askedTeller(w: RowWorld, answered: boolean): ShopAskRef {
  const { key } = tellerToAsk(w);
  w.fake.tables.requests.push({
    id: 'ask-teller', campaign_id: w.campaignId, group_number: 1, requester_id: w.player.id, actor_id: w.wrenId, kind: 'serviceAsk', direction: 'playerAsks', text: '', prompt: { name: 'Bone teller', count: 1 }, status: answered ? 'answered' : 'waiting',
    answer: answered ? { kind: 'serviceAsk', price: { heron: 0 } } : null, reply: null, ready_seconds: null, closed: null, undone: false, version: 1, created_at: '2026-12-30T12:00:00Z',
    service_ask: { town_id: 'place-market', entry_key: key, place_name: 'Bone teller', ref: key, item: null, on_item: false },
  });
  return { id: 'ask-teller', campaignId: w.campaignId, ownerUserId: w.player.id, version: 1 };
}
const knife = { trade: 'blades', make: 'plain', itemId: 'knife' };

export const TOWN_SHOP_ROW_CASES: RowCase[] = [
  rowCase("the GM puts an item out of stock at a merchant's", setShopStock, 'gm', (w) => ({ ...town(w), ...knife, inStock: false }), { table: 'town_shop_marks' }),
  rowCase('the GM sets a price at the general shop', setShopPrice, 'gm', (w) => ({ ...town(w, commonShop('general')), trade: 'goods', make: '', itemId: 'rope', price: { heron: 2 } }), { table: 'town_shop_marks' }),
  rowCase('the GM opens the eye of a make', showShopMake, 'gm', (w) => ({ ...town(w), trade: 'blades', make: 'plain', shown: true }), { table: 'town_shop_marks' }),
  rowCase('the GM sets the share a shop pays', setShopBuying, 'gm', (w) => ({ ...town(w), set: { share: 40 } }), { table: 'town_shop_marks' }),
  rowCase('the GM adds an item to a shop', addShopItem, 'gm', (w) => ({ ...town(w), trade: 'blades', make: 'plain', add: { itemId: 'rope' } }), { table: 'town_shop_marks' }),
  rowCase('a player buys a thing in the general shop', buyInShop, 'player', inTown, { table: 'inventory_lines' }),
  rowCase('the GM sets the fee of the money changer', setChangeFee, 'gm', (w) => {
    const at = town(w, commonShop('scales'));
    changer(w);
    return { ...at, fee: 3 };
  }, { table: 'town_shop_marks' }),
  rowCase('a player changes coins', changeCoins, 'player', coinsToChange, { table: 'purses' }),
  rowCase('a player stores coins', storeCoins, 'player', (w) => atStore(w, true), { table: 'town_deposits' }),
  rowCase('a player takes stored coins out', takeCoins, 'player', (w) => atStore(w, false), { table: 'purses' }),
  // Cancel takes a request back, not Undo.
  rowCase('a player asks for stored coins', askCoins, 'player', (w) => atStore(w, true), { table: 'town_coin_asks', noUndo: true }),
  rowCase('a player cancels a request for stored coins', cancelCoins, 'player', (w) => ({ request: asked(w) }), { table: 'town_coin_asks' }),
  rowCase('the GM confirms a request for stored coins', giveCoins, 'gm', (w) => ({ request: asked(w), seen: { bit: 1 }, fee: {} }), { table: 'town_coin_asks' }),
  rowCase('a player takes a room at an inn', takeRoom, 'player', (w) => ({ ...atInn(w, 'bunk'), pay: 'byDay' as const }), { table: 'town_rooms' }),
  rowCase('a player buys a meal at an inn', buyAtInn, 'player', (w) => ({ ...atInn(w, 'stew'), count: 1 }), { table: 'purses' }),
  rowCase('a player shares a room', shareRoom, 'player', (w) => {
    const { payer, sharer, roomId } = sharedBunk(w, false);
    return { payer, roomId, sharerIds: [sharer.id] };
  }, { table: 'town_room_shares' }),
  rowCase('a player leaves a shared room', leaveRoom, 'player', (w) => {
    const { sharer, roomId } = sharedBunk(w, true);
    return { sharer, roomId };
  }, { table: 'town_room_shares' }),
  rowCase('a player pays the night due', payNight, 'player', (w) => {
    const { payer } = sharedBunk(w, false);
    w.fake.tables.town_nights.push({ id: 'night-bunk', campaign_id: payer.campaignId, room_id: 'room-bunk', actor_id: payer.id, at_seconds: 0, what: 'due', price: { heron: 1 }, undone: false });
    return { buyer: payer, price: { heron: 1 } };
  }, { table: 'town_nights' }),
  rowCase('a player gives up a room with a night due', giveUpRoom, 'player', (w) => {
    const { payer, roomId } = sharedBunk(w, false);
    w.fake.tables.town_nights.push({ id: 'night-bunk', campaign_id: payer.campaignId, room_id: 'room-bunk', actor_id: payer.id, at_seconds: 0, what: 'due', price: { heron: 1 }, undone: false });
    return { guest: payer, roomId };
  }, { table: 'town_rooms' }),
  rowCase('a player picks a way of living', pickLifestyle, 'player', (w) => ({ buyer: owesDay(w).buyer, ref: 'modest' }), { table: 'lifestyle_picks' }),
  rowCase('a player pays the day of living due', payDay, 'player', owesDay, { table: 'lifestyle_days' }),
  rowCase('a player puts a character to rest', restHere, 'player', (w) => ({ guest: sharedBunk(w, false).payer, kind: 'sleep' as const }), { table: 'town_rests' }),
  rowCase('the GM changes when a full day of rest ends', setRestEnd, 'gm', (w) => ({ ...resting(w), ends: 9 * 86400 }), { table: 'town_rests' }),
  rowCase('the GM ends a rest early', endRest, 'gm', resting, { table: 'town_rests' }),
  rowCase('a player heals after a night', healInTown, 'player', (w) => ({ guest: slept(w), rolls: { 'gain-wren': null } }), { table: 'town_rest_gains' }),
  rowCase('a player prepares spells after a night in a town', prepareInTown, 'player', (w) => ({ guest: slept(w), chosen: [{ spell: 'mire-lamp', level: 1 }], slots: [1] }), { table: 'town_rest_gains' }),
  rowCase('a player answers about a room that was left', answerLeaving, 'player', leftBunk, { table: 'town_leavings' }),
  rowCase('a player pays for a service in a town', payForService, 'player', atTeller, { table: 'purses' }),
  rowCase('a player leaves an item at a service', leaveItem, 'player', (w) => mapToLeave(w), { table: 'town_left_items' }),
  rowCase('the GM gives an item back from a service', refuseLeftItem, 'gm', (w) => ({ item: leftMap(w) }), { table: 'town_left_items' }),
  rowCase('a player collects an item from a service', collectLeftItem, 'player', (w) => ({ item: leftMap(w) }), { table: 'town_left_items' }),
  rowCase('a player asks for a thing that a shop has not in stock', askInShop, 'player', ropeToAsk, { table: 'requests' }),
  rowCase('a player asks a shop in their own words', askInShop, 'player', (w) => {
    const { buyer, key } = ropeToAsk(w);
    return { buyer, key, words: 'A key for an old lock' };
  }, { table: 'requests' }),
  rowCase('the GM answers what is asked at a shop', answerShopAsk, 'gm', (w) => ({ ask: askedRope(w, false), answer: { price: { heron: 1 }, days: 3 } }), { table: 'requests' }),
  rowCase('a player orders what a shop offered', orderShopAsk, 'player', (w) => ({ ask: askedRope(w, true) }), { table: 'requests' }),
  rowCase('a player leaves what a shop offered', dropShopAsk, 'player', (w) => ({ ask: askedRope(w, true) }), { table: 'requests' }),
  rowCase('a player sells a thing at a shop', sellInShop, 'player', (w) => cupToSell(w, true), { table: 'purses' }),
  rowCase('a player asks a shop to buy a thing', askSale, 'player', (w) => cupToSell(w, false), { table: 'requests' }),
  rowCase('the GM names a price for a thing', answerSale, 'gm', (w) => ({ ask: askedCup(w, false), price: { heron: 5 } }), { table: 'requests' }),
  rowCase('a player keeps a thing that a shop would buy', dropSale, 'player', (w) => ({ ask: askedCup(w, true) }), { table: 'requests' }),
  rowCase('a player asks for a service', askForService, 'player', tellerToAsk, { table: 'requests' }),
  rowCase('the GM names a price for a service', answerServiceAsk, 'gm', (w) => ({ ask: askedTeller(w, false), price: { heron: 5 } }), { table: 'requests' }),
  rowCase('a player leaves the answer for a service', dropServiceAsk, 'player', (w) => ({ ask: askedTeller(w, true) }), { table: 'requests' }),
  rowCase('a player pays for a service that they asked for, which is free', payForService, 'player', (w) => ({ ask: askedTeller(w, true).id, buyer: { id: w.wrenId, campaignId: w.campaignId, ownerUserId: w.player.id }, price: { heron: 0 } }), { table: 'requests' }),
];
