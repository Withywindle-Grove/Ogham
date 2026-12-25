// M1 of the Scene build (#1657; migration 20261226021542_m1_1657_place_rows_shown.sql): what the GM has shown of a
// place's book text. The rules a player and a GM meet through the app are the shared scenarios'
// (src/testing/scenarios/bookRowShows.scenario.ts, run on this database by scenarios.test.ts). Here: what only the real
// database can answer. A local stack or the TEST project; invented names.
//   Purpose:
//   1. Nobody writes the store directly: not a player, not the GM (whose words must come from the pack), and no
//      function but the two of the app can be called by a signed-in person.
//   2. A change ticks the group's own signal, never the other group's, so no device learns another group was shown
//      something.
//   3. When one group is left the database makes it the party again, moving everyone in one statement: they then read what
//      that group was shown, not what the party was shown before.
//   4. Undo of a split puts the character back with their group, its rows as they were, and the log has no line for the
//      rows a new group started with.
//   5. An Undo of a show made for an earlier group of the number is refused, in plain words.
//   6. Two shows at once make one record.
//   7. Undo from the log takes back a hide (the players read the row again, the same record) and then its show (the
//      record is marked undone, not hidden).
//   8. A group number with nobody in play keeps no live record: not when its last character is taken out, and not for
//      the character added to it next.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { hideBookRow, showBookRow } from '../../src/modules/expedition/bookRowShows.ts';
import { chooseGroup, joinUp } from '../../src/modules/expedition/groupPlay.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let place = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;

async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), await userOf(person), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const eye = (rowId: string, group = 1) => ({ campaignId: world.campaignId, placeId: place, group, rowId });
const wren = () => ({ id: world.wrenId, campaignId: world.campaignId, ownerUserId: world.playerA.id });
const ash = () => ({ id: world.ashId, campaignId: world.campaignId, ownerUserId: world.playerB.id });

/** The words a person's Scene reads, in its order. */
async function reads(person: Person): Promise<unknown[]> {
  const { data, error } = await person.db.rpc('scene_place_rows', { campaign: world.campaignId });
  if (error) throw error;
  return (data as { words: { blocks: { p: string }[] } }[]).map((r) => r.words.blocks[0]!.p);
}
const records = async (match: Row = {}) => must(await world.admin.from('place_row_shows').select('*').match({ campaign_id: world.campaignId, ...match })) as Row[];
const undoLatest = async (type: string) => {
  const line = must(await world.admin.from('events').select('id').eq('campaign_id', world.campaignId).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1))[0]!.id as string;
  return runCommand(registry, asDb(world.gm), await userOf(world.gm), undoChange, { campaignId: world.campaignId, eventId: line, authorUserId: world.gm.id });
};
/** Everyone back in the party, and no row shown to anyone. */
async function afresh() {
  for (const character of [wren(), ash()]) await ok(world.gm, chooseGroup, { character, group: 1 });
  must(await world.admin.from('place_row_shows').delete().eq('campaign_id', world.campaignId).select('id'));
}

