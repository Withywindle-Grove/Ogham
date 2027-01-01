// The world of an item left at a service of a town (#2265; townLeft.scenario.ts, townLeftHidden.scenario.ts,
// townLeftUndo.scenario.ts): the town of services.ts at noon of the third day, Wren (Player A's) in the Quill House, where
// one service works on an item. Every name is invented.
import type { LineRef } from '../../modules/inventory/inventory.ts';
import type { Coins } from '../../modules/inventory/purse.ts';
import {
  collectLeftItem, leaveItem, loadGmLeftItems, loadLeftAnswers, loadLeftItems, refuseLeftItem, setReady, type GmLeftItem, type LeaveOutcome, type LeftAnswer, type LeftItem, type LeftRef,
} from '../../modules/requests/townLeftItems.ts';
import { buyerOf, carrierOf, coinsOf, refusal, type Buying } from './buying.ts';
import { clockTo, DAY, NOON } from './dawns.ts';
import { everything } from './heron.ts';
import { everyTownRead } from './inTown.ts';
import { logRead, newestLine, readText, type ScenarioContext, type Who } from './scenario.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { atTheScribe, INN, QUILL, servicesFor, TELLER } from './services.ts';

export const MEND = 'service:scribe:mend';
export const MEND_NAME = 'A page mended';
export const WREN = 'Wren of the Lantern Wardens';
/** The start of a day, `n` days after the third. */
export const morning = (n: number) => (2 + n) * DAY;

export async function atTheMender(ctx: ScenarioContext, coins: Coins = { crown: 2, heron: 5 }): Promise<Buying> {
  const m = await atTheScribe(ctx, coins);
  await time(ctx, m, NOON);
  return m;
}
export const time = (ctx: ScenarioContext, m: Buying, to: number): Promise<void> => clockTo(ctx, { ...m, tavern: INN }, to);

/** The item is left at the service on an item of the Quill House, unless said otherwise. */
export const leave = (ctx: ScenarioContext, who: Who, m: Buying, line: string, { key = QUILL.key, ref = MEND, price = { heron: 1 } as Coins, buyer = m.h.wren as CharacterHandle, version = undefined as number | undefined } = {}): Promise<LeaveOutcome> =>
  ctx.as(who, leaveItem, { buyer: buyerOf(buyer), key, ref, price, line: { id: line, ...(version === undefined ? {} : { version }) } });
/** One that must be left: its id. */
export async function left(ctx: ScenarioContext, who: Who, m: Buying, line: string): Promise<string> {
  const done = await leave(ctx, who, m, line);
  if (!done.bought) throw new Error(`Not left (${ctx.side}): ${done.message}`);
  return done.leftId;
}
export const refTo = (m: Buying, id: string, owner: CharacterHandle = m.h.wren): LeftRef => ({ id, campaignId: m.h.campaign.id, ownerUserId: owner.ownerId });
export const set = (ctx: ScenarioContext, m: Buying, id: string, days: number | null, answer = ''): Promise<null> => ctx.as('gm', setReady, { item: refTo(m, id), days, answer });
export const collect = (ctx: ScenarioContext, who: Who, m: Buying, id: string): Promise<string> => ctx.as(who, collectLeftItem, { item: refTo(m, id) });
export const notAvailable = (ctx: ScenarioContext, m: Buying, id: string): Promise<null> => ctx.as('gm', refuseLeftItem, { item: refTo(m, id) });

export const waiting = (ctx: ScenarioContext, m: Buying, { who = 'playerA' as Who, character = m.h.wren as CharacterHandle, asPlayer = undefined as Who | undefined } = {}): Promise<LeftItem[] | null> =>
  ctx.read(who, (db) => loadLeftItems(db, { campaignId: m.h.campaign.id, who: character.id }, asPlayer ? ctx.who(asPlayer).userId : undefined));
export const gmWaiting = (ctx: ScenarioContext, m: Buying, who: Who = 'gm'): Promise<GmLeftItem[] | null> => ctx.read(who, (db) => loadGmLeftItems(db, m.h.campaign.id));
export const answers = async (ctx: ScenarioContext, m: Buying, who: Who = 'playerA', asPlayer?: Who): Promise<LeftAnswer[]> =>
  (await ctx.read(who, (db) => loadLeftAnswers(db, m.h.campaign.id, asPlayer ? ctx.who(asPlayer).userId : undefined))) ?? [];

/** A line of a pack, as a command of the pack names it. */
export const lineOf = (c: CharacterHandle, id: string): LineRef => ({ id, carrier: carrierOf(c) });
/** Wren's coins and pack: each line's name, count, bag and whether it is in use. */
export const now = async (ctx: ScenarioContext, m: Buying): Promise<unknown[]> => [
  await coinsOf(ctx, m.h.wren),
  (await ctx.stored('inventory_lines', { actor_id: m.h.wren.id })).map((l) => `${String(l.name)} ×${Number(l.qty)}${l.container_line_id ? ', in a bag' : ''}${l.equipped ? ', in use' : ''}`).sort(),
];
/** Undo of the newest change of that kind on that row, as the log offers it: null, or why not. */
export const undo = async (ctx: ScenarioContext, who: Who, m: Buying, id: string, type: string, table = 'town_left_items'): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  return refusal(ctx.undo(who, { campaignId, eventId: await newestLine(ctx, { campaignId, table, id }, type) }));
};

/** The number of a read counts every change on the stand-in: the real one is held by supabase/tests/town-2265-left-items.test.ts. */
const plain = (read: string): string => JSON.stringify(JSON.parse(read, (key, value: unknown) => (['tick', 'rest_at', 'place_at', 'seq'].includes(key) ? undefined : tableRows(value))));
/** The rows of a table, in one order: a table read without an order may answer in another one each time. The app's own reads keep theirs. */
const tableRows = (value: unknown): unknown =>
  Array.isArray(value) && value.length > 0 && value.every((row: unknown) => typeof row === 'object' && row !== null && 'campaign_id' in row)
    ? value.map((row) => JSON.stringify(row)).sort().map((row) => JSON.parse(row) as unknown)
    : value;
/** Everything a person's device can ask for: the Scene, the town, the log, the tables, the services and what was left. */
export const allOf = (ctx: ScenarioContext, who: Who, m: Buying): Promise<string[]> => Promise.all([
  // All at once: one after the other they take too long on a slow machine.
  everything(ctx, who, m.h).then((read) => plain(read.all)),
  everyTownRead(ctx, who, m).then((read) => plain(`[${read.replace(/([}\]])(?=[[{])/, '$1,')}]`)),
  logRead(ctx, who, m.h.campaign.id).then((read) => readText(read.events)),
  Promise.all([servicesFor(ctx, m, { who }).catch(() => null), servicesFor(ctx, m, { who, at: TELLER }).catch(() => null)]).then(readText),
  ctx.read(who, async (db) => {
    const campaign = m.h.campaign.id;
    const tables = Promise.all((['events', 'purses', 'messages', 'requests', 'inventory_lines', 'carrier_loads', 'town_left_items', 'town_left_answers'] as const).map(async (table) => tableRows((await db.from(table as 'events').select('*').eq('campaign_id', campaign)).data)));
    const reads = Promise.all([
      ...[m.h.wren, m.h.ash].map(async (c) => (await db.rpc('left_items_for_players', { campaign, who: c.id })).data),
      (async () => (await db.rpc('left_items_for_gm', { campaign })).data)(),
      (async () => (await db.rpc('left_item_answers', { campaign })).data)(),
    ]);
    return readText([await tables, await reads]);
  }),
]);
