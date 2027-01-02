// The icon of a weather (#2459; std-29; hard rule 5): the rolled row's own, kept on the roll, else a tag's, else the cloud.
// The cases: src/testing/weatherIconCases.ts. The weather table is the GM's: a player's device gets the rolled row's icon
// and nothing else of the table. The pack is imported by the GM through the app; every name is invented.
import { expect } from 'vitest';
import { startExpedition } from '../../modules/expedition/play.ts';
import { readWeather } from '../../modules/expedition/modes.ts';
import { correctWeather, enterWeather, loadWeather, weatherIconOf, weatherTagLines } from '../../modules/expedition/weatherPlay.ts';
import { attachPack, loadCampaignRules } from '../../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { WEATHER_ICON_CASES, WEATHER_ICON_TAGS } from '../weatherIconCases.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = {
  rule: 'private.weather_reading and private.weather_roll_rules (supabase/migrations/20270102000980_scene_2459_weather_icon.sql)',
  test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/scene-2459-weather-icon.test.ts',
};
const KNOWN = readWeather({ tables: {}, tags: WEATHER_ICON_TAGS })!.tags;
/** The clock's first step of weather. */
const UNTIL_DAWN = { from: 0, endsAt: 6 * 3600 };

function skyPack(rows: Row[]) {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { id: 'reed-skies', name: 'Reed skies', version: '1.0.0', kind: 'setting' },
      rulesSets: [
        {
          id: 'reed-rules',
          name: 'Reed rules',
          weather: { tables: { any: 'reed-sky' }, tags: WEATHER_ICON_TAGS },
          exploration: { modes: [{ id: 'reed-walk', name: 'Reed walk', step: { value: 1, unit: 'day' }, checks: [], procedure: [] }] },
        },
      ],
      tables: [{ id: 'reed-sky', name: 'Reed sky', die: 'd20', uses: ['world.weather'], rows }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** An expedition of a campaign on that table, with Player A's character in the party. */
async function underTheSky(ctx: ScenarioContext, rows: Row[]) {
  const campaign = await ctx.build.campaign();
  await ctx.build.character(campaign, { owner: 'playerA' });
  const packId = await ctx.as('gm', importPack, { pack: skyPack(rows) });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const trip = await ctx.as('gm', startExpedition, { campaignId: campaign.id, mode: 'reed-walk' });
  /** The weather as Player A's device reads it, and the icon it shows. */
  const seen = async () => {
    const weather = await ctx.read('playerA', (db) => loadWeather(db, campaign.id, UNTIL_DAWN));
    if (!weather) throw new Error(`no weather is read (${ctx.side})`);
    return { weather, shows: weatherIconOf(weather, KNOWN) };
  };
  const enter = (roll: string) => ctx.as('playerA', enterWeather, { campaignId: campaign.id, expeditionId: trip.id, period: 0, startsAt: 0, tableId: 'reed-sky', roll, rolledBy: 'players' });
  const change = async (roll: string) => ctx.as('gm', correctWeather, { campaignId: campaign.id, weather: (await seen()).weather, tableId: 'reed-sky', roll });
  const undo = async (who: 'gm' | 'playerA', type: string, id: string) => ctx.undo(who, { campaignId: campaign.id, eventId: await newestLine(ctx, { campaignId: campaign.id, table: 'weather_rolls', id }, type) });
  return { campaign, packId, trip, seen, enter, change, undo };
}

export const scenarios: Scenario[] = [
  {
    says: "a weather shows its row's own icon, else the first of its tags' icons, else none; any word the app does not know is none; a weather with no effect has its icon and no effect line",
    mirrors,
    async run(ctx) {
      const f = await underTheSky(ctx, WEATHER_ICON_CASES.map(({ row }, i) => ({ roll: i + 1, ...row })));
      const entered = await f.enter('1');
      expect(entered.icon, `the entry's own answer (${ctx.side})`).toBe('clear');
      for (const [i, { what, kept, shows, row }] of WEATHER_ICON_CASES.entries()) {
        if (i > 0) expect((await f.change(String(i + 1))).icon, `${what}: the change's own answer (${ctx.side})`).toBe(kept);
        const { weather, shows: shown } = await f.seen();
        expect([weather.result, weather.icon, shown], `${what} (${ctx.side})`).toEqual([row.result, kept, shows]);
        if (!row.tags) expect(weatherTagLines(weather.tags, KNOWN), `${what}: no effect line (${ctx.side})`).toEqual([]);
      }
    },
  },
  {
    says: "Change weather takes the new row's icon and Undo brings the earlier one back; the player who entered it undoes the entry as before",
    mirrors,
    async run(ctx) {
      const f = await underTheSky(ctx, [{ roll: 1, result: 'Open sky', icon: 'clear' }, { roll: 2, result: 'Thunder', icon: 'storm' }, { roll: 3, result: 'Dull' }]);
      const { id } = await f.enter('1');
      for (const [roll, icon] of [['2', 'storm'], ['3', null]] as const) {
        await f.change(roll);
        expect((await f.seen()).weather.icon, `changed to ${roll} (${ctx.side})`).toBe(icon);
        await f.undo('gm', 'weather.correct', id);
        expect((await f.seen()).weather, `undone (${ctx.side})`).toMatchObject({ result: 'Open sky', icon: 'clear' });
      }
      const other = await underTheSky(ctx, [{ roll: 1, result: 'Open sky', icon: 'clear' }]);
      const entry = await other.enter('1');
      await other.undo('playerA', 'weather.enter', entry.id);
      expect(await ctx.read('gm', (db) => loadWeather(db, other.campaign.id, UNTIL_DAWN)), `the entry undone (${ctx.side})`).toBeNull();
    },
  },
  {
    says: "a roll whose row named no icon keeps none when an Update gives the row one, as a roll from before the field does, and shows its tag's",
    mirrors,
    async run(ctx) {
      const f = await underTheSky(ctx, [{ roll: 1, result: 'Wet gusts', tags: ['gale'] }]);
      await f.enter('1');
      await ctx.as('gm', updatePack, { packId: f.packId, ownerUserId: ctx.who('gm').userId, pack: skyPack([{ roll: 1, result: 'Wet gusts', tags: ['gale'], icon: 'storm' }]) });
      expect(await f.seen(), ctx.side).toMatchObject({ weather: { icon: null }, shows: 'wind' });
    },
  },
  {
    says: "a player's device gets the rolled row's icon and nothing else of the weather table",
    mirrors,
    async run(ctx) {
      const f = await underTheSky(ctx, [{ roll: 1, result: 'Open sky', icon: 'clear' }, { roll: 2, result: 'Ash falls', icon: 'heat' }]);
      await f.enter('1');
      const sent = await ctx.read('playerA', async (db) => ({
        scene: (await db.rpc('scene_for_players', { campaign: f.campaign.id })).data,
        rolls: (await db.from('weather_rolls').select('*').eq('campaign_id', f.campaign.id)).data,
        rules: await loadCampaignRules(db, f.campaign.id, []),
      }));
      const parts = (sent.scene as { parts: { weather_rolls: Row[] } }).parts;
      expect(parts.weather_rolls.map((w) => [w.result, w.icon]), `the Scene's one read (${ctx.side})`).toEqual([['Open sky', 'clear']]);
      expect((sent.rolls ?? []).map((w) => (w as Row).icon), `the roll (${ctx.side})`).toEqual(['clear']);
      const all = readText(sent) + (await logRead(ctx, 'playerA', f.campaign.id)).all;
      expect(leaksIn(all, ['Ash falls', '"heat"']), ctx.side).toEqual([]);
    },
  },
];
