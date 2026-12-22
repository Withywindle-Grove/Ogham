// M7 of the Scene build (#1658; migration 20261223020000_m7_1658_put_away_archive_notes.sql): a player's own marks and
// Notes, and where a hook was given. The rules a player and a GM meet through the app are the shared scenarios'
// (src/testing/scenarios/playerMarks.scenario.ts, run on this database by scenarios.test.ts). Here: what only the real
// database can answer. A local stack or the TEST project; invented names.
//   Purpose:
//   1. Nobody writes the three stores directly, not even the player whose rows they are, and the functions' inner parts
//      can't be called by a signed-in person.
//   2. Two first saves of the Notes at once keep one page, and the other is told it changed; the same with two saves
//      from one copy. Two taps on the same ✕ at once make one mark.
//   3. A request sent twice (a retry) writes once and answers the same row, for a mark and for the Notes.
//   4. The GM's Undo of a send works by the toast's door and the log's, with its place kept beside it, and the hook can
//      be sent again; the place has no line in the log.
//   5. A notice key with anything but the plain signs is refused.
//   6. A player who has left the campaign reads and writes none of theirs; back in it, theirs are there again.
//   7. In a retired campaign nothing is put away, archived or written, and all of it is still read.
//   8. A deleted player's Notes and marks stay with their link emptied: the GM reads them and their lines, no other
//      player does; and the GM's account deleted keeps each player's.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange, undoLatest } from '../../src/core/undo.ts';
import { archiveHook, loadPlayerMarks, loadSendPlaces, putNoticeAway } from '../../src/modules/expedition/playerMarks.ts';
import { loadPlayerNotes, writePlayerNotes } from '../../src/modules/expedition/playerNotes.ts';
import { sendHook } from '../../src/modules/library/callsToAdventure.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let pack = '';
let place = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
const run = async <I, T, O>(person: Person, command: Command<I, T, O>, input: I) => runCommand(registry, asDb(person), await userOf(person), command, input);
async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await run(person, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const stored = async (table: string, match: Row = {}) => must(await world.admin.from(table).select('*').match({ campaign_id: world.campaignId, ...match })) as Row[];
const save = (body: string, version: number | null) => ({ campaignId: world.campaignId, body, version });
const hook = (hookId: string) => ({ campaignId: world.campaignId, packId: pack, hookId, actorId: null, body: 'The ferry bell rings with nobody at the rope.', pays: '' });
const refOf = (id: string) => ({ id, campaignId: world.campaignId, actorId: null, playerUserId: null });
const notesOf = (reader: Person, whose: Person) => loadPlayerNotes(asDb(reader), world.campaignId, whose.id);

beforeAll(async () => {
  world = await buildWorld();
  const made = await world.gm.db.rpc('import_pack', {
    meta: { name: 'The eel weirs', version: '1', kind: 'adventure', format_version: 2, source: '', notes: '' },
    entries: ['bell', 'rope'].map((id) => ({ kind: 'adventureHook', pack_entry_id: id, name: `The ferry ${id}`, data: { text: 'A bell in the fog.', pays: '', giver: null, order: 0 } })),
    replace_pack_id: null,
  });
  if (made.error) throw made.error;
  pack = made.data as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  place = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: 'The Eel Ferry' }).select('id').single()).id as string;
  const expedition = must(await world.admin.from('expeditions').insert({ campaign_id: world.campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: expedition, group_number: 1, place_id: place }).select('id'));
}, 120_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('id', pack);
  await tearDownWorld(world);
}, 60_000);

