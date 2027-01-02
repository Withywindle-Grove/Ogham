// The world of one who stays in a town and of the party that comes back (#2683; townReturnHidden.scenario.ts,
// townReturn.scenario.ts, townDawnResults.scenario.ts): the market town of inTown.ts. The party was at the Reed Gate first
// and ended its expedition in the market; then it leaves for the Eel Hut, and Ash stays. Every name is invented.
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { addNote, loadNotes } from '../../core/notes.ts';
import { showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { advanceTimeBy, endDowntime, loadScene, setTime } from '../../modules/expedition/play.ts';
import { loadCheckResults, recordCheck } from '../../modules/expedition/reminderPlay.ts';
import { sendSceneSuggestion } from '../../modules/expedition/sceneSuggestions.ts';
import { callSceneVote } from '../../modules/expedition/sceneVotes.ts';
import { startTravelDay } from '../../modules/expedition/travelPlay.ts';
import { everything, moveOn } from './heron.ts';
import { endTrip, everyTownRead, leaveWithout } from './inTown.ts';
import type { CharacterHandle, PlaceHandle } from './sceneBuilder.ts';
import { logRead, newestLine, readText, type ScenarioContext, type Who } from './scenario.ts';
import { inTheMarket, type Market } from './stiltMarket.ts';

export interface Trip extends Market {
  gate: PlaceHandle;
}
export const refOf = (c: CharacterHandle): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: 'user', ownerUserId: c.ownerId, approval: 'approved', archived: false });
export const show = (ctx: ScenarioContext, m: Market, place: PlaceHandle, rowId: string) =>
  ctx.as('gm', showBookRow, { campaignId: m.h.campaign.id, placeId: place.id, group: 1, rowId });

/** The words at the gate, which the whole party read; and what the party finds at the hut, after it left without Ash. */
export const GATE = ['The Reed Gate', 'Two posts lean together.'];
export const HUT = ['The Eel Hut', 'Nets dry on a line.'];

/** Both were at the gate and read its words; the expedition ended in the market. */
export async function homeFromTheGate(ctx: ScenarioContext, options: Parameters<typeof inTheMarket>[1] = {}): Promise<Trip> {
  const m = await inTheMarket(ctx, options);
  await outOfDowntime(ctx, m);
  const gate = await m.h.place('gate');
  await moveOn(ctx, m.h, gate, 1);
  await show(ctx, m, gate, 'posts');
  await moveOn(ctx, m.h, m.market, 1);
  await endTrip(ctx, m);
  return { ...m, gate };
}
/** The party leaves for the hut without Ash, and reads its words there. */
export async function toTheHut(ctx: ScenarioContext, m: Trip): Promise<void> {
  await leaveWithout(ctx, m, m.h.ash, m.hut);
  await show(ctx, m, m.hut, 'nets');
}
/** The party comes back to that place, and its expedition ends there. */
export async function backTo(ctx: ScenarioContext, m: Market, place: PlaceHandle): Promise<void> {
  await moveOn(ctx, m.h, place, 1);
  await endTrip(ctx, m);
}

/** What happens on the way: a day of travel with the GM's note on it, a vote, a suggestion of Wren's, and a check that is open. */
export const NOTE = 'They crossed by the eel weir.';
export const OPEN_CHECK = 'Lights over the reeds';
export async function onTheWay(ctx: ScenarioContext, m: Market): Promise<void> {
  const campaignId = m.h.campaign.id;
  await ctx.read('gm', async (db) => {
    const { error } = await db.from('campaigns').update({ settings: { caller: m.h.wren.id } }).eq('id', campaignId).select('id');
    if (error) throw new Error(error.message);
  });
  await ctx.as('gm', startTravelDay, { campaignId, group: 1, day: 1, total: 6, pace: 'foot', gmPerDay: null });
  const [days] = await ctx.stored('travel_groups', { campaign_id: campaignId, group_number: 1 });
  await ctx.as('gm', addNote, { campaignId, text: NOTE, annotatesEventId: await newestLine(ctx, { campaignId, table: 'travel_groups', id: String(days!.id) }, 'travel.dayStart') });
  await ctx.as('playerA', callSceneVote, { campaignId, caller: refOf(m.h.wren) });
  await ctx.as('playerA', sendSceneSuggestion, { character: refOf(m.h.wren), what: { kind: 'wait', wait: 'dusk' } });
  await check(ctx, m, OPEN_CHECK, { secret: false });
}