beforeAll(async () => {
  world = await buildWorld();
  const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Eel Mill', kind: 'adventure' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  const blocks = [
    { id: 'arrive', p: 'Rain drums on a slate roof.' },
    { id: 'wheel', p: 'The wheel turns against the stream.' },
  ];
  must(await world.admin.from('library_entries').insert({ pack_id: pack, kind: 'location', pack_entry_id: 'eel-mill', name: 'The Eel Mill', data: { id: 'eel-mill', name: 'The Eel Mill', gm: { text: { blocks } } } }).select('id'));
  place = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: 'The Eel Mill', pack_id: pack, pack_entry_id: 'eel-mill' }).select('id').single()).id as string;
  const expedition = must(await world.admin.from('expeditions').insert({ campaign_id: world.campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: expedition, group_number: 1, place_id: place }).select('id'));
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("what the GM has shown of a place's book text, in the database", () => {
  it('takes no direct write from a player or the GM, and keeps its inner functions to itself', async () => {
    await afresh();
    const show = await ok(world.gm, showBookRow, eye('wheel'));
    const forged = { campaign_id: world.campaignId, place_id: place, group_number: 1, row_id: 'arrive', words: { blocks: [{ p: 'Forged.' }] }, book_order: 1 };
    for (const person of [world.gm, world.playerA, world.outsider]) {
      expect((await person.db.from('place_row_shows').insert(forged).select('id')).error).not.toBeNull();
      // A delete finds no row it may take: the record below is still whole.
      expect((await person.db.from('place_row_shows').delete().eq('id', show!).select('id')).data ?? []).toEqual([]);
    }
    expect((await world.gm.db.from('place_row_shows').update({ words: forged.words }).eq('id', show!).select('id')).error).not.toBeNull();
    // A player's update finds no row to change: none is theirs to see.
    expect((await world.playerA.db.from('place_row_shows').update({ shown: false }).eq('id', show!).select('id')).data ?? []).toEqual([]);
    for (const person of [world.playerA, world.outsider]) {
      expect((await person.db.rpc('show_place_row', { the_place: place, party_group: 1, book_row: 'arrive', show_it: true })).error?.code).toBe('42501');
    }
    for (const inner of ['place_row_words', 'book_block', 'book_words', 'carry_place_rows', 'put_place_rows_aside', 'group_in_play', 'clear_place_rows']) {
      expect((await world.gm.db.rpc(inner, {})).error, inner).not.toBeNull();
    }
    expect(await records()).toMatchObject([{ id: show, row_id: 'wheel', shown: true, words: { blocks: [{ p: 'The wheel turns against the stream.' }] } }]);
  });

  it("ticks the group's own signal on a show and a hide, and no other group's", async () => {
    await afresh();
    const two = await ok(world.playerB, chooseGroup, { character: ash(), group: null });
    const tick = async (group: number) =>
      Number((must(await world.admin.from('group_place_signals').select('tick').eq('campaign_id', world.campaignId).eq('group_number', group)) as { tick: number }[])[0]?.tick ?? 0);
    const before = [await tick(1), await tick(two)];
    await ok(world.gm, showBookRow, eye('wheel'));
    const shown = [await tick(1), await tick(two)];
    await ok(world.gm, hideBookRow, eye('wheel'));
    expect(shown[0]).toBeGreaterThan(before[0]!);
    expect(await tick(1)).toBeGreaterThan(shown[0]!);
    expect([shown[1], await tick(two)]).toEqual([before[1], before[1]]);
  });

  it('moves everyone into an empty group in one statement, and they read what the group they came from was shown', async () => {
    await afresh();
    await ok(world.gm, showBookRow, eye('wheel'));
    // Wren's new group has the wheel hidden and is shown the arrival.
    const two = await ok(world.playerA, chooseGroup, { character: wren(), group: null });
    await ok(world.gm, hideBookRow, eye('wheel', two));
    await ok(world.gm, showBookRow, eye('arrive', two));
    expect([await reads(world.playerA), await reads(world.playerB)]).toEqual([['Rain drums on a slate roof.'], ['The wheel turns against the stream.']]);
    // Ash joins them: one group is left, so the database makes it the party again, both characters in one statement.
    await ok(world.playerB, chooseGroup, { character: ash(), group: two });
    const members = must(await world.admin.from('party_group_members').select('group_number').eq('campaign_id', world.campaignId).in('actor_id', [world.wrenId, world.ashId]));
    expect(members).toEqual([{ group_number: 1 }, { group_number: 1 }]);
    expect((await records({ group_number: 1, replaced: false })).map((r) => [r.row_id, r.shown]).sort()).toEqual([['arrive', true], ['wheel', false]]);
    for (const person of [world.playerA, world.playerB]) expect(await reads(person)).toEqual(['Rain drums on a slate roof.']);
    // The number they all left has nothing live, for whoever has it next.
    expect(await records({ group_number: two, replaced: false })).toEqual([]);
  });

  it('puts a split back with Undo, the rows as they were, and logs no line for the rows a new group started with', async () => {
    await afresh();
    await ok(world.gm, showBookRow, eye('wheel'));
    const two = await ok(world.playerB, chooseGroup, { character: ash(), group: null });
    const [carried] = await records({ group_number: two, replaced: false });
    expect(carried).toMatchObject({ row_id: 'wheel', shown: true, carried: true });
    expect(must(await world.admin.from('events').select('id').eq('target_table', 'place_row_shows').eq('target_id', String(carried!.id)))).toEqual([]);
    const undone = await undoLatest('party.chooseGroup');
    expect(undone.ok ? '' : undone.message).toBe('');
    expect(await reads(world.playerB)).toEqual(['The wheel turns against the stream.']);
    expect(await records({ group_number: 1, replaced: false })).toHaveLength(1);
  });

  it('refuses the Undo of a show made for an earlier group of the number', async () => {
    await afresh();
    const two = await ok(world.playerB, chooseGroup, { character: ash(), group: null });
    await ok(world.gm, showBookRow, eye('arrive', two));
    await ok(world.gm, joinUp, { campaignId: world.campaignId, together: true, from: two, into: 1 });
    expect(await ok(world.playerA, chooseGroup, { character: wren(), group: null })).toBe(two);
    const undone = await undoLatest('place.showRow');
    expect(undone.ok ? 'undone' : undone.message).toContain('That group has changed since');
    expect(await records({ group_number: two, row_id: 'arrive' })).toMatchObject([{ replaced: true, undone: false }]);
    expect(await reads(world.playerA)).toEqual([]);
  });

  it('makes one record of two shows at once', async () => {
    await afresh();
    const both = await Promise.all([ok(world.gm, showBookRow, eye('wheel')), ok(world.gm, showBookRow, eye('wheel'))]);
    expect(both[0]).toBe(both[1]);
    expect(await records()).toHaveLength(1);
  });

  it('takes back a hide, then its show, by Undo from the log', async () => {
    await afresh();
    const show = await ok(world.gm, showBookRow, eye('wheel'));
    await ok(world.gm, hideBookRow, eye('wheel'));
    expect(await reads(world.playerA)).toEqual([]);
    expect(await undoLatest('place.hideRow')).toMatchObject({ ok: true });
    expect(await reads(world.playerA)).toEqual(['The wheel turns against the stream.']);
    expect(await undoLatest('place.showRow')).toMatchObject({ ok: true });
    expect(await reads(world.playerA)).toEqual([]);
    expect(await records()).toMatchObject([{ id: show, undone: true }]);
  });

  it('puts the record aside when the last character is taken out of a number, or one is added to a number nobody plays in', async () => {
    await afresh();
    const two = await ok(world.playerB, chooseGroup, { character: ash(), group: null });
    await ok(world.gm, showBookRow, eye('arrive', two));
    must(await world.admin.from('party_group_members').delete().eq('actor_id', world.ashId).select('id'));
    expect(await records({ group_number: two })).toMatchObject([{ row_id: 'arrive', replaced: true }]);
    // A row left under the empty number all the same: whoever is added to it doesn't read it.
    const left = { campaign_id: world.campaignId, place_id: place, group_number: two, row_id: 'wheel', words: { blocks: [{ p: 'The wheel turns against the stream.' }] }, book_order: 2, created_by: world.gm.id };
    must(await world.admin.from('place_row_shows').insert(left).select('id'));
    must(await world.admin.from('party_group_members').insert({ id: world.ashId, actor_id: world.ashId, campaign_id: world.campaignId, group_number: two }).select('id'));
    expect(await records({ group_number: two, replaced: false })).toEqual([]);
    expect(await reads(world.playerB)).toEqual([]);
  });
});
