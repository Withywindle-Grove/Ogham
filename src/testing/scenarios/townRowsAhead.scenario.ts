// An eye opened ahead, from the road, at a place inside a town (#2751, point 4; #2388): the line opens for everyone when a
// group arrives in the town. The leak first: while it waits, and once it is open, a player who is not at that place reads
// nothing of it. Then what the arrival opens, what its Undo takes back, and a tap that comes too late. The world:
// stiltMarket.ts, with a text at the healer's house and at the smithy. Every name is invented.
import { expect } from 'vitest';
import { loadBookRowEyes } from '../../modules/expedition/bookRowShows.ts';
import { placeFromPack, readablePlaceEntry } from '../../modules/expedition/placeFromPack.ts';
import { loadRowsAhead, readyBookRow, unreadyBookRow } from '../../modules/expedition/rowsAhead.ts';
import { loadCampaignEntries } from '../../modules/library/campaignPacks.ts';
import { entryByRef } from '../../modules/library/stack.ts';
import { apart, everything, moveOn } from './heron.ts';
import { endTrip, everyTownRead, go } from './inTown.ts';
import { HEALER, inMarket, inTheMarket, type Market, NUMBERS, SMITHY, wordsOf } from './stiltMarket.ts';
import type { PlaceHandle, Row } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20270102002230_town_2751_stayers_map_and_eyes.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

const JARS = 'Jars of leeches line the wall.';
const CHAIR = 'One chair has straps.';
const ANVIL = 'The anvil floats on a raft.';
const LINES: Record<string, Row[]> = { 'leech-house': [{ id: 'jars', p: JARS }, { id: 'chair', p: CHAIR }], 'reed-smithy': [{ id: 'anvil', p: ANVIL }] };
const withText = () => inMarket().map((l) => (LINES[String(l.id)] ? { ...l, gm: { text: { blocks: LINES[String(l.id)] } } } : l));
/** What tells of the healer's house or of its lines. */
const SECRETS = [...wordsOf(HEALER, NUMBERS.healer), 'Jars', 'leeches', 'jars', 'straps', 'chair'];

