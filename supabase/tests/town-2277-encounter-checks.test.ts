// #2277 (docs/specs/town.md, TWN13, L13; the migration …_town_2277_encounter_checks.sql): what the shared scenario
// (townChecksHidden) can't hold: the signals that players' devices listen to, the rights on the new functions, and the
// rules sets that were stored before the migration. A local database only; every name is invented.
//   Purpose:
//   1. A town's check and its Undo, and the switch of a place's encounters, move no signal of a group and tell the campaign
//      that the clock moved, nothing more; a check of an ordinary place and the switch of resting tell more, as before,
//      and so does Start downtime with a town's check on record.
//   2. Only the GM's own page reads the rolls: a player who asks the function gets none, and nobody calls the triggers.
//   3. A rules set stored with its checks readable is filed again: the GM's half gets the whole, players keep the rest.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import migration from '../migrations/20270102001340_town_2277_encounter_checks.sql?raw';
import { tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let campaignId: string;
let packId: string;
let townId: string;

beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Moth Road', created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player')]).select('user_id'));
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Moth market', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, created_by: world.gm.id, option_choices: {}, priority: 1 }).select('id'));
  must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'location', pack_entry_id: 'market', name: 'Moth market', data: { id: 'market', name: 'Moth market' } }).select('id'));
  townId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth market', pack_id: packId, pack_entry_id: 'market', settlement: { size: 'Village' }, created_by: world.gm.id }).select('id').single()).id as string;
}, 60_000);
afterAll(async () => {
  if (world) await tearDownWorld(world);
});

const rolled = async (check_key: string): Promise<string> =>
  (must(await tagged(world.gm, 'check.record', crypto.randomUUID()).rpc('record_check', { campaign: campaignId, check_key, name: 'Lamps out', source: 'location', outcome: 'miss', modifiers: [], note: '', secret: true })) as unknown as Row).id as string;
const turned = async (which: 'encounters' | 'resting', value: boolean) =>
  must(await tagged(world.gm, 'region.switch', crypto.randomUUID()).rpc('set_place_rule_switch', { campaign: campaignId, pack: packId, entry_id: 'market', rule_id: which, which, value }));
const undoOf = async (target: string) => {
  const [line] = must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('target_id', target).order('seq', { ascending: false }).limit(1)) as Row[];
  expect((await tagged(world.gm, 'event.undo', crypto.randomUUID()).rpc('undo_request', { event_id: String(line!.id) })).error).toBeNull();
};

describe('1. what the players’ devices are told', () => {
  /** Whether each moved: the groups' signals, and what the campaign's own says beside "something happened". */
  const signals = async () => ({
    groups: must(await world.admin.from('group_place_signals').select('group_number, tick, updated_at').eq('campaign_id', campaignId).order('group_number')),
    campaign: must(await world.admin.from('campaign_ticks').select('place_at, rest_at').eq('campaign_id', campaignId).is('user_id', null)),
  });
  const moved = async (act: () => Promise<unknown>) => {
    const before = await signals();
    await act();
    const after = await signals();
    return { groups: JSON.stringify(after.groups) !== JSON.stringify(before.groups), campaign: JSON.stringify(after.campaign) !== JSON.stringify(before.campaign) };
  };
  const NOTHING = { groups: false, campaign: false };

  it('a roll of a town’s check and its Undo: nothing; a check of an ordinary place: the campaign’s signal, as before', async () => {
    let id = '';
    expect(await moved(async () => (id = await rolled(`town:${townId}:lamps-out`)))).toEqual(NOTHING);
    expect(await moved(() => undoOf(id))).toEqual(NOTHING);
    expect(await moved(() => rolled('check:mode:wander'))).toEqual({ groups: false, campaign: true });
  });
  // …_town_last_repairs.sql: Start downtime asks every hidden result to open; the town's stays shut and keeps nobody from the news.
  it('Start downtime with a roll of a town on record: the campaign’s signal, and the roll stays the GM’s', async () => {
    const id = await rolled(`town:${townId}:lamps-out`);
    must(await world.admin.from('campaigns').update({ mode: 'adventure' }).eq('id', campaignId).select('id'));
    expect(await moved(async () => expect((await tagged(world.gm, 'downtime.start', crypto.randomUUID()).rpc('start_downtime', { campaign: campaignId })).error).toBeNull())).toMatchObject({ campaign: true });
    expect(must(await world.admin.from('check_results').select('revealed').eq('id', id).single()).revealed).toBe(false);
    await undoOf(id);
  });
  it('the switch of encounters, off and on: nothing; the switch of resting: both signals, as before', async () => {
    expect(await moved(() => turned('encounters', false))).toEqual(NOTHING);
    expect(await moved(() => turned('encounters', true))).toEqual(NOTHING);
    expect(await moved(() => turned('resting', false))).toEqual({ groups: true, campaign: true });
  });
});

