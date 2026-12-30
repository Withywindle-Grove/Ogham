// The world of dawn and dusk at an inn (#2271; townDawn.scenario.ts, townDawnHidden.scenario.ts, townDawnUndo.scenario.ts):
// inns.ts at noon of the third day, and the ways the clock moves. Every name is invented.
import { loadScene, setTime, advanceTimeBy, type Clock } from '../../modules/expedition/play.ts';
import { giveUpRoom, loadNightsDue, payNight, type NightDue, type NightOutcome } from '../../modules/requests/townNights.ts';
import type { Coins } from '../../modules/requests/townShops.ts';
import { buyerOf, coinsOf, refusal } from './buying.ts';
import { allOf, atTheInn, type Inns } from './inns.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { newestLine, partsOf, type ScenarioContext, type Who } from './scenario.ts';

export const HOUR = 3600;
export const DAY = 24 * HOUR;
/** Noon of the third day. The next dusk is 6 hours on, the next dawn 18. */
export const NOON = 2 * DAY + 12 * HOUR;
/** The time of a dawn or a dusk, `n` days after the third day. */
export const dawn = (n: number) => (2 + n) * DAY + 6 * HOUR;
export const dusk = (n: number) => (2 + n) * DAY + 18 * HOUR;

export const clockOf = (ctx: ScenarioContext, m: Inns): Promise<Clock> => ctx.read('gm', async (db) => (await loadScene(db, m.h.campaign.id))!.clock!);
/** The clock on to that time, or back with "Set the time". */
export async function clockTo(ctx: ScenarioContext, m: Inns, to: number): Promise<void> {
  const clock = await clockOf(ctx, m);
  const campaignId = m.h.campaign.id;
  if (to > clock.seconds) await ctx.as('gm', advanceTimeBy, { campaignId, clock, seconds: to - clock.seconds });
  else await ctx.as('gm', setTime, { campaignId, clock, to });
}
export async function atNoon(ctx: ScenarioContext, world: Parameters<typeof atTheInn>[1] = {}): Promise<Inns> {
  const m = await atTheInn(ctx, world);
  await clockTo(ctx, m, NOON);
  return m;
}
/** What a person reads, in parts, so two worlds can be compared: every id, time and count of a line is taken out, and the
 *  parts are sorted, as rows made at one time have no order of their own. */
export const masked = async (ctx: ScenarioContext, who: Who, m: Inns): Promise<string[]> =>
  partsOf([m.h.wren, m.h.ash].reduce((all, c) => all.replaceAll(c.id, `the id of ${c.name}`), (await allOf(ctx, who, m)).join('\n'))
    .replace(/(?:\b[a-z]+(?:-[a-z]+)*-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\b[a-z]+(?:-[a-z]+)*-\d+\b/g, '#')
    .replace(/\d{4}-\d\d-\d\d[T ][\d:.]+(?:Z|[+-]\d\d(?::?\d\d)?)?/g, '@')
    .replace(/"(seq|tick)":\d+/g, '"$1":0')
    // A hash of the read beside it, ids included; that read is compared itself.
    .replace(/"mark":"[^"]*"/g, '"mark":"#"')).sort();
/** Undo of the clock's newest change of that kind: null, or why not. */
export const undoClock = async (ctx: ScenarioContext, m: Inns, type = 'time.advanceBy'): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  return refusal(ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'campaign_clocks', id: (await clockOf(ctx, m)).id }, type) }));
};

/** Each dawn and dusk that did something and stands, in order: when, who, what, and the price. */
export const nightsOf = async (ctx: ScenarioContext, m: Inns, who: readonly CharacterHandle[] = [m.h.wren]): Promise<unknown[]> => {
  const names = new Map(who.map((c) => [c.id, c.name.split(' ')[0]!]));
  return (await ctx.stored('town_nights', { campaign_id: m.h.campaign.id })).filter((n) => !n.undone)
    .sort((a, b) => Number(a.at_seconds) - Number(b.at_seconds) || String(names.get(String(a.actor_id))).localeCompare(String(names.get(String(b.actor_id)))))
    .map((n) => [Number(n.at_seconds), names.get(String(n.actor_id)), n.what, n.price ?? null]);
};
export const notices = async (ctx: ScenarioContext, who: Who, m: Inns, asPlayer?: Who): Promise<NightDue[]> =>
  ctx.read(who, async (db) => {
    const due = await loadNightsDue(db, m.h.campaign.id, asPlayer ? ctx.who(asPlayer).userId : undefined);
    if (!due) throw new Error(`What is due could not be read (${ctx.side})`);
    return due;
  });
export const payDue = (ctx: ScenarioContext, who: Who, m: Inns, price: Coins, character = m.h.wren): Promise<NightOutcome> => ctx.as(who, payNight, { buyer: buyerOf(character), price });
/** A payment that must go through: the night's id. */
export async function paidDue(ctx: ScenarioContext, who: Who, m: Inns, price: Coins): Promise<string> {
  const done = await payDue(ctx, who, m, price);
  if (!done.bought) throw new Error(`Not paid (${ctx.side}): ${done.message}`);
  return done.nightId;
}
export const undoPay = async (ctx: ScenarioContext, who: Who, m: Inns, night: string): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  return refusal(ctx.undo(who, { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'town_nights', id: night }, 'lodging.payNight') }));
};
/** Gives up the room whose night is due: null, or why not. */
export const giveUp = (ctx: ScenarioContext, who: Who, room: string, character: CharacterHandle): Promise<string | null> => refusal(ctx.as(who, giveUpRoom, { guest: buyerOf(character), roomId: room }));
export const undoGiveUp = async (ctx: ScenarioContext, who: Who, m: Inns, room: string): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  return refusal(ctx.undo(who, { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'town_rooms', id: room }, 'lodging.giveUpRoom') }));
};
/** The coins, the room's count, how it ended and when, as they are kept. */
export const standing = async (ctx: ScenarioContext, m: Inns, room: string): Promise<unknown[]> => {
  const [row] = await ctx.stored('town_rooms', { id: room });
  return [await coinsOf(ctx, m.h.wren), row!.nights_slept, row!.ended_by ?? null, row!.ended_seconds ?? null];
};