describe("a player's marks and Notes, and where a hook was given, in the database", () => {
  it('takes no direct write from anyone signed in, and keeps its inner functions to itself', async () => {
    const send = (await ok(world.gm, sendHook, hook('bell'))).id;
    const mark = await ok(world.playerA, archiveHook, { send: refOf(send) });
    const page = await ok(world.playerA, writePlayerNotes, save('The bell.', null));
    const c = world.campaignId;
    for (const person of [world.playerA, world.playerB, world.gm]) {
      expect((await person.db.from('player_marks').insert({ campaign_id: c, player_user_id: person.id, mark: 'putAway', kind: 'vote', about: 'v1' }).select('id')).error?.code).toBe('42501');
      expect((await person.db.from('player_notes').insert({ campaign_id: c, player_user_id: person.id, body: 'Forged.' }).select('id')).error?.code).toBe('42501');
      expect((await person.db.from('hook_send_places').insert({ campaign_id: c, send_id: send, place_id: place }).select('send_id')).error?.code).toBe('42501');
      expect((await person.db.from('hook_send_places').update({ place_id: place }).eq('send_id', send).select('send_id')).error?.code).toBe('42501');
      for (const table of ['player_marks', 'player_notes']) expect((await person.db.from(table).delete().eq('campaign_id', c).select('id')).error?.code, table).toBe('42501');
      // An update is refused, or finds no row it may take; the rows below are whole.
      await person.db.from('player_marks').update({ undone: true }).eq('id', mark).select('id');
      await person.db.from('player_notes').update({ body: 'Forged.' }).eq('id', page.id).select('id');
      for (const inner of ['mark_for_me', 'keep_send_place', 'log_audience_player_marks', 'log_audience_player_notes']) expect((await person.db.rpc(inner, {})).error, inner).not.toBeNull();
    }
    expect(await stored('player_marks', { id: mark })).toMatchObject([{ undone: false }]);
    expect(await stored('player_notes', { id: page.id })).toMatchObject([{ body: 'The bell.', undone: false, version: 1 }]);
  });

  it('keeps one page and one mark when two devices write at once, and tells the other', async () => {
    const both = await Promise.all(['The rope.', 'The eels.'].map((body) => run(world.playerB, writePlayerNotes, save(body, null))));
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(both.find((r) => !r.ok)).toMatchObject({ reason: 'stale' });
    const again = await Promise.all(['The rope, twice.', 'The eels, twice.'].map((body) => run(world.playerB, writePlayerNotes, save(body, 1))));
    expect(again.filter((r) => r.ok)).toHaveLength(1);
    expect(again.find((r) => !r.ok)).toMatchObject({ reason: 'stale' });
    expect(await stored('player_notes', { player_user_id: world.playerB.id })).toMatchObject([{ version: 2 }]);

    const away = { campaignId: world.campaignId, kind: 'vote' as const, about: 'vote:lantern' };
    const taps = await Promise.all([ok(world.playerB, putNoticeAway, away), ok(world.playerB, putNoticeAway, away)]);
    expect(taps[0]).toBe(taps[1]);
    expect(await stored('player_marks', { player_user_id: world.playerB.id })).toHaveLength(1);
  });

  it('writes once for a request sent twice', async () => {
    const user = await userOf(world.playerA);
    const twice = async <I, T, O>(command: Command<I, T, O>, input: I) => {
      const requestId = crypto.randomUUID();
      const first = await runCommand(registry, asDb(world.playerA), user, command, input, { requestId });
      const second = await runCommand(registry, asDb(world.playerA), user, command, input, { requestId });
      expect(first.ok && second.ok && second.value).toEqual(first.ok && first.value);
      expect(must(await world.admin.from('events').select('id').eq('request_id', requestId))).toHaveLength(1);
    };
    await twice(putNoticeAway, { campaignId: world.campaignId, kind: 'rest', about: 'rest-1' });
    const now = await notesOf(world.playerA, world.playerA);
    await twice(writePlayerNotes, save('The bell, twice.', now!.version));
  });

  it("undoes a send by the toast's door and the log's, its place beside it and in no line", async () => {
    const user = await userOf(world.gm);
    const first = (await ok(world.gm, sendHook, hook('rope'))).id;
    expect(await stored('hook_send_places', { send_id: first })).toMatchObject([{ place_id: place }]);
    expect(must(await world.admin.from('events').select('id').eq('campaign_id', world.campaignId).eq('target_table', 'hook_send_places'))).toEqual([]);
    expect(await undoLatest(registry, asDb(world.gm), user, world.campaignId, 'hook.send', null)).toMatchObject({ kind: 'undone', result: { ok: true } });
    const second = (await ok(world.gm, sendHook, hook('rope'))).id;
    const line = must(await world.admin.from('events').select('id').eq('target_id', second).eq('type', 'hook.send'))[0]!.id as string;
    expect(await runCommand(registry, asDb(world.gm), user, undoChange, { campaignId: world.campaignId, eventId: line, authorUserId: world.gm.id })).toMatchObject({ ok: true });
    const read = await loadSendPlaces(asDb(world.gm), world.campaignId);
    expect([read!.has(first), read!.has(second)]).toEqual([false, false]);
  });

  it('refuses a notice key of anything but the plain signs, and a kind it does not know', async () => {
    for (const about of ['', 'a b', '<b>', 'x'.repeat(201)]) expect((await world.playerA.db.rpc('put_notice_away', { campaign: world.campaignId, notice_kind: 'vote', notice_about: about })).error, about.slice(0, 9)).not.toBeNull();
    expect((await world.playerA.db.rpc('put_notice_away', { campaign: world.campaignId, notice_kind: 'gossip', notice_about: 'v1' })).error).not.toBeNull();
  });

  it("gives a player who has left none of theirs, and gives them back on their return", async () => {
    const c = world.campaignId;
    must(await world.admin.from('members').delete().eq('campaign_id', c).eq('user_id', world.playerB.id).select('user_id'));
    try {
      expect(await notesOf(world.playerB, world.playerB)).toEqual({ body: '', version: null });
      expect(must(await world.playerB.db.from('player_marks').select('id'))).toEqual([]);
      expect(must(await world.playerB.db.from('events').select('id').eq('target_table', 'player_notes'))).toEqual([]);
      expect((await world.playerB.db.rpc('write_player_notes', { campaign: c, body: 'Still here.', was_version: 2 })).error?.code).toBe('42501');
      expect((await notesOf(world.gm, world.playerB))?.version).toBe(2);
    } finally {
      must(await world.admin.from('members').insert({ campaign_id: c, user_id: world.playerB.id, base_role: 'player' }).select('user_id'));
    }
    expect((await notesOf(world.playerB, world.playerB))?.version).toBe(2);
  });

  it('takes nothing in a retired campaign, and still reads it', async () => {
    const c = world.campaignId;
    const page = await notesOf(world.playerA, world.playerA);
    const [send] = await stored('hook_sends', { undone: false });
    must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', c).select('id'));
    try {
      expect((await run(world.playerA, writePlayerNotes, save('Too late.', page!.version))).ok).toBe(false);
      expect((await run(world.playerA, putNoticeAway, { campaignId: c, kind: 'vote', about: 'vote:late' })).ok).toBe(false);
      expect((await run(world.playerB, archiveHook, { send: refOf(String(send!.id)) })).ok).toBe(false);
      expect(await notesOf(world.playerA, world.playerA)).toEqual(page);
      expect((await loadPlayerMarks(asDb(world.playerA), c, world.playerA.id))!.archived).toEqual(new Set([send!.id]));
    } finally {
      must(await world.admin.from('campaigns').update({ retired_at: null }).eq('id', c).select('id'));
    }
  });

  it("keeps a deleted player's Notes and marks for the GM alone, and each player's when the GM's account goes", async () => {
    const c = world.campaignId;
    const [page] = await stored('player_notes', { player_user_id: world.playerA.id, undone: false });
    const marks = (await stored('player_marks', { player_user_id: world.playerA.id })).map((m) => m.id).sort();
    expect(marks.length).toBeGreaterThan(0);
    // A standing player's link can't be emptied by hand.
    for (const table of ['player_notes', 'player_marks']) expect((await world.admin.from(table).update({ player_user_id: null }).eq('campaign_id', c).eq('player_user_id', world.playerA.id).select('id')).error, table).not.toBeNull();

    expect((await world.admin.auth.admin.deleteUser(world.playerA.id)).error).toBeNull();
    expect(await stored('player_notes', { id: page!.id })).toMatchObject([{ body: page!.body, player_user_id: null }]);
    expect((await stored('player_marks')).filter((m) => m.player_user_id === null).map((m) => m.id).sort()).toEqual(marks);
    const reads = async (person: Person) => [
      must(await person.db.from('player_notes').select('id').eq('id', page!.id)).length,
      must(await person.db.from('player_marks').select('id').in('id', marks)).length,
      must(await person.db.from('events').select('id').in('target_id', [page!.id, ...marks])).length > 0,
    ];
    expect(await reads(world.gm)).toEqual([1, marks.length, true]);
    expect(await reads(world.playerB)).toEqual([0, 0, false]);

    const kept = await notesOf(world.playerB, world.playerB);
    expect((await world.admin.auth.admin.deleteUser(world.gm.id)).error).toBeNull();
    expect(await notesOf(world.playerB, world.playerB)).toEqual(kept);
  });
});
