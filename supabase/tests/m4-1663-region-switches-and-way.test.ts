// M4 of the Scene build (#1663; migration 20261223113000_m4_1663_region_switches_and_way.sql): the GM's way of exploring
// for a place, the Region's two switches, and what players read of them. The rules a player and a GM meet through the app
// are the shared scenarios' (src/testing/scenarios/exploration.scenario.ts, run on this database by scenarios.test.ts).
// Here: what only the real database can answer. A local stack or the TEST project; invented names.
//   Purpose:
//   1. Nobody writes the choices directly, not even the GM; a player, an outsider and the GM of another campaign see no
//      row and can't choose; the inner functions answer nobody signed in; someone not signed in reads nothing.
//   2. The GM of another campaign can't undo a choice, from the app or with a direct change.
//   3. Two choices at once make one record; a choice ticks the campaign, so players' devices read the way again.
//   4. A Region's switch names itself, and is refused on anything else; it writes no line and no row when refused.
//   5. The names of the places visited leave out an undone expedition's, and keep an ended one's; a place once visited
//      twice comes once.
//   6. The way is read from the whole entry, a part the pack keeps for the GM too, and nothing of that part reaches the
//      player.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { chooseExploration, loadGroupWays, loadVisitedPlaces } from '../../src/modules/expedition/exploration.ts';
import { setRegionSwitch } from '../../src/modules/expedition/placeRules.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let pack = '';
let elsewhere = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
const run = async <I, T, O>(person: Person, command: Command<I, T, O>, input: I) => runCommand(registry, asDb(person), await userOf(person), command, input);
async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await run(person, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const stored = async (table: string, match: Row) => must(await world.admin.from(table).select('*').match(match)) as Row[];
const placed = async (values: Row) => must(await world.admin.from('places').insert({ campaign_id: world.campaignId, ...values }).select('id').single()).id as string;
const visit = async (place: string, expedition: string) => must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: expedition, group_number: 1, place_id: place }).select('id'));
const choose = (person: Person, place: string, way: 'dungeon' | 'wilderness' | 'waterborne') => run(person, chooseExploration, { place: { id: place, campaignId: world.campaignId }, way });

beforeAll(async () => {
  world = await buildWorld();
  pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Eel Weirs', kind: 'adventure', format_version: 4 }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  const entry = (id: string, name: string, data: Row = {}) => ({ pack_id: pack, kind: 'location', pack_entry_id: id, name, data: { id, name, type: 'location', ...data } });
  must(await world.admin.from('library_entries').insert([entry('weir', 'The Long Weir'), entry('sluice', 'The Old Sluice', { gmOnly: ['exploration'], exploration: 'waterborne' })]).select('id'));
  // The outsider runs a campaign of their own: a GM, but not of this one.
  elsewhere = must(await world.admin.from('campaigns').insert({ name: 'The Salt Road', created_by: world.outsider.id }).select('id').single()).id as string;
  must(await world.admin.from('members').insert({ campaign_id: elsewhere, user_id: world.outsider.id, base_role: 'gm' }).select('id'));
}, 120_000);

afterAll(async () => {
  if (elsewhere) await world.admin.from('campaigns').delete().eq('id', elsewhere);
  await tearDownWorld(world);
}, 60_000);

