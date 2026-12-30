// The eyes of a place's book text while the GM reads the place ahead (#2388; migration
// 20270102001445_scene_2388_eyes_ahead.sql). The rules a player and a GM meet through the app are the shared scenarios'
// (src/testing/scenarios/rowsAhead.scenario.ts, run on this database by scenarios.test.ts). Here: what only the real
// database can answer. A local stack or the TEST project; invented names.
//   Purpose:
//   1. Nobody writes the store directly, and a player reads none of it.
//   2. An open eye moves no group's signal, so no player's device is told that something changed at a place.
//   3. Undo from the log takes back a shut eye (it stands open again, the same record), then the open one (the record is
//      marked undone).
//   4. Two taps at once make one record.
//   5. An arrival and a tap at once: the row is shown, or the tap is refused; it never waits at a place the group is at.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { readyBookRow, unreadyBookRow } from '../../src/modules/expedition/rowsAhead.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let pack = '';
let mill = '';
let expedition = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;

async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), await userOf(person), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const eye = (rowId: string) => ({ campaignId: world.campaignId, packId: pack, entryId: 'eel-mill', group: 1, rowId });
const records = async () => must(await world.admin.from('place_rows_ahead').select('*').eq('campaign_id', world.campaignId)) as Row[];
const undoLatest = async (type: string) => {
  const line = must(await world.admin.from('events').select('id').eq('campaign_id', world.campaignId).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1))[0]!.id as string;
  return runCommand(registry, asDb(world.gm), await userOf(world.gm), undoChange, { campaignId: world.campaignId, eventId: line, authorUserId: world.gm.id });
};
const arrive = async () => must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: expedition, group_number: 1, place_id: mill }).select('id'));

beforeAll(async () => {
  world = await buildWorld();
  pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Eel Mill', kind: 'adventure' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  const blocks = [
    { id: 'arrive', p: 'Rain drums on a slate roof.' },
    { id: 'wheel', p: 'The wheel turns against the stream.' },
  ];
  must(await world.admin.from('library_entries').insert({ pack_id: pack, kind: 'location', pack_entry_id: 'eel-mill', name: 'The Eel Mill', data: { id: 'eel-mill', name: 'The Eel Mill', gm: { text: { blocks } } } }).select('id'));
  mill = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: 'The Eel Mill', pack_id: pack, pack_entry_id: 'eel-mill' }).select('id').single()).id as string;
  expedition = must(await world.admin.from('expeditions').insert({ campaign_id: world.campaignId, mode: 'dungeon' }).select('id').single()).id as string;
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

// The group nowhere, no eye open and nothing shown.
beforeEach(async () => {
  for (const table of ['place_rows_ahead', 'place_row_shows', 'group_places'] as const) must(await world.admin.from(table).delete().eq('campaign_id', world.campaignId).select('id'));
});

describe('the eyes of a place read ahead, in the database', () => {
  it('takes no direct write from a player or the GM, and shows a player no record', async () => {
    const id = await ok(world.gm, readyBookRow, eye('wheel'));
    const forged = { campaign_id: world.campaignId, pack_id: pack, pack_entry_id: 'eel-mill', group_number: 1, row_id: 'arrive' };
    for (const person of [world.gm, world.playerA, world.outsider]) {
      expect((await person.db.from('place_rows_ahead').insert(forged).select('id')).error).not.toBeNull();
      // A change finds no row it may take: the record below is still whole.
      expect((await person.db.from('place_rows_ahead').update({ waiting: false }).eq('id', id!).select('id')).data ?? []).toEqual([]);
      expect((await person.db.from('place_rows_ahead').delete().eq('id', id!).select('id')).data ?? []).toEqual([]);
    }
    for (const person of [world.playerA, world.playerB, world.outsider]) {
      expect(must(await person.db.from('place_rows_ahead').select('*'))).toEqual([]);
      expect(must(await person.db.rpc('place_rows_ready', { campaign: world.campaignId, pack, place_entry: 'eel-mill', party_group: 1 }))).toEqual([]);
    }
    expect(await records()).toMatchObject([{ id, row_id: 'wheel', waiting: true }]);
  });

  it("moves no group's signal when an eye opens or shuts", async () => {
    const ticks = async () => must(await world.admin.from('group_place_signals').select('group_number, tick').eq('campaign_id', world.campaignId).order('group_number'));
    const before = await ticks();
    await ok(world.gm, readyBookRow, eye('wheel'));
    await ok(world.gm, unreadyBookRow, eye('wheel'));
    expect(await ticks()).toEqual(before);
  });

  it('takes back a shut eye, then the open one, by Undo from the log', async () => {
    const id = await ok(world.gm, readyBookRow, eye('wheel'));
    await ok(world.gm, unreadyBookRow, eye('wheel'));
    expect(await records()).toMatchObject([{ id, waiting: false, undone: false }]);
    expect(await undoLatest('place.unreadyRow')).toMatchObject({ ok: true });
    expect(await records()).toMatchObject([{ id, waiting: true, undone: false }]);
    expect(await undoLatest('place.readyRow')).toMatchObject({ ok: true });
    expect(await records()).toMatchObject([{ id, undone: true }]);
  });

  it('makes one record of two taps at once', async () => {
    const both = await Promise.all([ok(world.gm, readyBookRow, eye('wheel')), ok(world.gm, readyBookRow, eye('wheel'))]);
    expect(both[0]).toBe(both[1]);
    expect(await records()).toHaveLength(1);
  });

  it('never leaves a row waiting where the group is, when a tap and the arrival come at once', async () => {
    const user = await userOf(world.gm);
    for (let i = 0; i < 6; i++) {
      for (const table of ['place_rows_ahead', 'place_row_shows', 'group_places'] as const) must(await world.admin.from(table).delete().eq('campaign_id', world.campaignId).select('id'));
      const [tap] = await Promise.all([runCommand(registry, asDb(world.gm), user, readyBookRow, eye('wheel')), arrive()]);
      const shown = must(await world.admin.from('place_row_shows').select('id').eq('campaign_id', world.campaignId).eq('shown', true)) as Row[];
      expect((await records()).filter((r) => r.waiting), `run ${i}`).toEqual([]);
      expect(shown.length, tap.ok ? 'shown' : tap.message).toBe(tap.ok ? 1 : 0);
    }
  });
});