/** As a start leaves the campaign, where the builder leaves it in Downtime: there a secret result is open at once, and a level can be taken. */
export async function outOfDowntime(ctx: ScenarioContext, m: Market): Promise<void> {
  const [campaign] = await ctx.stored('campaigns', { id: m.h.campaign.id });
  if ((campaign?.mode ?? 'downtime') === 'downtime') await ctx.as('gm', endDowntime, { campaignId: m.h.campaign.id });
}

/** The clock on to that time, or back with "Set the time". */
export async function clockTo(ctx: ScenarioContext, m: Market, to: number): Promise<void> {
  const campaignId = m.h.campaign.id;
  const clock = await ctx.read('gm', async (db) => (await loadScene(db, campaignId))!.clock!);
  if (to > clock.seconds) await ctx.as('gm', advanceTimeBy, { campaignId, clock, seconds: to - clock.seconds });
  else await ctx.as('gm', setTime, { campaignId, clock, to });
}

/** The GM records the result of a check: a secret one, unless the check is an open one. */
export const check = async (ctx: ScenarioContext, m: Market, name: string, { secret = true, checkKey = 'gm:listen' } = {}): Promise<string> =>
  (await ctx.as('gm', recordCheck, { campaignId: m.h.campaign.id, record: { checkKey, name, source: 'gm', outcome: 'miss', modifiers: [], secret } })).id;

const TRIP_TABLES = ['travel_groups', 'scene_votes', 'scene_suggestions', 'check_results'];
/** What a person reads of the way: the tables of its lines, the notes, and the results by name. */
export async function wayRead(ctx: ScenarioContext, who: Who, m: Market) {
  const campaignId = m.h.campaign.id;
  const { events } = await logRead(ctx, who, campaignId);
  return {
    lines: [...new Set(events.map((e) => e.targetTable).filter((t) => TRIP_TABLES.includes(t)))].sort(),
    notes: ((await ctx.read(who, (db) => loadNotes(db, campaignId))) ?? []).map((n) => n.text),
    noteLines: events.filter((e) => e.targetTable === 'notes').length,
    results: ((await ctx.read(who, (db) => loadCheckResults(db, campaignId))) ?? []).map((r) => r.name).sort(),
  };
}
/** All that a person's device can get, as one text. */
export const allRead = async (ctx: ScenarioContext, who: Who, m: Market): Promise<string> => {
  const campaign = m.h.campaign.id;
  const more = await ctx.read(who, async (db) =>
    readText([(await db.from('check_results').select('*').eq('campaign_id', campaign)).data, (await db.from('notes').select('*').eq('campaign_id', campaign)).data, (await db.rpc('scene_ways_for_players', { campaign })).data]),
  );
  return (await everything(ctx, who, m.h)).all + (await everyTownRead(ctx, who, m)) + (await logRead(ctx, who, campaign)).all + more;
};

/** The trail as the app fills it: the places by name, and the first words of each open row. */
export async function trail(ctx: ScenarioContext, who: Who, m: Market, asPlayer?: Who): Promise<{ places: string[]; words: string[] }> {
  const reads = await everything(ctx, who, m.h, asPlayer);
  return {
    places: reads.visited_place_names.map((r) => String(r.place_name)).sort(),
    words: reads.scene_place_rows.map((r) => String((r.words as { blocks: { p?: string }[] }).blocks[0]!.p)).sort(),
  };
}
export const newestTrip = async (ctx: ScenarioContext, m: Market): Promise<string> => {
  const scene = await ctx.read('gm', (db) => loadScene(db, m.h.campaign.id));
  if (scene?.expedition) return scene.expedition.id;
  const trips = await ctx.stored('expeditions', { campaign_id: m.h.campaign.id, undone: false });
  // By the log's own numbers: on a fast machine two starts on the stand-in may have one time.
  const starts = await ctx.stored('events', { campaign_id: m.h.campaign.id, target_table: 'expeditions', type: 'expedition.start' });
  const madeAt = (id: unknown) => Math.max(-1, ...starts.filter((e) => e.target_id === id).map((e) => Number(e.seq)));
  return String(trips.sort((a, b) => madeAt(b.id) - madeAt(a.id))[0]!.id);
};
/** Undo of the newest line of the campaign's newest expedition, of that kind. */
export const undoTrip = async (ctx: ScenarioContext, m: Market, type: 'expedition.end' | 'expedition.start'): Promise<void> => {
  const campaignId = m.h.campaign.id;
  await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'expeditions', id: await newestTrip(ctx, m) }, type) });
};
