// The world of the arrival in a town (#2252; townArrival.scenario.ts, townArrivalHidden.scenario.ts): the fen of heron.ts
// with a town in it that players know by another name, its art, and a second town. The party is at the hut, on an
// expedition. Every name is invented.
import { addPictureCopy } from '../../modules/expedition/pictureShows.ts';
import { endDowntime } from '../../modules/expedition/play.ts';
import { gmSceneOf } from '../../modules/expedition/sceneForGm.ts';
import { addArrivalPicture, arrivalNotNow, type GmArrival, type PlayersArrival } from '../../modules/expedition/townArrival.ts';
import { playersTownOf } from '../../modules/expedition/townForPlayers.ts';
import { arrive, atTheHeron, heron, moveOn } from './heron.ts';
import { keepPicture, PNG } from './pictureFen.ts';
import type { PlaceHandle, Row } from './sceneBuilder.ts';
import { newestLine, type ScenarioContext, type Who } from './scenario.ts';
import type { Market } from './stiltMarket.ts';

/** The name players have for the town; and what no player may read of it: the pack's own, its id, its art, its size as written. */
export const TOLD = 'The Reed Landing';
export const OWN = 'Smugglers Reach';
export const NEVER = [OWN, 'reach-town', 'reach-art', 'Oarless', '48213', 'What the ferryman saw'];

export interface Arrivals extends Market {
  /** A second town, with no art, no region and no size. */
  ford: PlaceHandle;
}
const town = (extra: Row): Row => ({ id: 'reach-town', name: OWN, type: 'location', parentId: 'fen', settlement: { size: 'Oarless village', arrival: 'reach-art' }, ...extra });

/** The party at the hut, on an expedition that did not start in a town. `row`: the town's own row in the campaign. */
export async function onTheWay(ctx: ScenarioContext, { row = { players_name: TOLD } as Row, entry = {} as Row, start = true } = {}): Promise<Arrivals> {
  const inside = { id: 'reach-inn', name: 'The Dry Bed', type: 'location', parentId: 'reach-town' };
  const h = await atTheHeron(ctx, [...heron(), town(entry), inside, { id: 'ford', name: 'Heron Ford', type: 'location', settlement: {} }], {
    images: [{ id: 'reach-art', file: 'art/reach.webp', type: 'art', title: 'What the ferryman saw', alt: 'Lamps over black water.', visibility: 'revealable' }],
  });
  await keepPicture(ctx, h.packId, 'reach-art', 'lamps over black water');
  const market = await h.place('reach-town', { settlement: { size: 'Oarless village', population: 48213 }, ...row });
  const ford = await h.place('ford', { settlement: { note: 'none' } });
  const hut = await h.place('hut');
  // The builder's campaign is still in the downtime that each one begins in; a party on its way is in Adventure.
  await ctx.as('gm', endDowntime, { campaignId: h.campaign.id });
  if (start) await arrive(ctx, hut);
  return { h, market, hut, ford };
}
/** The GM relocates a group: the party to the town, unless said. Its answer: the visit's id. */
export const goTo = async (ctx: ScenarioContext, m: Arrivals, place: PlaceHandle = m.market, group = 1): Promise<string> => {
  await moveOn(ctx, m.h, place, group);
  const visits = await ctx.stored('group_places', { campaign_id: m.h.campaign.id, place_id: place.id, group_number: group, moved_on: false, undone: false });
  return String(visits[0]!.id);
};
export const undoVisit = async (ctx: ScenarioContext, m: Arrivals, visit: string, type = 'place.set') =>
  ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'group_places', id: visit }, type) });

/** The small read's `town` part as sent. */
export const townPart = (ctx: ScenarioContext, who: Who, m: Arrivals): Promise<Row | null> =>
  ctx.read(who, async (db) => {
    const { data, error } = await db.rpc('scene_now_for_players', { campaign: m.h.campaign.id });
    if (error) throw new Error(`scene_now_for_players (${ctx.side}): ${error.message}`);
    return ((data as { parts?: Row } | null)?.parts?.town ?? null) as Row | null;
  });
export const playersSee = async (ctx: ScenarioContext, who: Who, m: Arrivals): Promise<PlayersArrival[]> => playersTownOf(await townPart(ctx, who, m), null).arrivals;
export const gmSees = (ctx: ScenarioContext, m: Arrivals): Promise<GmArrival | null> =>
  ctx.read('gm', async (db) => {
    const { data, error } = await db.rpc('scene_for_gm' as never, { campaign: m.h.campaign.id } as never);
    if (error) throw new Error(`scene_for_gm (${ctx.side}): ${(error as { message: string }).message}`);
    return gmSceneOf(data as Row).town!.arrival;
  });
/** Who has an arrival to show: the GM, then how many Player A and Player B have. */
export const whoSees = async (ctx: ScenarioContext, m: Arrivals) => [(await gmSees(ctx, m)) !== null, (await playersSee(ctx, 'playerA', m)).length, (await playersSee(ctx, 'playerB', m)).length];
export const ALL = [true, 1, 1];
export const NOBODY = [false, 0, 0];

export const notNow = async (ctx: ScenarioContext, m: Arrivals, arrivalId?: string) => ctx.as('gm', arrivalNotNow, { campaignId: m.h.campaign.id, arrivalId: arrivalId ?? (await gmSees(ctx, m))!.id });
/** The GM's device readies the players' copy and ties it to the arrival. The copy's id. */
export async function addCopy(ctx: ScenarioContext, m: Arrivals): Promise<string> {
  const copyId = await ctx.as('gm', addPictureCopy, { campaignId: m.h.campaign.id, image: PNG('lamps over black water, for players') });
  return ctx.as('gm', addArrivalPicture, { campaignId: m.h.campaign.id, arrivalId: (await gmSees(ctx, m))!.id, copyId });
}
