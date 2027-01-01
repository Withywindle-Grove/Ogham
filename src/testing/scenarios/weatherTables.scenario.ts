// Which weather table a roll came from (hard rule 5; weather rolls, a small repair): a player's device holds a table's id
// and its die only where the setting rules that it reads name the table. Everyone reads the weather's words. The rows
// stored before the repair: supabase/tests/weather-rolls-small-repair.test.ts. Every name is invented.
import { expect } from 'vitest';
import { startExpedition } from '../../modules/expedition/play.ts';
import { readTable } from '../../modules/expedition/tables.ts';
import { correctWeather, enterWeather, loadWeather, loadWeatherDie } from '../../modules/expedition/weatherPlay.ts';
import { withItsTable } from '../../modules/expedition/weatherSheet.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, newestLine, readText, type Scenario } from './scenario.ts';

const mirrors = {
  rule: 'private.weather_table_told and public.weather_die (supabase/migrations/20270102001540_weather_rolls_small_repair.sql)',
  test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/hidden-canary.test.ts',
};
const OPEN = { id: 'reed-sky', name: 'Reed sky', die: 'd6', rows: [{ roll: '1-3', result: 'Drizzle' }, { roll: '4-6', result: 'Low mist' }] };
const KEPT = { id: 'barrow-sky', name: 'Barrow sky', die: 'd8', rows: [{ roll: '1-4', result: 'Black rain' }, { roll: '5-8', result: 'Ash on the wind' }] };
/** The first step of the clock: it ends at the first dawn. */
const UNTIL_DAWN = { from: 0, endsAt: 6 * 3600 };
const walk = { id: 'reed-walk', name: 'Reed walk', step: { value: 1, unit: 'day' }, checks: [], procedure: [] };

export const scenarios: Scenario[] = [
  {
    says: "a weather rolled on a table that only the kept part of the rules names: everyone reads its words, and no player's device holds the table's id or its die, not after a change or an Undo either; the GM's sheet still finds the table",
    mirrors,
    async run(ctx) {
      const campaign = await ctx.build.campaign();
      const campaignId = campaign.id;
      await ctx.build.character(campaign, { owner: 'playerA' });
      const read = readPackJson(
        JSON.stringify({
          format: 'tabletop-pack',
          formatVersion: 4,
          meta: { id: 'reed-skies', name: 'Reed skies', version: '1.0.0', kind: 'setting' },
          rulesSets: [
            { id: 'reed-rules', name: 'Reed rules', weather: { tables: { any: 'reed-sky' } }, exploration: { modes: [walk] } },
            { id: 'barrow-rules', name: 'Barrow rules', gmOnly: ['weather'], weather: { tables: { winter: 'barrow-sky' } } },
          ],
          tables: [OPEN, KEPT],
        }),
      );
      if (!read.ok) throw new Error(read.message);
      await ctx.as('gm', attachPack, { campaignId, packId: await ctx.as('gm', importPack, { pack: read.pack }) });
      const trip = await ctx.as('gm', startExpedition, { campaignId, mode: 'reed-walk' });
      const entry = { campaignId, expeditionId: trip.id, period: 0, startsAt: 0, tableId: 'barrow-sky', roll: '2', rolledBy: 'players' } as const;
      const told = async (at: string) => {
        for (const who of ['playerA', 'playerB'] as const) {
          const rows = await ctx.read(who, async (db) => (await db.from('weather_rolls').select('*').eq('campaign_id', campaignId)).data);
          const lines = await ctx.read(who, async (db) => (await db.from('events').select('*').eq('campaign_id', campaignId)).data);
          expect(rows, `${at} (${ctx.side})`).toHaveLength(1);
          expect(readText(lines), `${at} (${ctx.side})`).toContain('weather_rolls');
          const scenes = [];
          for (const name of ['scene_now_for_players', 'scene_for_players']) scenes.push(await ctx.read(who, async (db) => (await db.rpc(name as 'scene_for_players', { campaign: campaignId })).data));
          for (const scene of scenes as unknown as { parts: { weather_rolls: Row[] } }[]) expect(scene.parts.weather_rolls, `${at} (${ctx.side})`).toHaveLength(1);
          expect(leaksIn(readText([rows, lines, scenes]), ['barrow-sky', 'Ash on the wind']), `${who}, ${at} (${ctx.side})`).toEqual([]);
          expect(await ctx.read(who, (db) => loadWeatherDie(db, campaignId, 'barrow-sky')), `${at} (${ctx.side})`).toBeNull();
          expect(await ctx.read(who, (db) => loadWeatherDie(db, campaignId, 'reed-sky')), `${at} (${ctx.side})`).toBe('d6');
        }
        expect(await ctx.read('gm', (db) => loadWeatherDie(db, campaignId, 'barrow-sky')), ctx.side).toBe('d8');
      };
      const byPlayer = await ctx.read('playerA', (db) => enterWeather.run(db, { id: ctx.who('playerA').userId } as never, entry));
      expect(byPlayer, ctx.side).toMatchObject({ ok: false, message: "That isn't one of the setting's weather tables." });
      const made = await ctx.as('gm', enterWeather, entry);
      expect([made.tableId, made.roll, made.result], ctx.side).toEqual(['-', '2', 'Black rain']);
      expect((await ctx.read('playerA', (db) => loadWeather(db, campaignId, UNTIL_DAWN)))?.result, ctx.side).toBe('Black rain');
      await told('entered');
      // The GM's sheet: the first of today's tables on which that roll has those words.
      const tables = new Map([OPEN, KEPT].map((t) => [t.id, readTable(t.id, t.name, t)!]));
      expect(withItsTable(made, ['reed-sky', 'barrow-sky'], tables).tableId, ctx.side).toBe('barrow-sky');
      // To a table that everybody's rules name, and back by an Undo of the change.
      const open = await ctx.as('gm', correctWeather, { campaignId, weather: made, tableId: 'reed-sky', roll: '4' });
      expect([open.tableId, open.result], ctx.side).toEqual(['reed-sky', 'Low mist']);
      await told('changed');
      await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'weather_rolls', id: made.id }, 'weather.correct') });
      const back = (await ctx.read('gm', (db) => loadWeather(db, campaignId, UNTIL_DAWN)))!;
      expect([back.tableId, back.roll, back.result], ctx.side).toEqual(['-', '2', 'Black rain']);
      await told('undone');
      const again = await ctx.as('gm', correctWeather, { campaignId, weather: back, tableId: 'barrow-sky', roll: '1' });
      expect([again.tableId, again.roll], ctx.side).toEqual(['-', '1']);
      await told('changed again');
    },
  },
];