interface Road extends Market {
  house: PlaceHandle;
}
/** The party on the road at the hut; the GM's first open eye at the healer's house has made it in the campaign, as the GM's page does. */
async function onTheRoad(ctx: ScenarioContext): Promise<Road> {
  const m = await inTheMarket(ctx, { locations: withText() });
  await moveOn(ctx, m.h, m.hut, 1);
  return { ...m, house: await made(ctx, m, 'leech-house') };
}
async function made(ctx: ScenarioContext, m: Market, entryId: string): Promise<PlaceHandle> {
  const entry = entryByRef(await ctx.read('gm', (db) => loadCampaignEntries(db, m.h.campaign.id, undefined, async () => {})), 'location', entryId)!;
  const { id } = await ctx.as('gm', placeFromPack, { campaignId: m.h.campaign.id, entry: readablePlaceEntry(entry) });
  return { id, campaignId: m.h.campaign.id } as PlaceHandle;
}
const at = (m: Market, rowId: string, { group = 1, entryId = 'leech-house' } = {}) => ({ campaignId: m.h.campaign.id, packId: m.h.packId, entryId, group, rowId });
const ready = (ctx: ScenarioContext, m: Market, rowId: string, where: { group?: number; entryId?: string } = {}) => ctx.as('gm', readyBookRow, at(m, rowId, where));
/** The eyes that stand open on the GM's page of that place, for a group. */
const open = async (ctx: ScenarioContext, place: PlaceHandle, group = 1) => ((await ctx.read('gm', (db) => loadBookRowEyes(db, place.id, group))) ?? []).map((eye) => eye.rowId).sort();
/** The rows that wait, as the GM reads them ahead. */
const waiting = async (ctx: ScenarioContext, m: Market, group = 1) => ((await ctx.read('gm', (db) => loadRowsAhead(db, at(m, '', { group })))) ?? []).filter((r) => r.waits).map((r) => r.rowId).sort();
/** Everything a player's device can ask for, and the log. */
const allOf = async (ctx: ScenarioContext, who: Who, m: Market) => (await everyTownRead(ctx, who, m)) + (await everything(ctx, who, m.h)).all + (await logRead(ctx, who, m.h.campaign.id)).all;
const undoArrival = async (ctx: ScenarioContext, m: Market, visit: string) =>
  ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'group_places', id: visit }, 'place.set') });

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak, at each step: the place made for the eye, the line that waits, and the line once it is open.
    says: "a line opened ahead at a place inside a town tells a player nothing while it waits, and once the group is in the town it is open on the GM's page, and only who goes to that place reads it",
    mirrors: mirrors('private.show_rows_ahead, private.places_opened_at'),
    async run(ctx) {
      const m = await onTheRoad(ctx);
      await ready(ctx, m, 'jars');
      for (const who of ['playerA', 'playerB'] as const) expect(leaksIn(await allOf(ctx, who, m), SECRETS), `it waits (${who}, ${ctx.side})`).toEqual([]);
      expect([await open(ctx, m.house), await waiting(ctx, m)], `the GM's eyes (${ctx.side})`).toEqual([[], ['jars']]);

      await moveOn(ctx, m.h, m.market, 1);
      expect([await open(ctx, m.house), await waiting(ctx, m)], `in the town (${ctx.side})`).toEqual([['jars'], []]);
      for (const who of ['playerA', 'playerB'] as const) expect(leaksIn(await allOf(ctx, who, m), SECRETS), `nobody is there (${who}, ${ctx.side})`).toEqual([]);

      await endTrip(ctx, m);
      await go(ctx, 'gm', m, [m.h.ash], HEALER);
      expect(leaksIn(await allOf(ctx, 'playerB', m), [JARS, 'straps']), `the one who goes there (${ctx.side})`).toEqual([JARS]);
      expect(leaksIn(await allOf(ctx, 'playerA', m), ['Jars', 'straps']), `the other (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: the Undo of the arrival, and a second arrival; a line shut before the arrival stays shut.
    says: 'the Undo of the arrival in the town takes the lines back and they wait again; a line shut before the arrival stays shut; an arrival at another place of the town opens them too',
    mirrors: mirrors('private.show_rows_ahead, private.take_rows_ahead_back'),
    async run(ctx) {
      const m = await onTheRoad(ctx);
      const smithy = await made(ctx, m, 'reed-smithy');
      await ready(ctx, m, 'jars');
      await ready(ctx, m, 'chair');
      await ctx.as('gm', unreadyBookRow, at(m, 'chair'));
      const { id } = await moveOn(ctx, m.h, m.market, 1);
      expect(await open(ctx, m.house), ctx.side).toEqual(['jars']);
      await undoArrival(ctx, m, id);
      expect([await open(ctx, m.house), await waiting(ctx, m)], `undone (${ctx.side})`).toEqual([[], ['jars']]);

      await moveOn(ctx, m.h, smithy, 1);
      expect([await open(ctx, m.house), await waiting(ctx, m)], `at the smithy, in the town (${ctx.side})`).toEqual([['jars'], []]);
    },
  },
  {
    // Purpose: what waits is one group's: another group's arrival opens nothing; a place outside the town stays shut at the
    // arrival in it, and a place the campaign does not have keeps its line waiting.
    says: "another group's arrival opens nothing of what waits for this one; a line at a place outside the town, or at one the campaign does not have yet, goes on waiting",
    mirrors: mirrors('private.show_rows_ahead, private.places_opened_at'),
    async run(ctx) {
      const m = await onTheRoad(ctx);
      const two = await apart(ctx, m.h);
      await ready(ctx, m, 'jars');
      await ready(ctx, m, 'anvil', { entryId: 'reed-smithy' });
      await ready(ctx, m, 'posts', { entryId: 'gate', group: two });
      await moveOn(ctx, m.h, m.market, two);
      expect([await open(ctx, m.house), await waiting(ctx, m)], `the other group (${ctx.side})`).toEqual([[], ['jars']]);
      await moveOn(ctx, m.h, m.market, 1);
      expect(await open(ctx, m.house, two), `open for everyone (${ctx.side})`).toEqual(['jars']);
      const rows = await ctx.stored('place_rows_ahead', { campaign_id: m.h.campaign.id });
      expect(rows.filter((r) => r.waiting).map((r) => r.row_id).sort(), `what still waits (${ctx.side})`).toEqual(['anvil', 'posts']);
    },
  },
  {
    // Purpose: too late. With the group in the town a tap from a page read ahead would wait for nothing, so it is refused;
    // and so is the Undo of a shut, which would leave a line waiting where the group is.
    says: 'with the group in the town, a line of a place inside it can no longer be made to wait, nor by the Undo of a shut eye',
    mirrors: mirrors('public.ready_place_row, private.place_row_ahead_rules'),
    async run(ctx) {
      const m = await onTheRoad(ctx);
      const chair = (await ready(ctx, m, 'chair'))!;
      await ctx.as('gm', unreadyBookRow, at(m, 'chair'));
      const shut = await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'place_rows_ahead', id: chair }, 'place.unreadyRow');
      await moveOn(ctx, m.h, m.market, 1);
      await expect(ready(ctx, m, 'jars'), ctx.side).rejects.toThrow('That group is there now. Go back to the Scene and tap the eye there.');
      await expect(ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: shut }), ctx.side).rejects.toThrow('That group has arrived there since.');
      expect(await open(ctx, m.house), `nothing opened (${ctx.side})`).toEqual([]);
      // SMITHY is the town's too, and has no row here: nothing of it is refused or opened by mistake.
      expect(await waiting(ctx, m), `nor waits (${SMITHY.name}, ${ctx.side})`).toEqual([]);
    },
  },
];