describe('2. who reads the rolls', () => {
  it('the GM’s page has the rolls that stand, and a player’s read of it is refused', async () => {
    await rolled(`town:${townId}:lamps:out`);
    const of = async (person: Person) => (await (person.db.rpc as (name: string, args: object) => PromiseLike<{ data: unknown }>)('scene_for_gm', { campaign: campaignId })).data as { refused?: boolean; parts?: { town: { encounters: Row[] } } };
    expect((await of(world.gm)).parts!.town.encounters).toEqual([{ town_id: townId, check_id: 'lamps:out', at_seconds: 0 }]);
    expect(await of(world.playerA)).toMatchObject({ refused: true });
  });
  it('no person’s device may call the triggers, and nobody signed out any of the new functions', () => {
    const may = (role: string, fn: string) => (JSON.parse(runSql(sqlTarget(), `select has_function_privilege('${role}', '${fn}', 'execute') as may`)) as { may: boolean }[])[0]!.may;
    for (const fn of ['private.town_check_stays_gm()', 'private.encounters_switch_quiet()']) expect(may('authenticated', fn), fn).toBe(false);
    for (const fn of ['private.gm_scene_town_encounters(uuid)', 'private.between_adventures_for_players(jsonb)']) expect(may('anon', fn), fn).toBe(false);
  }, 60_000);
});

describe('3. the rules sets stored before', () => {
  it('the checks leave the readable half, on the section and in an override; the GM’s half has the whole; the rest stays', async () => {
    const section = { coinChanging: true, checks: [{ id: 'lamps-out', name: 'Lamps out' }] };
    const data = { id: 'rules', name: 'rules', betweenAdventures: section, byOption: { 'late=on': { betweenAdventures: section, rounding: 'up' } } };
    const id = must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'rulesSet', pack_entry_id: 'rules', name: 'rules', data: { id: 'rules', name: 'rules' } }).select('id').single()).id as string;
    // As it was stored before: all of it readable, and no hidden half. Then the migration's own step, and only it.
    const step = migration.slice(migration.indexOf('create temporary table town_checks_refile'), migration.indexOf('drop table town_checks_refile;') + 'drop table town_checks_refile;'.length);
    const old = `alter table public.library_entries disable trigger split_hidden_fields; update public.library_entries set data = '${JSON.stringify(data)}'::jsonb where id = '${id}'; set constraints all immediate; alter table public.library_entries enable trigger split_hidden_fields;`;
    runSql(sqlTarget(), `do $refile$ begin ${old}\n${step}\nend; $refile$`);
    const rest = { coinChanging: true };
    expect(must(await world.admin.from('library_entries').select('data').eq('id', id).single()).data).toEqual({ ...data, betweenAdventures: rest, byOption: { 'late=on': { betweenAdventures: rest, rounding: 'up' } } });
    expect(must(await world.admin.from('library_entry_secrets').select('data').eq('id', id).single()).data).toEqual({ betweenAdventures: section, byOption: data.byOption });
  }, 60_000);
});
