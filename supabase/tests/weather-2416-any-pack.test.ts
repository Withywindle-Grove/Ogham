// Ticket #2416: the weather is found in any pack in force, and the database allows a player's roll exactly where the app
// asks for it (supabase/migrations/20270102000260_scene_2416_weather_any_pack.sql). TEST project or a local stack only;
// invented content.
//   Purpose: each case of the one list (src/testing/joinedWeatherCases.ts) is asked of both: the app reads the campaign as
//   Player A's device does, and Player A then enters the weather the app has due. The database puts it at the same step and
//   start; where the app has none, it refuses the roll. A case with a way of exploring stands Player A's group at a place
//   explored so, and both read that way from the database.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadCampaignSetting } from '../../src/app/campaignSetting.ts';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { firstWay, loadGroupWays } from '../../src/modules/expedition/exploration.ts';
import { enterWeather } from '../../src/modules/expedition/weatherPlay.ts';
import { settledChoices } from '../../src/modules/library/settingInPlay.ts';
import { dueInDays, JOINED_WEATHER_AT, JOINED_WEATHER_CASES, JOINED_WEATHER_TABLES, joinedWeatherDue, type JoinedWeatherCase } from '../../src/testing/joinedWeatherCases.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const made: string[] = [];
const NOT_ROLLED = "The weather isn't rolled on this expedition.";

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  for (const id of made) await world.admin.from('packs').delete().eq('id', id);
  await tearDownWorld(world);
}, 60_000);

async function makePack({ rules, option }: JoinedWeatherCase['packs'][number], withTables: boolean): Promise<string> {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: String(rules.name ?? rules.id) }).select('id').single()).id as string;
  made.push(id);
  const row = (kind: string, entry: string, data: Record<string, unknown>) => ({ pack_id: id, kind, pack_entry_id: entry, name: entry, data: { id: entry, name: entry, ...data } });
  must(
    await world.admin
      .from('library_entries')
      .insert([
        row('rulesSet', String(rules.id), rules),
        ...(option ? [row('option', 'weather-effects', { default: option, choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] })] : []),
        ...(withTables ? JOINED_WEATHER_TABLES.map((table) => row('table', table, { die: 'd6', rows: [{ min: 1, max: 6, result: `Drizzle by ${table}` }] })) : []),
      ])
      .select('id'),
  );
  return id;
}

/** The case's campaign, an expedition three days old, Player A's character in the party, at a place where the case says so. */
async function tripOf({ packs, mode, way }: JoinedWeatherCase) {
  const ids: string[] = [];
  for (const [i, pack] of packs.entries()) ids.push(await makePack(pack, i === 0));
  const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Reach Road', created_by: world.gm.id, settings: { weatherRolledBy: 'players' } }).select('id').single()).id as string;
  const user = (person: { id: string }, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([user(world.gm, 'gm'), user(world.playerA, 'player')]).select());
  must(await world.admin.from('campaign_packs').insert(packs.map((p, i) => ({ campaign_id: campaignId, pack_id: ids[i]!, option_choices: p.choices ?? {}, priority: i + 1 }))).select());
  must(await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name: 'Wren', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', hp_current: 6, hp_max: 6 }).select('id'));
  const expeditionId = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode }).select('id').single()).id as string;
  if (way) {
    const place = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'The Reed Gate' }).select('id').single()).id as string;
    must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: expeditionId, group_number: 1, place_id: place }).select('id'));
    must(await world.gm.db.rpc('choose_exploration', { place, way }));
  }
  expect((await world.gm.db.rpc('set_clock', { campaign: campaignId, to_seconds: JOINED_WEATHER_AT })).error).toBeNull();
  return { campaignId, expeditionId };
}

describe('the app and the database join the weather of the packs the same way', () => {
  it.each(JOINED_WEATHER_CASES)('$name', async (c) => {
    const { campaignId, expeditionId } = await tripOf(c);
    const db = world.playerA.db as unknown as Db;
    const setting = (await loadCampaignSetting(db, world.playerA.id, campaignId))!;
    const way = firstWay(await loadGroupWays(db, campaignId));
    expect(way).toBe(c.way ?? null);
    const due = joinedWeatherDue({ ...c, way: way ?? undefined }, setting.rulesSets, settledChoices(setting));
    expect(dueInDays(due)).toEqual(c.due);
    const entry = { campaignId, expeditionId, period: due?.period ?? 0, startsAt: 0, tableId: due?.tableId ?? 'thaw-sky', roll: '2', rolledBy: 'players' as const };
    const done = await runCommand(registry, db, (await loadCurrentUser(db)) as CurrentUser, enterWeather, entry);
    expect(done.ok ? { startsAt: done.value.startsAt, result: done.value.result } : done.message).toEqual(due ? { startsAt: due.startsAt, result: `Drizzle by ${due.tableId}` } : NOT_ROLLED);
  });
});
