// The world of the ways of living in a town (#2275; townLifestyle.scenario.ts, townLifestyleHidden.scenario.ts,
// townLifestyleUndo.scenario.ts): dawns.ts with four ways behind an option, and an inn with a room of each quality. Every
// name is invented.
import { setPackOptions } from '../../modules/library/campaignPacks.ts';
import { loadDaysDue, loadGmLifestyles, loadLifestyles, payDay, pickLifestyle, type DayDue, type DayOutcome, type GmLifestyles, type OpenLifestyles, type PickOutcome } from '../../modules/requests/townLifestyle.ts';
import type { Coins } from '../../modules/requests/townShops.ts';
import { LIVING_OPTION } from '../lifestyleCases.ts';
import { buyerOf, coinsOf, refusal } from './buying.ts';
import { atNoon } from './dawns.ts';
import type { Inns } from './inns.ts';
import type { CharacterHandle, Row } from './sceneBuilder.ts';
import { newestLine, type ScenarioContext, type Who } from './scenario.ts';

const way = (name: string, rate: unknown, more: Row = {}): Row => ({ name, rate, per: 'day', option: 'fen-living=on', ...more });
export const POOR = 'poor';
export const COMMON = 'common';
export const FANCY = 'fancy';
/** A way of no quality that the app knows: it makes no room free. */
export const DRIFTER = 'drifter';
/** The poor way has a dash, the common one costs 2 herons a day, the fancy one 9, the drifter's 1. */
export const WAYS: Row[] = [
  way('Poor', '–', { note: 'Straw and thin soup.' }), way('Common', { heron: 2 }, { note: 'A bed and a bowl.', onGoodRest: [{ heals: 1 }] }), way('Fancy', { heron: 9 }), way('Drifter', { heron: 1 }),
];
/** A room of each quality: 1, 3 and 5 herons a night. The Heron Rest's own quality is common, so is its attic's. */
export const STRAW = 'Straw heap';
export const ATTIC = 'The attic';
export const SILK = 'Silk room';
const ITEMS: Row[] = [{ id: 'straw', name: 'Straw', category: 'lodging', value: { heron: 1 }, establishment: 'poor', innList: 'lodging' }];
const ROOMS: Row[] = [
  { id: 'straw-heap', name: STRAW, itemId: 'straw', price: { heron: 1 }, innList: 'lodging' },
  { id: 'silk-room', name: SILK, itemId: 'silk-bed', price: { heron: 5 }, innList: 'lodging', sleeps: 2 },
];

/** Noon of the third day, Wren in the Heron Rest with these coins, and the ways switched on, or off (`on` false). */
export async function atHome(ctx: ScenarioContext, { coins = { heron: 100 } as Coins, on = true, lifestyles = WAYS, rooms = [] as Row[] } = {}): Promise<Inns> {
  const m = await atNoon(ctx, { coins, lifestyles, items: ITEMS, options: [LIVING_OPTION], rooms: [...ROOMS, ...rooms] });
  if (on) await switched(ctx, m, true);
  return m;
}
/** The GM's switch. */
export async function switched(ctx: ScenarioContext, m: Inns, on: boolean): Promise<void> {
  const campaignId = m.h.campaign.id;
  const [link] = await ctx.stored('campaign_packs', { campaign_id: campaignId, pack_id: m.h.packId });
  await ctx.as('gm', setPackOptions, { campaignId, campaignPackId: String(link!.id), optionChoices: { 'fen-living': on ? 'on' : 'off' } });
}

export const pick = (ctx: ScenarioContext, who: Who, m: Inns, ref: string, character: CharacterHandle = m.h.wren): Promise<PickOutcome> => ctx.as(who, pickLifestyle, { buyer: buyerOf(character), ref });
/** A pick that must go through: its row, or null when the character lived so already. */
export async function lives(ctx: ScenarioContext, m: Inns, ref: string, who: Who = 'playerA', character?: CharacterHandle): Promise<string | null> {
  const done = await pick(ctx, who, m, ref, character);
  if (!done.picked) throw new Error(`Not picked (${ctx.side}): ${done.message}`);
  return done.pickId;
}
export const undoPick = async (ctx: ScenarioContext, who: Who, m: Inns, id: string | null): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  const [line] = (await ctx.stored('events', { campaign_id: campaignId, target_table: 'lifestyle_picks', target_id: String(id), type: 'lifestyle.pick' })).filter((e) => e.before === null);
  return refusal(ctx.undo(who, { campaignId, eventId: String(line!.id) }));
};

export const waysFor = (ctx: ScenarioContext, who: Who, m: Inns, character: CharacterHandle = m.h.wren, asPlayer?: Who): Promise<OpenLifestyles | null> =>
  ctx.read(who, async (db) => {
    const read = await loadLifestyles(db, { campaignId: m.h.campaign.id, who: character.id }, asPlayer ? ctx.who(asPlayer).userId : undefined);
    if (!read) throw new Error(`The ways could not be read (${ctx.side})`);
    return read.living;
  });
export const gmWays = (ctx: ScenarioContext, m: Inns, who: Who = 'gm'): Promise<GmLifestyles | null> =>
  ctx.read(who, async (db) => {
    const read = await loadGmLifestyles(db, m.h.campaign.id);
    if (!read) throw new Error(`The GM's ways could not be read (${ctx.side})`);
    return read.living;
  });
export const daysDue = (ctx: ScenarioContext, who: Who, m: Inns, asPlayer?: Who): Promise<DayDue[]> =>
  ctx.read(who, async (db) => {
    const due = await loadDaysDue(db, m.h.campaign.id, asPlayer ? ctx.who(asPlayer).userId : undefined);
    if (!due) throw new Error(`What is due could not be read (${ctx.side})`);
    return due;
  });
export const payLiving = (ctx: ScenarioContext, who: Who, m: Inns, price: Coins, character = m.h.wren): Promise<DayOutcome> => ctx.as(who, payDay, { buyer: buyerOf(character), price });
/** A payment that must go through: the day's id. */
export async function livingPaid(ctx: ScenarioContext, who: Who, m: Inns, price: Coins): Promise<string> {
  const done = await payLiving(ctx, who, m, price);
  if (!done.bought) throw new Error(`Not paid (${ctx.side}): ${done.message}`);
  return done.dayId;
}
export const undoDay = async (ctx: ScenarioContext, who: Who, m: Inns, day: string): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  return refusal(ctx.undo(who, { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'lifestyle_days', id: day }, 'lifestyle.payDay') }));
};

/** Each day of living that stands, in order: when, the way, what, the price, and whether a room was free because of it. */
export const daysOf = async (ctx: ScenarioContext, m: Inns): Promise<unknown[]> =>
  (await ctx.stored('lifestyle_days', { campaign_id: m.h.campaign.id, actor_id: m.h.wren.id })).filter((d) => !d.undone)
    .sort((a, b) => Number(a.at_seconds) - Number(b.at_seconds)).map((d) => [Number(d.at_seconds), d.way, d.what, d.price ?? null, (d.room_id ?? null) !== null]);
export const heronsOf = async (ctx: ScenarioContext, m: Inns): Promise<number> => (await coinsOf(ctx, m.h.wren)).heron ?? 0;
