// #2421 (docs/specs/town.md, twn-59, twn-73; the migration …_town_2421_weather.sql): what the shared scenarios
// (townWeather) and the table of cases (scene-2464-weather-day.test.ts) can't hold. A local database only; every name is
// invented.
//   Purpose:
//   1. Two people enter the weather of a town at the same moment: the first counts, the other is told so, and one row stands.
//   2. A device can't send its own result, start or number, and a player with no character in a town can't enter its weather.
//   3. A step the database would give twice by hand is refused by the table itself.
//   4. The hour of dawn is one: day_dawn, next_dawn and next_dawn_or_dusk agree, also on the day that keeps its own.
//   5. The Scene's part stays small in a long campaign.
//   6. The inner functions are nobody's to call.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { nextDawnSettings } from '../../src/testing/nextDawnCases.ts';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let campaignId: string;
let packId: string;
const HOUR = 3600;
const FIRST = "Someone entered the weather first. It's on the card now.";
const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Row[];

const enter = async (person: Person, roll: string, over: Row = {}) => {
  const args = { campaign: campaignId, expedition: null, period: 1, starts_at: 0, table_id: 'moth-sky', roll, ...over };
  const { data, error } = await tagged(person, 'weather.enter', crypto.randomUUID()).rpc('enter_weather', args as never);
  return { data: data as Row | null, error };
};
const standing = async () => must(await world.admin.from('weather_rolls').select('period, starts_at, result, expedition_id').eq('campaign_id', campaignId).eq('undone', false)) as Row[];

/** Player A's and Player B's characters in a town at noon of the first day; the newcomer has none. */
beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Moth Sky', created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player'), member(world.newcomer, 'player')]).select('user_id'));
  const pc = (name: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active' });
  must(await world.admin.from('actors').insert([pc('Wren', world.playerA), pc('Ash', world.playerB)]).select('id'));
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Moth sky', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, created_by: world.gm.id, option_choices: {}, priority: 1 }).select('id'));
  const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  must(await world.admin.from('library_entries').insert([
    entry('rulesSet', 'rules', { weather: { tables: { any: 'moth-sky' } } }),
    entry('table', 'moth-sky', { die: 'd6', rows: [{ min: 1, max: 3, result: 'Drizzle' }, { min: 4, max: 6, result: 'Low mist' }] }),
    entry('location', 'market', { settlement: { size: 'Village' } }),
  ]).select('id'));
  const town = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe', settlement: { size: 'Village' } }).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: town }).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
  expect((await world.gm.db.rpc('set_clock', { campaign: campaignId, to_seconds: 12 * HOUR })).error).toBeNull();
}, 120_000);

beforeEach(async () => {
  await world.admin.from('weather_rolls').delete().eq('campaign_id', campaignId);
  must(await world.admin.from('campaigns').update({ settings: {} }).eq('id', campaignId).select('id'));
});

