// Ticket #2464: a new day of weather starts at dawn, also on the road (supabase/migrations/
// 20270102000960_scene_2464_weather_day_at_dawn.sql). TEST project or a local stack only; invented content.
//   Purpose: each case of the one list (src/testing/weatherDayCases.ts) is asked of the database as the app's own reader
//   answers it: a player who enters the weather that the app has due gets a row at the same step and start, and one who
//   enters the step after it is refused.
//   Purpose: rows from before this rule keep their day, and the clock back over a dawn finds that day's weather again.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { enterWeather } from '../../src/modules/expedition/weatherPlay.ts';
import { nextDawnSettings } from '../../src/testing/nextDawnCases.ts';
import { HOUR, TOWN_WEATHER_CASES, WEATHER_DAY_CASES, weatherDayDue, weatherDayRules, type TownWeatherCase, type WeatherDayCase } from '../../src/testing/weatherDayCases.ts';
import { weatherOfTrip } from '../../src/testing/weatherOfTrip.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
let player: CurrentUser;
const registry = createAppRegistry();
const made: string[] = [];
const NOT_DUE = "That isn't the weather that's due. Enter today's.";

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  for (const id of made) await world.admin.from('packs').delete().eq('id', id);
  await tearDownWorld(world);
}, 60_000);

/** The case's campaign, on no expedition. */
async function campaignOf(c: TownWeatherCase) {
  const packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Fell rules' }).select('id').single()).id as string;
  made.push(packId);
  const row = (kind: string, id: string, data: Record<string, unknown>) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  must(await world.admin.from('library_entries').insert([row('rulesSet', 'fell', weatherDayRules(c)), row('table', 'fell-sky', { die: 'd6', rows: [{ min: 1, max: 6, result: 'Drizzle' }] })]).select('id'));
  const settings = { weatherRolledBy: 'players', ...nextDawnSettings(c) };
  const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Fell Road', created_by: world.gm.id, settings }).select('id').single()).id as string;
  must(await world.admin.from('members').insert([{ campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' }, { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' }]).select());
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, option_choices: {}, priority: 1 }).select());
  const clockTo = async (hour: number) => expect((await world.gm.db.rpc('set_clock', { campaign: campaignId, to_seconds: hour * HOUR })).error).toBeNull();
  return { campaignId, clockTo };
}

/** The same, with an expedition that left at the case's hour. */
async function tripOf(c: WeatherDayCase) {
  const { campaignId, clockTo } = await campaignOf(c);
  await clockTo(c.left);
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'trudge' }).select('id, started_at').single());
  expect(trip.started_at, 'the expedition starts at the clock').toBe(c.left * HOUR);
  const db = world.playerA.db as unknown as Db;
  player = (await loadCurrentUser(db)) as CurrentUser;
  // The device sends 0 as the start: the row's start is the database's own.
  const enter = (period: number) => runCommand(registry, db, player, enterWeather, { campaignId, expeditionId: trip.id as string, period, startsAt: 0, tableId: 'fell-sky', roll: '2', rolledBy: 'players' });
  return { campaignId, expeditionId: trip.id as string, clockTo, enter, db };
}

/** The GM enters the weather in a town, with no expedition (#2421). */
async function townOf(c: TownWeatherCase) {
  const { campaignId, clockTo } = await campaignOf(c);
  const db = world.gm.db as unknown as Db;
  const gm = (await loadCurrentUser(db)) as CurrentUser;
  const enter = (period: number) => runCommand(registry, db, gm, enterWeather, { campaignId, expeditionId: null, period, startsAt: 0, tableId: 'fell-sky', roll: '2', rolledBy: 'players' });
  return { clockTo, enter };
}

const EVERY_CASE: (WeatherDayCase | TownWeatherCase)[] = [...WEATHER_DAY_CASES, ...TOWN_WEATHER_CASES.map((c) => ({ ...c, name: `in a town: ${c.name}` }))];
describe('the app and the database start a day of weather at the same moment', () => {
  it.each(EVERY_CASE)('$name', async (c) => {
    const { clockTo, enter } = 'left' in c ? await tripOf(c) : await townOf(c);
    const entered = new Map<number, number>();
    for (const { hour, period, began } of c.at) {
      await clockTo(hour);
      expect(weatherDayDue(c, hour), `the app at ${hour}`).toEqual({ period, began });
      const next = await enter(period + 1);
      expect(next.ok ? 'entered' : next.message, `the next step at ${hour}`).toBe(NOT_DUE);
      if (entered.has(period)) continue;
      const done = await enter(period);
      expect(done.ok ? [done.value.period, done.value.startsAt / HOUR] : done.message, `the database at ${hour}`).toEqual([period, began]);
      entered.set(period, began);
    }
  });
});

describe('weather that is there already', () => {
  // Purpose: rolls made under the old rule began a whole number of days after the start. Each keeps its number and its
  // day; the day the clock is in has one weather, and a second is refused.
  it('an open expedition keeps its old rows, one for each day', async () => {
    const { campaignId, expeditionId, clockTo, enter, db } = await tripOf({ name: 'old rows', left: 14, at: [] });
    const old = [0, 1].map((period) => ({ campaign_id: campaignId, expedition_id: expeditionId, period, starts_at: (14 + period * 24) * HOUR, table_id: 'fell-sky', roll: String(period + 1) }));
    must(await world.admin.from('weather_rolls').insert(old).select('id'));
    await clockTo(40);
    const again = await enter(1);
    expect(again.ok ? 'entered' : again.message).toBe("Someone entered the weather first. It's on the card now.");
    await clockTo(54);
    expect((await enter(2)).ok).toBe(true);
    const rows = must(await world.admin.from('weather_rolls').select('period, starts_at').eq('expedition_id', expeditionId).eq('undone', false).order('period'));
    expect(rows).toEqual([{ period: 0, starts_at: 14 * HOUR }, { period: 1, starts_at: 38 * HOUR }, { period: 2, starts_at: 54 * HOUR }]);
    expect((await weatherOfTrip(db, expeditionId, 1))?.roll).toBe('2');
  });

  // Purpose: the clock goes back over a dawn and forward again: each day's own weather is found, and neither is asked again.
  it('the clock back over a dawn and forward again asks for nothing twice', async () => {
    const c: WeatherDayCase = { name: 'back and forward', left: 14, at: [] };
    const { expeditionId, clockTo, enter, db } = await tripOf(c);
    expect((await enter(0)).ok).toBe(true);
    await clockTo(31);
    expect((await enter(1)).ok).toBe(true);
    for (const hour of [29, 31]) {
      await clockTo(hour);
      const { period } = weatherDayDue(c, hour)!;
      expect(await weatherOfTrip(db, expeditionId, period), `the weather at ${hour}`).toMatchObject({ period });
      const again = await enter(period);
      expect(again.ok ? 'entered' : again.message, `asked again at ${hour}`).toBe("Someone entered the weather first. It's on the card now.");
    }
  });
});
