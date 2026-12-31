// A hidden way shown with the line of the book that describes it (BT7, #2437; hard rule 5): the tap on the line's eye, as
// the GM's page makes it (src/app/lineWays.ts), and what every read of a player gives before it, after it and once the
// line is hidden again. The leak first. Every name is invented ("The Gull Tower").
import { expect } from 'vitest';
import { forgetCampaignSetting } from '../../app/campaignSetting.ts';
import { settleLineWays } from '../../app/lineWays.ts';
import { hideBookRow, showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { loadCampaignEntries } from '../../modules/library/campaignPacks.ts';
import { readEntries } from '../../modules/library/entryRead.ts';
import { loadWaysOn } from '../../modules/library/waysOn.ts';
import { inTheHall, PLACES_WITH_LOOKS, reveal, sent, type Entry, type Hall } from './gullTower.ts';
import { leaksIn, logRead, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = { rule: 'public.campaign_ways_on in supabase/migrations/20261226021627_doors_1955_updates_and_own_states.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' };

const text = (...blocks: Record<string, unknown>[]) => ({ gm: { text: { blocks } } });
/** The hall's and the cistern's words, each with a line on the hidden steps between the two. */
const PLACES = PLACES_WITH_LOOKS.map((place): Entry => {
  if (place.id === 'gt-hall') return { ...place, ...text({ id: 'nets', p: 'Nets hang on hooks.' }, { id: 'behind-nets', p: 'Cold air comes from a gap.' }) };
  if (place.id === 'gt-cistern') return { ...place, ...text({ id: 'wet-steps', p: 'Wet steps go up.' }) };
  return place;
});
const travel = [{ by: 'walk', name: 'Walk', value: 1, unit: 'turn' }];
const STEPS: Entry = { id: 'gt-steps', from: 'gt-hall', to: 'gt-cistern', type: 'secret', hidden: true, rows: { from: 'behind-nets', to: 'wet-steps' }, travel };
const HATCH: Entry = { id: 'gt-hatch', from: 'gt-hall', to: 'gt-cellar', type: 'secret', hidden: true, travel };
const PATH: Entry = { id: 'gt-path', from: 'gt-hall', to: 'gt-store', type: 'path', rows: { from: 'nets' }, travel };

/** What tells of the steps, or of the hatch that no line names: their ids and their lines', and the places they lead to. */
const STEPS_SECRETS = ['gt-steps', 'gt-cistern', 'Cistern', 'behind-nets', 'wet-steps', 'Cold air', 'Wet steps'];
const HATCH_SECRETS = ['gt-hatch', 'gt-cellar', 'Cellar'];

/** The tap on a line's eye: the line, then its ways. */
async function tapEye(ctx: ScenarioContext, t: Hall, rowId: string, shown: boolean) {
  const campaignId = t.campaign.id;
  await ctx.as('gm', shown ? showBookRow : hideBookRow, { campaignId, placeId: t.hall.id, group: 1, rowId });
  forgetCampaignSetting();
  expect(await ctx.read('gm', (db, user) => settleLineWays(db, user, { campaignId, packId: t.packId, entryId: 'gt-hall', rowId }, shown)), `the ways of ${rowId} (${ctx.side})`).toBe(true);
}

/** Every read a player's device has of the place, its ways, the pack and the log, and the stores behind them, as one text. */
async function everything(ctx: ScenarioContext, who: Who, t: Hall): Promise<string> {
  const campaign = t.campaign.id;
  const read = await ctx.read(who, async (db) => ({
    ways: await loadWaysOn(db, campaign),
    entries: await loadCampaignEntries(db, campaign, undefined, async () => {}),
    straight: await readEntries(db, { packIds: [t.packId], kinds: ['location', 'route'] }),
    raw: [(await db.rpc('scene_place_rows', { campaign })).data, (await db.rpc('campaign_ways_on', { campaign })).data, (await db.rpc('place_rules_for_players', { campaign })).data],
    stores: [
      (await db.from('way_reveals').select('*').eq('campaign_id', campaign)).data,
      (await db.from('place_row_shows').select('*').eq('campaign_id', campaign)).data,
      (await db.from('places').select('*').eq('campaign_id', campaign)).data,
    ],
  }));
  return readText(read) + (await logRead(ctx, who, campaign)).all;
}

const PLAYERS = ['playerA', 'playerB'] as const;

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak. Before the tap no read of a player tells of the way, its line or the place it leads to, also with
    // another line of the place shown; after it the way is in their list and the other hidden way is still nowhere; the
    // lines that a way names (`rows`) and the far end's line are sent at no time; hidden again, the way is gone from the list.
    says: 'a hidden way, its line and its place are in no player’s read until the GM taps the eye of its line, and the way goes with the line again; a way that no line names never shows',
    mirrors,
    async run(ctx) {
      const t = await inTheHall(ctx, [STEPS, HATCH, PATH], { places: PLACES });
      for (const who of PLAYERS) expect(leaksIn(await everything(ctx, who, t), [...STEPS_SECRETS, ...HATCH_SECRETS]), `before (${who}, ${ctx.side})`).toEqual([]);

      await tapEye(ctx, t, 'nets', true);
      expect(await sent(ctx, t), `a line with no hidden way (${ctx.side})`).toEqual(['gt-path']);
      for (const who of PLAYERS) expect(leaksIn(await everything(ctx, who, t), [...STEPS_SECRETS, ...HATCH_SECRETS]), `another line (${who}, ${ctx.side})`).toEqual([]);

      await tapEye(ctx, t, 'behind-nets', true);
      expect(await sent(ctx, t), `its line shown (${ctx.side})`).toEqual(['gt-path', 'gt-steps']);
      expect(leaksIn(await everything(ctx, 'playerA', t), ['Cold air']), `the line can be found once shown (${ctx.side})`).toEqual(['Cold air']);
      for (const who of PLAYERS) expect(leaksIn(await everything(ctx, who, t), [...HATCH_SECRETS, 'wet-steps', 'Wet steps', '"rows"']), `shown (${who}, ${ctx.side})`).toEqual([]);

      await tapEye(ctx, t, 'behind-nets', false);
      expect(await sent(ctx, t), `its line hidden again (${ctx.side})`).toEqual(['gt-path']);
      // No other way was ever shown.
      expect((await ctx.stored('way_reveals', { campaign_id: t.campaign.id })).every((r) => r.route_entry_id === 'gt-steps'), ctx.side).toBe(true);
    },
  },
  {
    // Purpose: Reveal on the map showed the way first. The line's eye then sends no second show, and hides it all the same.
    says: 'the eye of a line whose way is shown already leaves the way shown, and hides it with the line',
    mirrors,
    async run(ctx) {
      const t = await inTheHall(ctx, [STEPS, PATH], { places: PLACES });
      await reveal(ctx, t, 'gt-steps', true);
      const lines = async () => (await ctx.stored('events', { campaign_id: t.campaign.id, type: 'way.reveal' })).length;
      const before = await lines();
      await tapEye(ctx, t, 'behind-nets', true);
      expect(await lines(), `no second line in the log (${ctx.side})`).toBe(before);
      expect(await sent(ctx, t), `shown (${ctx.side})`).toEqual(['gt-path', 'gt-steps']);
      await tapEye(ctx, t, 'behind-nets', false);
      expect(await sent(ctx, t), `hidden (${ctx.side})`).toEqual(['gt-path']);
    },
  },
];
