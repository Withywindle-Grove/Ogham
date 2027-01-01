// The log's record, the rows of a town's shop (#2257; src/modules/requests/townShops.ts), added after the record's base.
// Never edited to pass. The other values each command can leave are townShops.test.ts's. Invented names (hard rule 2).
import { event, gmReads, type LogRecordRow } from './logRecordParts.ts';

const row = (label: string, sentence: string, value: unknown): LogRecordRow => ({
  label, names: gmReads, sentence, events: [event(label, 'town_shop_marks', 'mark-1', null, { value })],
});

/** Forty of Wren's herons, stored or taken out (#2268). */
const stored = (label: string, sentence: string, table: string, before: Record<string, unknown> | null, after: Record<string, unknown>, fee?: Record<string, number>): LogRecordRow => ({
  label, names: gmReads, sentence,
  events: [event(label, table, 'stored-1', before, after, { reason: JSON.stringify({ stored: { who: 'actor-wren', coin: 'heron', count: 40, ...(fee ? { fee } : {}) } }) })],
});

export const LOG_RECORD: LogRecordRow[] = [
  row('shop.setStock', 'You took an item out of stock at a shop.', false),
  row('shop.setPrice', 'You set a price at a shop.', { heron: 2 }),
  row('shop.showMake', 'You showed players a make at a shop.', true),
  row('shop.setBuying', 'You stopped a shop buying used items.', false),
  row('shop.addItem', 'You added Bent hook to a shop.', { name: 'Bent hook' }),
  // #2259: a purchase, its sum and its count from the line's own record.
  {
    label: 'shop.buy', names: gmReads, sentence: 'You bought Tarred twine ×2 for Wren (4 heron).',
    events: [
      event('shop.buy', 'inventory_lines', 'line-twine', null, { name: 'Tarred twine', qty: 2, actor_id: 'actor-wren' }, { reason: JSON.stringify({ bought: { who: 'actor-wren', count: 2, name: 'Tarred twine', sum: { heron: 4 } } }) }),
    ],
  },
  // #2266: a change of coins, from the purse's line, and the GM's fee for it.
  row('shop.setChangeFee', 'You set the fee to change coins to 3%.', 3),
  {
    label: 'shop.changeCoins', names: gmReads, sentence: 'You changed 1000 bit into 9 crown, 7 heron for Wren (fee 3 heron).',
    events: [
      event('shop.changeCoins', 'purses', 'purse-wren', { coins: { bit: 1000 } }, { coins: { crown: 9, heron: 7 } }, { reason: JSON.stringify({ changed: { give: { bit: 1000 }, fee: { heron: 3 }, get: { crown: 9, heron: 7 }, who: 'actor-wren' } }) }),
    ],
  },
  // #2268: coins stored in a town and taken out, from what the database wrote on each line.
  stored('shop.storeCoins', 'You stored 40 heron for Wren.', 'town_deposits', null, { count: 40, count_left: 40 }),
  stored('shop.takeCoins', 'You took 40 heron out of the store for Wren.', 'purses', { coins: {} }, { coins: { heron: 40 } }),
  stored('shop.askCoins', 'You asked to take 40 heron out of the store for Wren (fee 4 heron).', 'town_coin_asks', null, { count: 40, ended_by: null }, { heron: 4 }),
  stored('shop.cancelCoins', 'You cancelled taking 40 heron out of the store for Wren.', 'town_coin_asks', { ended_by: null }, { ended_by: 'cancelled' }),
  stored('shop.giveCoins', 'You confirmed 40 heron out of the store for Wren (fee 4 heron).', 'town_coin_asks', { ended_by: null }, { ended_by: 'given' }, { heron: 4 }),
  // #2269: a room and a meal at an inn, their sums and counts from the payment's own record.
  {
    label: 'lodging.takeRoom', names: gmReads, sentence: 'You took a room for Wren: Reed bed, 3 nights in advance (3 heron).',
    events: [
      event('lodging.takeRoom', 'town_rooms', 'room-1', null, { actor_id: 'actor-wren', name: 'Reed bed', pay: 'inAdvance', nights_ahead: 3 }, { reason: JSON.stringify({ paid: { who: 'actor-wren', name: 'Reed bed', count: 3, sum: { heron: 3 } } }) }),
    ],
  },
  {
    label: 'lodging.buy', names: gmReads, sentence: 'You bought Eel stew ×2 for Wren (4 heron).',
    events: [event('lodging.buy', 'purses', 'purse-1', { coins: { heron: 4 } }, { coins: {} }, { reason: JSON.stringify({ paid: { who: 'actor-wren', name: 'Eel stew', count: 2, sum: { heron: 4 } } }) })],
  },
  // #2270: who shares a room, and one whose stay in it is over.
  {
    label: 'lodging.shareRoom', names: gmReads, sentence: "You shared Wren's room with Moss.",
    events: [event('lodging.shareRoom', 'town_room_shares', 'share-1', null, { room_id: 'room-1', actor_id: 'actor-moss' }, { reason: JSON.stringify({ shared: { payer: 'actor-wren', who: 'actor-moss' } }) })],
  },
  {
    label: 'lodging.leaveRoom', names: gmReads, sentence: "You ended Moss's stay in Wren's room.",
    events: [event('lodging.leaveRoom', 'town_room_shares', 'share-1', { ended_by: null }, { ended_by: 'left' }, { reason: JSON.stringify({ shared: { payer: 'actor-wren', who: 'actor-moss' } }) })],
  },
  // #2271: a night of a room, from the line's own record (its other values are townNights.test.ts's); the night due, paid;
  // and the GM's hours of dawn and dusk.
  {
    label: 'lodging.night', names: gmReads, sentence: 'Wren paid a night: Reed bed (3 heron).',
    events: [event('lodging.night', 'town_nights', 'night-1', null, { what: 'paid' }, { reason: JSON.stringify({ night: { who: 'actor-wren', name: 'Reed bed', what: 'paid', sum: { heron: 3 } } }) })],
  },
  {
    label: 'lodging.payNight', names: gmReads, sentence: 'You paid the night due for Wren: Reed bed (3 heron).',
    events: [event('lodging.payNight', 'town_nights', 'night-1', { what: 'due' }, { what: 'paidLate' }, { reason: JSON.stringify({ paid: { who: 'actor-wren', name: 'Reed bed', count: 1, sum: { heron: 3 } } }) })],
  },
  {
    label: 'lodging.giveUpRoom', names: gmReads, sentence: 'You gave up a room for Wren, with a night not paid: Reed bed.',
    events: [event('lodging.giveUpRoom', 'town_rooms', 'room-1', { ended_by: null }, { ended_by: 'left' }, { reason: JSON.stringify({ gaveUp: { who: 'actor-wren', name: 'Reed bed' } }) })],
  },
  {
    label: 'time.setDawnAndDusk', names: gmReads, sentence: 'You set the hours of dawn and dusk.',
    events: [event('time.setDawnAndDusk', 'campaigns', 'campaign-1', { settings: {} }, { settings: { dawnAndDusk: { dawn: 18000, dusk: 72000 } } })],
  },
  // #2275: a way of living picked; a day of it, from the line's own record; and the day due, paid.
  {
    label: 'lifestyle.pick', names: gmReads, sentence: 'You chose a way of living for Wren: Modest.',
    events: [event('lifestyle.pick', 'lifestyle_picks', 'pick-1', null, { actor_id: 'actor-wren', name: 'Modest' }, { reason: JSON.stringify({ lifestyle: { who: 'actor-wren', name: 'Modest' } }) })],
  },
  {
    label: 'lifestyle.day', names: gmReads, sentence: 'Wren paid a day of living: Modest (2 heron).',
    events: [event('lifestyle.day', 'lifestyle_days', 'day-1', null, { what: 'paid' }, { reason: JSON.stringify({ day: { who: 'actor-wren', name: 'Modest', what: 'paid', sum: { heron: 2 } } }) })],
  },
  {
    label: 'lifestyle.payDay', names: gmReads, sentence: 'You paid the day of living due for Wren: Modest (2 heron).',
    events: [event('lifestyle.payDay', 'lifestyle_days', 'day-1', { what: 'due' }, { what: 'paidLate' }, { reason: JSON.stringify({ paid: { who: 'actor-wren', name: 'Modest', count: 1, sum: { heron: 2 } } }) })],
  },
  // #2273: a rest in a town, from its lines' own record (the other values are the scenarios').
  {
    label: 'town.restHere', names: gmReads, sentence: 'You put Wren to rest for a full day.',
    events: [event('town.restHere', 'town_rests', 'rest-1', null, { actor_id: 'actor-wren', kind: 'day' }, { reason: JSON.stringify({ rest: { who: 'actor-wren', kind: 'day' } }) })],
  },
  {
    label: 'town.restUntil', names: gmReads, sentence: 'You changed when the full day of rest of Wren ends.',
    events: [event('town.restUntil', 'town_rests', 'rest-1', { ends_seconds: 100 }, { ends_seconds: 200 }, { reason: JSON.stringify({ rest: { who: 'actor-wren' } }) })],
  },
  {
    label: 'town.endRest', names: gmReads, sentence: 'You ended the rest of Wren.',
    events: [event('town.endRest', 'town_rests', 'rest-1', { ended_by: null }, { ended_by: 'gm' }, { reason: JSON.stringify({ rest: { who: 'actor-wren' } }) })],
  },
  {
    label: 'town.restNight', names: gmReads, sentence: 'Wren slept a night in the town.',
    events: [event('town.restNight', 'town_rest_gains', 'gain-1', null, { what: 'night', heal: 1 }, { reason: JSON.stringify({ rest: { who: 'actor-wren', what: 'night' } }) })],
  },
  // #2274: a healing at dawn and spells prepared there, from the record on their lines.
  {
    label: 'town.heal', names: gmReads, sentence: 'You healed Wren by 5 hit points after a rest in the town.',
    events: [
      event('town.heal', 'actors', 'actor-wren', { hp_current: 1 }, { hp_current: 6 }, { reason: JSON.stringify({ rest: { who: 'actor-wren', healed: 5 } }) }),
      event('town.heal', 'town_rest_gains', 'gain-1', { used: false }, { used: true }, { reason: JSON.stringify({ rest: { who: 'actor-wren', healed: 5 } }) }),
    ],
  },
  {
    label: 'town.prepareSpells', names: gmReads, sentence: 'You prepared the spells of Wren after a night in the town.',
    events: [event('town.prepareSpells', 'character_play', 'actor-wren', { spells_cast: { '1:mire-lamp': 1 } }, { spells_cast: {} }, { reason: JSON.stringify({ rest: { who: 'actor-wren' } }) })],
  },
  // #2272: one who leaves a town with a room, and the answer about it, from their lines' own record.
  {
    label: 'town.leave', names: gmReads, sentence: 'Wren left the town. A room waits for an answer: Reed bed.',
    events: [event('town.leave', 'town_leavings', 'leaving-1', null, { actor_id: 'actor-wren', room_id: 'room-1' }, { reason: JSON.stringify({ left: { who: 'actor-wren', room: 'Reed bed', rests: false } }) })],
  },
  {
    label: 'lodging.answerLeaving', names: gmReads, sentence: 'You kept a room of Wren for 2 nights: Reed bed (6 heron).',
    events: [event('lodging.answerLeaving', 'town_leavings', 'leaving-2', null, { answers: 'leaving-1', nights: 2 }, { reason: JSON.stringify({ paid: { who: 'actor-wren', name: 'Reed bed', pay: 'byDay', nights: 2, count: 2, sum: { heron: 6 } } }) })],
  },
  // #2264: a service in a town, from the payment's own record.
  {
    label: 'service.pay', names: gmReads, sentence: 'You paid for A letter written ×2 for Wren (4 heron).',
    events: [event('service.pay', 'purses', 'purse-1', { coins: { heron: 4 } }, { coins: {} }, { reason: JSON.stringify({ paid: { who: 'actor-wren', name: 'A letter written', count: 2, sum: { heron: 4 } } }) })],
  },
  // #2265: an item left at a service, from the record on its lines.
  {
    label: 'service.leaveItem', names: gmReads, sentence: 'You left Torn map at a service for Wren: A page mended (3 heron).',
    events: [event('service.leaveItem', 'town_left_items', 'left-1', null, { ready_days: null }, { reason: JSON.stringify({ paid: { who: 'actor-wren', sum: { heron: 3 }, left: { who: 'actor-wren', item: 'Torn map', service: 'A page mended' } } }) })],
  },
  {
    label: 'service.setReady', names: gmReads, sentence: 'You set 3 days for Torn map at a service, and wrote the answer.',
    events: [
      event('service.setReady', 'town_left_items', 'left-1', { ready_days: null }, { ready_days: 3 }, { reason: JSON.stringify({ left: { who: 'actor-wren', item: 'Torn map', service: 'A page mended' } }) }),
      event('service.setReady', 'town_left_answers', 'left-1', { answer: '' }, { answer: 'It shows the drowned road.' }, { reason: JSON.stringify({ left: { who: 'actor-wren', item: 'Torn map', service: 'A page mended' } }) }),
    ],
  },
  {
    label: 'service.notAvailable', names: gmReads, sentence: 'You gave Torn map back to Wren: A page mended is not available (3 heron).',
    events: [event('service.notAvailable', 'town_left_items', 'left-1', { ended_by: null }, { ended_by: 'notAvailable' }, { reason: JSON.stringify({ paid: { who: 'actor-wren', sum: { heron: 3 }, left: { who: 'actor-wren', item: 'Torn map', service: 'A page mended' } } }) })],
  },
  {
    label: 'service.collect', names: gmReads, sentence: 'You collected Torn map for Wren: A page mended.',
    events: [event('service.collect', 'town_left_items', 'left-1', { ended_by: null }, { ended_by: 'collected' }, { reason: JSON.stringify({ left: { who: 'actor-wren', item: 'Torn map', service: 'A page mended' } }) })],
  },
  // #2261: a thing asked for at a shop, from the record on its lines.
  {
    label: 'shop.ask', names: gmReads, sentence: 'You asked a shop for Gutting knife ×2 for Wren.',
    events: [event('shop.ask', 'requests', 'ask-1', null, { status: 'waiting' }, { reason: JSON.stringify({ asked: { who: 'actor-wren', name: 'Gutting knife', count: 2, sum: null, days: null, step: 'ask' } }) })],
  },
  {
    label: 'shop.answer', names: gmReads, sentence: 'You offered Gutting knife ×2 to Wren, ready in 3 days (9 heron).',
    events: [event('shop.answer', 'requests', 'ask-1', { status: 'waiting' }, { status: 'answered' }, { reason: JSON.stringify({ asked: { who: 'actor-wren', name: 'Gutting knife', count: 2, sum: { heron: 9 }, days: 3, step: 'answer' } }) })],
  },
  {
    label: 'shop.order', names: gmReads, sentence: 'You ordered Gutting knife ×2 for Wren, ready in 3 days (9 heron).',
    events: [event('shop.order', 'requests', 'ask-1', { reply: null }, { reply: 'accept' }, { reason: JSON.stringify({ asked: { who: 'actor-wren', name: 'Gutting knife', count: 2, sum: { heron: 9 }, days: 3, step: 'order' } }) })],
  },
  {
    label: 'shop.drop', names: gmReads, sentence: 'You cancelled the order for Gutting knife ×2 for Wren.',
    events: [event('shop.drop', 'requests', 'ask-1', { closed: null }, { closed: 'cancelled' }, { reason: JSON.stringify({ asked: { who: 'actor-wren', name: 'Gutting knife', count: 2, sum: { heron: 9 }, days: 3, step: 'cancel' } }) })],
  },
  // #2263: a thing sold at a shop, and one offered to it, from the record on their lines.
  {
    label: 'shop.sell', names: gmReads, sentence: 'You sold Gutting knife ×2 for Wren (9 heron).',
    events: [event('shop.sell', 'inventory_lines', 'line-1', { name: 'Gutting knife', qty: 2 }, null, { reason: JSON.stringify({ sold: { who: 'actor-wren', name: 'Gutting knife', count: 2, sum: { heron: 9 } } }) })],
  },
  {
    label: 'shop.askSale', names: gmReads, sentence: 'You asked a shop to buy Gutting knife ×2 from Wren.',
    events: [event('shop.askSale', 'requests', 'ask-1', null, { status: 'waiting' }, { reason: JSON.stringify({ asked: { who: 'actor-wren', name: 'Gutting knife', count: 2, sum: null, days: null, step: 'ask' } }) })],
  },
  {
    label: 'shop.answerSale', names: gmReads, sentence: 'You offered to buy Gutting knife ×2 from Wren (9 heron).',
    events: [event('shop.answerSale', 'requests', 'ask-1', { status: 'waiting' }, { status: 'answered' }, { reason: JSON.stringify({ asked: { who: 'actor-wren', name: 'Gutting knife', count: 2, sum: { heron: 9 }, days: null, step: 'answer' } }) })],
  },
  {
    label: 'shop.dropSale', names: gmReads, sentence: "You left a shop's answer for Gutting knife ×2 for Wren.",
    events: [event('shop.dropSale', 'requests', 'ask-1', { reply: null }, { reply: 'decline' }, { reason: JSON.stringify({ asked: { who: 'actor-wren', name: 'Gutting knife', count: 2, sum: { heron: 9 }, days: null, step: 'leave' } }) })],
  },
  // #2680: a service that a player asks for, from the record on its lines; one in their own words has no name.
  {
    label: 'service.ask', names: gmReads, sentence: 'You asked for a service for Wren.',
    events: [event('service.ask', 'requests', 'ask-1', null, { status: 'waiting' }, { reason: JSON.stringify({ asked: { who: 'actor-wren', name: null, count: 1, sum: null, days: null, step: 'ask' } }) })],
  },
  {
    label: 'service.answer', names: gmReads, sentence: 'You offered A map copied to Wren (9 heron).',
    events: [event('service.answer', 'requests', 'ask-1', { status: 'waiting' }, { status: 'answered' }, { reason: JSON.stringify({ asked: { who: 'actor-wren', name: 'A map copied', count: 1, sum: { heron: 9 }, days: null, step: 'answer' } }) })],
  },
  {
    label: 'service.drop', names: gmReads, sentence: 'You left the answer for A map copied for Wren.',
    events: [event('service.drop', 'requests', 'ask-1', { reply: null }, { reply: 'decline' }, { reason: JSON.stringify({ asked: { who: 'actor-wren', name: 'A map copied', count: 1, sum: { heron: 9 }, days: null, step: 'leave' } }) })],
  },
];