afterAll(async () => {
  await world.admin.from('campaigns').delete().eq('id', campaignId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('entering the weather of a town', () => {
  it('two at the same moment: the first counts, and the other is told so', async () => {
    const { ended } = await holdWhile(
      `perform pg_advisory_xact_lock(hashtextextended('weather:${campaignId}', 0));`,
      "count(*) filter (where s.wait_event_type = 'Lock' and s.usename = 'authenticator') >= 2",
    );
    const answers = await Promise.all([enter(world.playerA, '1'), enter(world.playerB, '6')]);
    await ended;
    expect(answers.flatMap((a) => (a.error ? [a.error.message] : []))).toEqual([FIRST]);
    const [row, ...more] = await standing();
    expect(more).toEqual([]);
    expect(row).toMatchObject({ result: answers.find((a) => !a.error)!.data!.result, period: 1, starts_at: 6 * HOUR });
  }, 60_000);

  it("the result, the start and the number are the database's, whatever a device writes to the table", async () => {
    const lie = { campaign_id: campaignId, expedition_id: null, period: 1, starts_at: 999, table_id: 'moth-sky', roll: '1', result: 'Glorious sunshine', tags: ['sunny'] };
    const row = must(await world.playerA.db.from('weather_rolls').insert(lie).select().single());
    expect(row).toMatchObject({ result: 'Drizzle', tags: [], starts_at: 6 * HOUR, entered_by: world.playerA.id });
    expect((await world.playerB.db.from('weather_rolls').insert({ ...lie, period: 7 }).select()).error?.message).toBe("That isn't the weather that's due. Enter today's.");
    // Nor moves it to an expedition, or out of its day.
    expect((await world.gm.db.from('weather_rolls').update({ starts_at: 0 }).eq('id', row.id).select()).error?.message).toBe("That can't be changed.");
  });

  it('a player with no character in a town, and one outside the campaign, enter none', async () => {
    expect((await enter(world.newcomer, '1')).error?.message).toBe('The weather is entered while an expedition is under way.');
    expect((await enter(world.outsider, '1')).error).not.toBeNull();
    expect(await standing()).toEqual([]);
  });

  it("the table keeps one live row for a town's step, also past the rules of an entry", async () => {
    const row = { campaign_id: campaignId, period: 4, starts_at: 78 * HOUR, table_id: 'moth-sky', roll: '1' };
    must(await world.admin.from('weather_rolls').insert(row).select('id'));
    expect((await world.admin.from('weather_rolls').insert(row).select('id')).error?.code).toBe('23505');
  });
});

describe("the Scene's part", () => {
  // Purpose: a long campaign's Scene carries the weather near the clock alone, at the clock's own day and on both sides of
  // it, and still every step of the expedition that is out.
  it("holds the ten rows up to the clock and the five after it, and all of the open expedition's", async () => {
    const day = (n: number, over: Row = {}) => ({ campaign_id: campaignId, period: n, starts_at: n * 24 * HOUR - 18 * HOUR, table_id: 'moth-sky', roll: '1', ...over });
    must(await world.admin.from('weather_rolls').insert(Array.from({ length: 40 }, (_, i) => day(i + 1))).select('id'));
    const periods = async () => {
      const read = must(await world.playerA.db.rpc('scene_now_for_players', { campaign: campaignId })) as unknown as { parts: { weather_rolls: Row[] } };
      return read.parts.weather_rolls.map((w) => Number(w.period)).sort((a, b) => a - b);
    };
    const span = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
    try {
      expect((await world.gm.db.rpc('set_clock', { campaign: campaignId, to_seconds: 20 * 24 * HOUR - 12 * HOUR })).error).toBeNull();
      expect(await periods()).toEqual(span(11, 25));
      const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
      must(await world.admin.from('weather_rolls').insert([1000, 1001].map((n) => day(n, { expedition_id: trip }))).select('id'));
      expect(await periods()).toEqual([...span(11, 25), 1000, 1001]);
      must(await world.admin.from('expeditions').update({ ended_at: 20 * 24 * HOUR }).eq('id', trip).select('id'));
    } finally {
      await world.gm.db.rpc('set_clock', { campaign: campaignId, to_seconds: 12 * HOUR });
    }
  });
});

describe('one hour of dawn', () => {
  it('day_dawn and next_dawn answer the hours that count, and the one day that keeps its own', async () => {
    const at = [0, 5, 7, 8, 29, 31, 32, 54].map((h) => h * HOUR);
    const settings = nextDawnSettings({ dawn: 8, first: { day: 1, dawn: 6 } });
    for (const [set, day, next] of [
      [{}, 6, [6, 6, 30, 30, 30, 54, 54, 78]],
      [settings, 8, [8, 8, 8, 30, 30, 56, 56, 56]],
    ] as const) {
      must(await world.admin.from('campaigns').update({ settings: set }).eq('id', campaignId).select('id'));
      const said = sql(`select private.day_dawn('${campaignId}') as day, private.next_dawn('${campaignId}', t.at) as next, private.next_dawn_or_dusk('${campaignId}', t.at, 'dawn') as room
        from unnest(array[${at.join(', ')}]::bigint[]) with ordinality t(at, n) order by t.n`);
      expect(said.map((s) => Number(s.day) / HOUR)).toEqual(at.map(() => day));
      expect(said.map((s) => Number(s.next) / HOUR)).toEqual(next);
      expect(said.map((s) => s.room)).toEqual(said.map((s) => s.next));
    }
  });

  it('nobody calls the inner functions', () => {
    const open = sql(`select p.proname as name from pg_proc p where p.pronamespace = 'private'::regnamespace
      and p.proname in ('day_dawn', 'next_dawn', 'weather_now', 'weather_roll_rules')
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`);
    expect(open).toEqual([]);
  });
});
