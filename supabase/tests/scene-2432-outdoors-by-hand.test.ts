// Ticket #2432: the GM's own mark of a place, outdoors or indoors (supabase/migrations/
// 20270102000990_scene_2432_outdoors_by_hand.sql). The rules a player and a GM meet through the app are the shared
// scenarios' (src/testing/scenarios/outdoors.scenario.ts, run on this database by scenarios.test.ts); which mark wins is the
// one case table (src/testing/outdoorsCases.ts). Here: what only the real database can answer. A local stack or the TEST
// project; invented names.
//   Purpose:
//   1. A player, an outsider and somebody not signed in can't call public.mark_outdoors and can't read the new column, and
//      a call without an answer is refused; nobody can call private.outdoors_of_place, in its new form or its old one.
//   2. private.outdoors_of_place stands once, with its third argument optional, and only its owner may run it, though it was
//      dropped and made again; public.mark_outdoors is for the signed in alone.
//   3. A function that asks with two arguments still finds it: a player's read of the way, which the weather's step asks
//      too (scene-2438-outdoors.test.ts takes a roll of the weather by each case).
//   4. Two taps at once make one row; a tap ticks the campaign, so players' devices read again; a repeat writes no line.
//   5. The GM of another campaign can't take a mark back.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { markOutdoors } from '../../src/modules/expedition/exploration.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let elsewhere = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
const mark = async (person: Person, place: string, outdoors: boolean) => runCommand(registry, asDb(person), await userOf(person), markOutdoors, { place: { id: place, campaignId: world.campaignId }, outdoors });
const stored = async (table: string, match: Row) => must(await world.admin.from(table).select('*').match(match)) as Row[];
const placed = async (name: string) => must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name }).select('id').single()).id as string;

beforeAll(async () => {
  world = await buildWorld();
  // The outsider runs a campaign of their own: a GM, but not of this one.
  elsewhere = must(await world.admin.from('campaigns').insert({ name: 'The Salt Road', created_by: world.outsider.id }).select('id').single()).id as string;
  must(await world.admin.from('members').insert({ campaign_id: elsewhere, user_id: world.outsider.id, base_role: 'gm' }).select('id'));
}, 120_000);

afterAll(async () => {
  if (elsewhere) await world.admin.from('campaigns').delete().eq('id', elsewhere);
  await tearDownWorld(world);
}, 60_000);

describe("the GM's mark outdoors or indoors, in the database", () => {
  it('is set and read by the GM alone, and takes only outdoors or indoors', async () => {
    const place = await placed('The Long Weir');
    expect((await mark(world.gm, place, true)).ok).toBe(true);
    expect(must(await world.gm.db.from('exploration_choices').select('outdoors').eq('place_id', place))).toEqual([{ outdoors: true }]);
    for (const person of [world.playerA, world.outsider]) {
      expect((await person.db.rpc('mark_outdoors', { place, outdoors: false })).error?.code).toBe('42501');
      expect(must(await person.db.from('exploration_choices').select('outdoors').eq('place_id', place))).toEqual([]);
      expect((await person.db.from('exploration_choices').update({ outdoors: false }).eq('place_id', place).select('id')).data ?? []).toEqual([]);
    }
    expect((await world.gm.db.from('exploration_choices').update({ outdoors: false }).eq('place_id', place).select('id')).error?.code).toBe('42501');
    expect((await world.gm.db.rpc('mark_outdoors', { place, outdoors: null })).error?.message).toBe('Say whether the place is outdoors or indoors.');
    for (const person of [world.gm, world.playerA]) {
      for (const asked of [{ campaign: world.campaignId, place }, { campaign: world.campaignId, place, without: null }]) {
        expect((await person.db.rpc('outdoors_of_place', asked)).error).not.toBeNull();
      }
    }
    expect(await stored('exploration_choices', { place_id: place })).toMatchObject([{ outdoors: true, way: null, over_mark: false }]);
  });

  it('keeps its functions to those who had them, though one was dropped and made again', () => {
    const functions = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as fn, p.pronargdefaults as optional, has_function_privilege('authenticated', p.oid, 'EXECUTE') as signed_in, has_function_privilege('anon', p.oid, 'EXECUTE') as signed_out
         from pg_proc p where p.proname in ('mark_outdoors', 'outdoors_of_place') order by 1`,
      ),
    ) as { fn: string; optional: number; signed_in: boolean; signed_out: boolean }[];
    expect(functions).toEqual([
      { fn: 'mark_outdoors(place uuid, outdoors boolean)', optional: 0, signed_in: true, signed_out: false },
      { fn: 'outdoors_of_place(campaign uuid, place uuid, without uuid)', optional: 1, signed_in: false, signed_out: false },
    ]);
  }, 60_000);

  it('answers the read that asks with two arguments', async () => {
    const expedition = must(await world.admin.from('expeditions').insert({ campaign_id: world.campaignId, mode: 'dungeon' }).select('id').single()).id as string;
    const place = await placed('The Cold Ford');
    must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: expedition, group_number: 1, place_id: place }).select('id'));
    const read = async () => must(await world.playerA.db.rpc('group_exploration', { campaign: world.campaignId }));
    expect(await read()).toEqual([{ group_number: 1, way: null, outdoors: null }]);
    expect((await mark(world.gm, place, false)).ok).toBe(true);
    expect(await read()).toEqual([{ group_number: 1, way: null, outdoors: false }]);
    must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', expedition).select('id'));
  });

  it('makes one row of two taps at once, ticks the campaign, and writes no line for a repeat', async () => {
    const place = await placed('The ferry steps');
    const tick = async () => Number((must(await world.playerA.db.from('campaign_ticks').select('tick').eq('campaign_id', world.campaignId).is('user_id', null)) as { tick: number }[])[0]?.tick ?? 0);
    const before = await tick();
    const both = await Promise.all([mark(world.gm, place, true), mark(world.gm, place, true)]);
    expect(both.map((r) => r.ok)).toEqual([true, true]);
    const rows = await stored('exploration_choices', { place_id: place });
    expect(rows).toHaveLength(1);
    expect(await tick()).toBeGreaterThan(before);
    expect(await stored('events', { target_table: 'exploration_choices', target_id: String(rows[0]!.id) })).toMatchObject([{ type: 'exploration.outdoors' }]);
  });

  it("refuses another campaign's GM the Undo of a mark", async () => {
    const place = await placed('A reed hut');
    const made = await mark(world.gm, place, true);
    const [line] = await stored('events', { target_table: 'exploration_choices', target_id: made.ok ? String(made.value) : '' });
    for (const campaignId of [world.campaignId, elsewhere]) {
      expect((await runCommand(registry, asDb(world.outsider), await userOf(world.outsider), undoChange, { campaignId, eventId: String(line!.id), authorUserId: world.gm.id })).ok, campaignId).toBe(false);
    }
    expect(await stored('exploration_choices', { place_id: place })).toMatchObject([{ outdoors: true, undone: false }]);
  });
});
