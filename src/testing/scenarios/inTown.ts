// The world of who is where in a town (#2245; townWhere.scenario.ts, townStayers.scenario.ts): the market town of
// stiltMarket.ts after the party's expedition ended there, with Wren (Player A's) and Ash (Player B's). Every name is
// invented.
import type { TownPlaceRef } from '../../modules/expedition/town.ts';
import { loadWhereabouts, moveInTown, type Whereabouts } from '../../modules/expedition/townWhere.ts';
import { endExpedition, loadScene, startExpedition } from '../../modules/expedition/play.ts';
import type { CharacterHandle, PlaceHandle } from './sceneBuilder.ts';
import { everyRead, inTheMarket, type Market, SMITHY } from './stiltMarket.ts';
import { readText, type ScenarioContext, type Who } from './scenario.ts';

export const endTrip = async (ctx: ScenarioContext, m: Market) => {
  const { expedition } = (await ctx.read('gm', (db) => loadScene(db, m.h.campaign.id)))!;
  await ctx.as('gm', endExpedition, { campaignId: m.h.campaign.id, expedition: expedition! });
};
/** The party in the market, its expedition ended there. */
export async function inTown(ctx: ScenarioContext): Promise<Market> {
  const m = await inTheMarket(ctx);
  await endTrip(ctx, m);
  return m;
}

const target = (c: CharacterHandle) => ({ id: c.id, campaignId: c.campaignId, ownerUserId: c.ownerId });
/** Move on: these characters to a place by its key, or null for the town's own page. */
export const go = (ctx: ScenarioContext, who: Who, m: Market, characters: CharacterHandle[], to: TownPlaceRef | string | null) =>
  ctx.as(who, moveInTown, { campaignId: m.h.campaign.id, who: characters.map(target), to: to === null || typeof to === 'string' ? to : to.key });
export const notAllowed = (ctx: ScenarioContext, who: Who, m: Market, characters: CharacterHandle[]) =>
  ctx.refused(who, moveInTown, { campaignId: m.h.campaign.id, who: characters.map(target), to: SMITHY.key });

export const whereabouts = (ctx: ScenarioContext, who: Who, m: Market, asPlayer?: Who): Promise<Map<string, Whereabouts>> =>
  ctx.read(who, async (db) => {
    const found = await loadWhereabouts(db, m.h.campaign.id, asPlayer ? ctx.who(asPlayer).userId : undefined);
    if (!found) throw new Error(`Who is where could not be read (${ctx.side})`);
    return found;
  });
/** Where this person reads Wren and Ash: a place's name, null for the town's own page, or 'nowhere' for no line at all. */
export async function seen(ctx: ScenarioContext, who: Who, m: Market, asPlayer?: Who): Promise<{ wren: string | null; ash: string | null }> {
  const found = await whereabouts(ctx, who, m, asPlayer);
  const at = (c: CharacterHandle) => {
    const here = found.get(c.id);
    return here ? (here.at?.name ?? null) : 'nowhere';
  };
  return { wren: at(m.h.wren), ash: at(m.h.ash) };
}
/** Everything this person's device can ask for in the town, the moves' own table and read with it, as one text. */
export const everyTownRead = async (ctx: ScenarioContext, who: Who, m: Market): Promise<string> =>
  (await everyRead(ctx, who, m)) +
  (await ctx.read(who, async (db) =>
    readText([(await db.rpc('town_whereabouts', { campaign: m.h.campaign.id })).data, (await db.from('character_settlements').select('*').eq('campaign_id', m.h.campaign.id)).data]),
  ));

const status = (ctx: ScenarioContext, c: CharacterHandle, to: 'active' | 'archived') =>
  ctx.read('gm', async (db) => {
    const { error } = await db.from('actors').update({ status: to }).eq('id', c.id).select('id');
    if (error) throw new Error(error.message);
  });
/**
 * The party leaves for a place, and one stays in the town. Start expedition has no choice of who goes yet (#2254), so
 * the one who stays is out of play while it starts.
 */
export async function leaveWithout(ctx: ScenarioContext, m: Market, stays: CharacterHandle, to: PlaceHandle): Promise<void> {
  await status(ctx, stays, 'archived');
  await ctx.as('gm', startExpedition, { campaignId: m.h.campaign.id, mode: 'wilderness', placeId: to.id });
  await status(ctx, stays, 'active');
}