describe('the way of exploring and the Region\'s switches, in the database', () => {
  it('takes no direct write from anyone, shows its rows to the GM alone, and keeps its inner functions to itself', async () => {
    const place = await placed({ name: 'The Long Weir', pack_id: pack, pack_entry_id: 'weir' });
    const made = await choose(world.gm, place, 'waterborne');
    const id = made.ok ? String(made.value) : '';
    expect(must(await world.gm.db.from('exploration_choices').select('id'))).toEqual([{ id }]);
    for (const person of [world.gm, world.playerA, world.outsider]) {
      expect((await person.db.from('exploration_choices').insert({ campaign_id: world.campaignId, place_id: place, way: 'dungeon' }).select('id')).error?.code).toBe('42501');
      expect((await person.db.from('exploration_choices').delete().eq('id', id).select('id')).error?.code).toBe('42501');
      for (const inner of ['exploration_chain', 'exploration_choice_of', 'way_of_place']) expect((await person.db.rpc(inner, {})).error, inner).not.toBeNull();
    }
    expect((await world.gm.db.from('exploration_choices').update({ way: 'dungeon' }).eq('id', id).select('id')).error?.code).toBe('42501');
    for (const person of [world.playerA, world.outsider]) {
      expect(must(await person.db.from('exploration_choices').select('id'))).toEqual([]);
      // Their update finds no row to change.
      expect((await person.db.from('exploration_choices').update({ undone: true }).eq('id', id).select('id')).data ?? []).toEqual([]);
      expect((await person.db.rpc('choose_exploration', { place, way: 'dungeon' })).error?.code).toBe('42501');
    }
    for (const read of ['group_exploration', 'visited_place_names']) expect((await world.outsider.db.rpc(read, { campaign: world.campaignId })).data, read).toEqual([]);
    expect(await stored('exploration_choices', { campaign_id: world.campaignId })).toMatchObject([{ id, way: 'waterborne', undone: false, created_by: world.gm.id }]);
  });

  it("refuses another campaign's GM the Undo of a choice", async () => {
    const place = await placed({ name: 'A reed hut' });
    const made = await choose(world.gm, place, 'dungeon');
    const [line] = await stored('events', { target_table: 'exploration_choices', target_id: made.ok ? String(made.value) : '' });
    for (const campaignId of [world.campaignId, elsewhere]) {
      const undone = await run(world.outsider, undoChange, { campaignId, eventId: String(line!.id), authorUserId: world.gm.id });
      expect(undone.ok, campaignId).toBe(false);
    }
    expect(await stored('exploration_choices', { place_id: place })).toMatchObject([{ way: 'dungeon', undone: false }]);
    expect((await run(world.gm, undoChange, { campaignId: world.campaignId, eventId: String(line!.id), authorUserId: world.gm.id })).ok).toBe(true);
    expect(await stored('exploration_choices', { place_id: place })).toMatchObject([{ undone: true }]);
  });

  it('makes one record of two choices at once, and ticks the campaign', async () => {
    const place = await placed({ name: 'The ferry steps' });
    const tick = async () => Number((must(await world.playerA.db.from('campaign_ticks').select('tick').eq('campaign_id', world.campaignId).is('user_id', null)) as { tick: number }[])[0]?.tick ?? 0);
    const before = await tick();
    const both = await Promise.all([choose(world.gm, place, 'dungeon'), choose(world.gm, place, 'waterborne')]);
    expect(both.map((r) => r.ok)).toEqual([true, true]);
    expect(await stored('exploration_choices', { place_id: place })).toHaveLength(1);
    expect(await tick()).toBeGreaterThan(before);
  });

  it('takes a Region switch that names itself, and refuses any other', async () => {
    const at = { campaign: world.campaignId, pack, entry_id: 'weir' };
    for (const bad of [{ rule_id: 'resting', which: 'encounters' }, { rule_id: 'encounters', which: 'eye' }, { rule_id: 'camping', which: 'camping' }]) {
      expect((await world.gm.db.rpc('set_place_rule_switch', { ...at, ...bad, value: false })).error, bad.which).not.toBeNull();
    }
    expect((await world.playerA.db.rpc('set_place_rule_switch', { ...at, rule_id: 'resting', which: 'resting', value: false })).error?.code).toBe('42501');
    expect(await stored('place_rule_switches', { campaign_id: world.campaignId })).toEqual([]);
    await ok(world.gm, setRegionSwitch, { campaignId: world.campaignId, packId: pack, entryId: 'weir', which: 'resting', on: false });
    expect(await stored('place_rule_switches', { campaign_id: world.campaignId })).toMatchObject([{ rule_id: 'resting', which: 'resting', value: false, rule_name: 'resting', place_name: 'The Long Weir' }]);
  });

  it("names the places visited once each, an ended expedition's too, and no undone one's; and reads a mark the pack keeps for the GM", async () => {
    const earlier = await placed({ name: 'The salt pans', players_name: 'White pans' });
    const taken = await placed({ name: 'The false light' });
    const sluice = await placed({ name: 'The Old Sluice', pack_id: pack, pack_entry_id: 'sluice' });
    // One expedition ends, one is undone, and the third is under way: the database allows one under way at a time.
    const started = async () => must(await world.admin.from('expeditions').insert({ campaign_id: world.campaignId, mode: 'dungeon' }).select('id').single()).id as string;
    const change = async (id: string, values: Row) => must(await world.admin.from('expeditions').update(values).eq('id', id).select('id'));
    const first = await started();
    await visit(earlier, first);
    await change(first, { ended_at: 0, summary: { seconds: 0 } });
    const second = await started();
    await visit(taken, second);
    await change(second, { undone: true });
    const third = await started();
    for (const place of [sluice, earlier, sluice]) await visit(place, third);
    // The mark is in the entry's hidden part, where the database put it.
    expect(must(await world.admin.from('library_entry_secrets').select('id').eq('pack_id', pack).eq('data->>exploration', 'waterborne'))).toHaveLength(1);
    const names = (await loadVisitedPlaces(asDb(world.playerA), world.campaignId))!;
    expect(names).toEqual([
      { group: 1, at: 1, placeId: earlier, name: 'White pans', number: null, kind: null, above: [] },
      { group: 1, at: 2, placeId: sluice, name: 'The Old Sluice', number: null, kind: 'location', above: [] },
    ]);
    expect([...(await loadGroupWays(asDb(world.playerA), world.campaignId))!]).toEqual([[1, 'waterborne']]);
    const scene = must(await world.playerA.db.rpc('scene_for_players', { campaign: world.campaignId })) as { parts: Row };
    expect(scene.parts.group_exploration).toEqual([{ group_number: 1, way: 'waterborne' }]);
    expect(scene.parts.visited_place_names).toEqual([
      { group_number: 1, at: 1, place_id: earlier, place_name: 'White pans', place_number: null, kind: null, above: [] },
      { group_number: 1, at: 2, place_id: sluice, place_name: 'The Old Sluice', place_number: null, kind: 'location', above: [] },
    ]);
    for (const hidden of ['The salt pans', 'The false light', 'gmOnly', '"sluice"']) expect(JSON.stringify(scene.parts), hidden).not.toContain(hidden);
  });
});
