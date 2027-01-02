// The world of a rest in a town (#2273; townRest.scenario.ts, townRestUndo.scenario.ts, townRestHidden.scenario.ts): dawns.ts at
// noon of the third day, with a night in a settlement that heals 1 and a full day of rest that adds a die. Every name is
// invented.
import { endRest, loadGmRests, loadRest, restHere, setRestEnd, type GmRest, type OpenRest, type RestKind, type RestOutcome } from '../../modules/requests/townRest.ts';
import type { Coins } from '../../modules/requests/townShops.ts';
import { buyerOf, refusal } from './buying.ts';
import { atNoon } from './dawns.ts';
import { ask, taken, type Inns } from './inns.ts';
import { ATTIC } from './living.ts';
import type { CharacterHandle, Row } from './sceneBuilder.ts';
import type { ScenarioContext, Who } from './scenario.ts';

/** The book's words of the full day. */
export const DAY_WORDS = 'Lie still by the fire from one waking to the next.';
export const FULL_DAY: Row = { heal: '1d4', text: DAY_WORDS };
/** A night in a settlement that heals this. */
export const nightOf = (heal: unknown): Row => ({ settlement: { overnight: { onGoodRest: [{ heal }] } } });

/** Noon of the third day; Wren has the attic, by the day (`room` false: no room). `fullDay` null: the setting has none. */
export async function atBed(ctx: ScenarioContext, { fullDay = FULL_DAY as Row | null, rules = nightOf(1), room = true, ...more }: { fullDay?: Row | null; rules?: Row; room?: boolean; coins?: Coins; lifestyles?: Row[]; options?: Row[] } = {}): Promise<Inns> {
  const m = await atNoon(ctx, { coins: { heron: 300 }, rules, ...(fullDay ? { between: { fullDayRest: fullDay } } : {}), ...more });
  if (room) await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
  return m;
}

export const rest = (ctx: ScenarioContext, who: Who, m: Inns, kind: RestKind, character: CharacterHandle = m.h.wren): Promise<RestOutcome> => ctx.as(who, restHere, { guest: buyerOf(character), kind });
const mustBe = (ctx: ScenarioContext, done: RestOutcome): string => {
  if (!done.done) throw new Error(`Refused (${ctx.side}): ${done.message}`);
  return done.restId;
};
/** A rest that must begin: its row's id. */
export const rests = async (ctx: ScenarioContext, m: Inns, kind: RestKind, who: Who = 'playerA', character?: CharacterHandle): Promise<string> => mustBe(ctx, await rest(ctx, who, m, kind, character));
export const setEnd = (ctx: ScenarioContext, who: Who, m: Inns, restId: string, ends: number): Promise<RestOutcome> => ctx.as(who, setRestEnd, { campaignId: m.h.campaign.id, restId, ends });
export const endIt = (ctx: ScenarioContext, who: Who, m: Inns, restId: string): Promise<RestOutcome> => ctx.as(who, endRest, { campaignId: m.h.campaign.id, restId });
/** Undo of the newest line of that kind on the rest: null, or why not. */
export const undoRest = async (ctx: ScenarioContext, who: Who, m: Inns, id: string, type: 'town.restHere' | 'town.restUntil' | 'town.endRest' = 'town.restHere'): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  const lines = (await ctx.stored('events', { campaign_id: campaignId, target_table: 'town_rests', target_id: id, type })).filter((e) => type !== 'town.restHere' || e.before === null);
  const newest = lines.sort((a, b) => Number(b.seq) - Number(a.seq))[0];
  return refusal(ctx.undo(who, { campaignId, eventId: String(newest!.id) }));
};

export const restFor = (ctx: ScenarioContext, who: Who, m: Inns, character: CharacterHandle = m.h.wren, asPlayer?: Who): Promise<OpenRest | null> =>
  ctx.read(who, async (db) => {
    const read = await loadRest(db, { campaignId: m.h.campaign.id, who: character.id }, asPlayer ? ctx.who(asPlayer).userId : undefined);
    if (!read) throw new Error(`The rest could not be read (${ctx.side})`);
    return read.rest;
  });
export const gmRests = (ctx: ScenarioContext, m: Inns, who: Who = 'gm'): Promise<GmRest[]> =>
  ctx.read(who, async (db) => {
    const read = await loadGmRests(db, m.h.campaign.id);
    if (!read) throw new Error(`The GM's rests could not be read (${ctx.side})`);
    return read;
  });

/** What each night and each full day gave a character and stands, in order: when, which, and what it heals. */
export const gainsOf = async (ctx: ScenarioContext, m: Inns, character: CharacterHandle = m.h.wren): Promise<unknown[]> =>
  (await ctx.stored('town_rest_gains', { campaign_id: m.h.campaign.id, actor_id: character.id })).filter((g) => !g.undone)
    .sort((a, b) => Number(a.at_seconds) - Number(b.at_seconds) || (String(a.what) < String(b.what) ? 1 : -1)).map((g) => [Number(g.at_seconds), g.what, g.heal ?? null]);
/** How a rest stands: its end as it was set, how it ended, and when. */
export const standingOf = async (ctx: ScenarioContext, id: string): Promise<unknown[]> => {
  const [row] = await ctx.stored('town_rests', { id });
  return [row!.ends_seconds ?? null, row!.undone ? 'undone' : (row!.ended_by ?? null), row!.ended_seconds ?? null];
};
