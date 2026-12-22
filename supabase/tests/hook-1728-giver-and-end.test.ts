// Who gave a sent hook, and the GM ending one (#1728; migration 20261223110000_hook_1728_giver_and_end.sql). The rules a
// player and a GM meet through the app are the shared scenarios' (src/testing/scenarios/sentHooks.scenario.ts, run on this
// database by scenarios.test.ts). Here: what only the real database can answer. A local stack or the TEST project;
// invented names.
//   Purpose:
//   1. The leak, every table: a player reads a giver's name and role in `hook_send_givers` alone, and only of a hook sent
//      to them; another player's hook, one taken back, the giver's place and the rest of the person's entry are in no
//      table a player reads.
//   2. Nobody signed in writes either store directly, an end is never changed by hand, and the inner functions can't be
//      called.
//   3. Two GM devices at once end a hook once, and the other is told; a request sent twice ends once and answers the same row.
//   4. Undo by the toast's door and by the log's leaves one state; a player's Undo of an end is refused by the database.
//   5. An end and its Undo each move the campaign's tick, so the players' screens read again.
//   6. In a retired campaign nothing is ended, and the giver and the end are still read; a deleted GM account leaves both.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COPY_TABLES, HAND_TABLES, SKIP_TABLES } from '../../scripts/sandbox-copy-lib.mjs';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange, undoLatest } from '../../src/core/undo.ts';
import { sendHook } from '../../src/modules/library/callsToAdventure.ts';
import { endHook, loadSentHooks } from '../../src/modules/library/sentHooks.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let pack = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
const run = async <I, T, O>(person: Person, command: Command<I, T, O>, input: I) => runCommand(registry, asDb(person), await userOf(person), command, input);
async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await run(person, command, input);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
  return done.value;
}
const send = async (hookId: string, actorId: string | null = null) => (await ok(world.gm, sendHook, { campaignId: world.campaignId, packId: pack, hookId, actorId, body: 'The ferry bell rings.', pays: '' })).id;
const refOf = (id: string) => ({ send: { id, campaignId: world.campaignId } });
const endsOf = async (id: string) => must(await world.admin.from('hook_send_ends').select('*').eq('send_id', id)) as Row[];
const lineOf = async (id: string, type: string) => must(await world.admin.from('events').select('id').eq('target_id', id).eq('type', type))[0]!.id as string;
const endedFor = async (person: Person) => (await loadSentHooks(asDb(person), world.campaignId))!.ended;

/** Each giver's own words, so a sweep can tell whose hook leaked. */
const GIVERS = {
  party: ['Mother Tallow', 'harbour clerk'],
  ash: ['Sedge the warden', 'weir warden'],
  taken: ['Pike the eel seller', 'quay hawker'],
};
const SECRETS = ['2 The Harbour Office', 'harbour-office', 'Suits a debtor', 'Owes the reed guild', 'Bribes the watch'];
const HOOKS = ['party', 'ash', 'taken', 'race', 'twice', 'toast', 'log', 'tick', 'late', 'kept'];

beforeAll(async () => {
  world = await buildWorld();
  const giver = (id: string) => {
    const [name, role] = GIVERS[id as keyof typeof GIVERS] ?? ['Old Marrow', 'ferryman'];
    return { name, role, place: '2 The Harbour Office', placeId: 'harbour-office', wants: 'Owes the reed guild' };
  };
  const made = await world.gm.db.rpc('import_pack', {
    meta: { name: 'The eel weirs', version: '1', kind: 'adventure', format_version: 2, source: '', notes: '' },
    entries: [
      ...HOOKS.map((id, order) => ({ kind: 'adventureHook', pack_entry_id: id, name: `The hook ${id}`, data: { text: 'A bell in the fog.', pays: '', suits: 'Suits a debtor', giver: giver(id), giverNpcId: 'mother-tallow', order } })),
      { kind: 'npc', pack_entry_id: 'mother-tallow', name: 'Mother Tallow', data: { role: 'harbour clerk', wants: 'Owes the reed guild', secret: 'Bribes the watch', gmOnly: ['secret'] } },
    ],
    replace_pack_id: null,
  });
  if (made.error) throw made.error;
  pack = made.data as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
}, 120_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('id', pack);
  await tearDownWorld(world);
}, 60_000);

describe('who gave a sent hook, and its end, in the database', () => {
  it("shows a player the givers of their own hooks in one table, and nothing else of anyone's", async () => {
    await send('party');
    const toAsh = await send('ash', world.ashId);
    const taken = await send('taken');
    for (const id of [toAsh, taken]) await ok(world.gm, endHook, refOf(id));
    expect(await run(world.gm, undoChange, { campaignId: world.campaignId, eventId: await lineOf(taken, 'hook.send'), authorUserId: world.gm.id })).toMatchObject({ ok: true });

    /** Each table where this person reads one of the words, with the words it holds. */
    const found = async (person: Person, words: string[]) => {
      const hits: Array<[string, string[]]> = [];
      for (const table of [...COPY_TABLES, ...HAND_TABLES, ...SKIP_TABLES, 'library_entries', 'library_entry_secrets']) {
        const { data } = await person.db.from(table).select('*').limit(1000);
        const held = words.filter((word) => JSON.stringify(data ?? []).includes(word));
        if (held.length > 0) hits.push([table, held]);
      }
      return hits;
    };
    // The sweep sweeps: the GM's finds the secrets in the library, and every giver beside its send.
    expect((await found(world.gm, SECRETS)).map(([table]) => table)).toContain('library_entries');
    const all = [...GIVERS.party, ...GIVERS.ash, ...GIVERS.taken];
    expect(Object.fromEntries(await found(world.gm, all)).hook_send_givers).toEqual(all);
    const everyWord = [...all, ...SECRETS];
    expect(await found(world.playerA, everyWord)).toEqual([['hook_send_givers', GIVERS.party]]);
    expect(await found(world.playerB, everyWord)).toEqual([['hook_send_givers', [...GIVERS.party, ...GIVERS.ash]]]);
    expect(await found(world.outsider, everyWord)).toEqual([]);
    // Whose hook ended: Ash's player's and the GM's alone.
    expect(await endedFor(world.playerA)).toEqual(new Set());
    expect(await endedFor(world.playerB)).toEqual(new Set([toAsh]));
  }, 60_000);

  it('takes no direct write from anyone signed in, and keeps its inner functions to itself', async () => {
    const c = world.campaignId;
    const id = await send('kept');
    const end = await ok(world.gm, endHook, refOf(id));
    for (const person of [world.gm, world.playerA, world.outsider]) {
      expect((await person.db.from('hook_send_givers').insert({ campaign_id: c, send_id: id, name: 'Forged' }).select('send_id')).error?.code).toBe('42501');
      expect((await person.db.from('hook_send_ends').insert({ campaign_id: c, send_id: id }).select('id')).error?.code).toBe('42501');
      expect((await person.db.from('hook_send_givers').update({ name: 'Forged' }).eq('send_id', id).select('send_id')).error?.code).toBe('42501');
      expect((await person.db.from('hook_send_ends').update({ undone: true }).eq('id', end).select('id')).error?.code).toBe('42501');
      for (const table of ['hook_send_givers', 'hook_send_ends']) expect((await person.db.from(table).delete().eq('send_id', id).select('send_id')).error?.code, table).toBe('42501');
      for (const inner of ['keep_send_giver', 'hook_send_end_rules', 'log_audience_hook_send_ends']) expect((await person.db.rpc(inner, {})).error, inner).not.toBeNull();
    }
    // An end is never moved to another send, not even by the app's own server.
    const other = must(await world.admin.from('hook_sends').select('id').eq('campaign_id', c).neq('id', id).limit(1))[0]!.id as string;
    expect((await world.admin.from('hook_send_ends').update({ send_id: other }).eq('id', end).select('id')).error?.message).toBe("That can't be changed.");
    // A send no one knows, and a campaign that is not theirs, are refused in the same words.
    for (const [person, about] of [[world.gm, crypto.randomUUID()], [world.playerA, id], [world.outsider, id]] as const) {
      const { error } = await person.db.rpc('end_hook', { send: about });
      expect([error?.code, error?.message]).toEqual(['42501', "You don't have permission to do that."]);
    }
    expect(await endsOf(id)).toMatchObject([{ id: end, undone: false }]);
  });

  it('ends a hook once from two devices or from a request sent twice', async () => {
    const raced = await send('race');
    const both = await Promise.all([run(world.gm, endHook, refOf(raced)), run(world.gm, endHook, refOf(raced))]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(both.find((r) => !r.ok)).toMatchObject({ message: 'That call to adventure has already ended. Nothing changed.' });
    expect(await endsOf(raced)).toHaveLength(1);

    const user = await userOf(world.gm);
    const twice = await send('twice');
    const requestId = crypto.randomUUID();
    const retry = () => runCommand(registry, asDb(world.gm), user, endHook, refOf(twice), { requestId });
    const answers = await Promise.all([retry(), retry()]);
    const [end] = await endsOf(twice);
    expect(answers.map((r) => r.ok && r.value)).toEqual([end!.id, end!.id]);
    expect(must(await world.admin.from('events').select('id').eq('request_id', requestId))).toHaveLength(1);
  });

  it("undoes an end by the toast's door and the log's to one state, and refuses a player's Undo", async () => {
    const user = await userOf(world.gm);
    const states: unknown[] = [];
    for (const door of ['toast', 'log'] as const) {
      const id = await send(door);
      const end = await ok(world.gm, endHook, refOf(id));
      const eventId = await lineOf(end, 'hook.end');
      expect((await world.playerA.db.rpc('undo_request', { event_id: eventId })).error).not.toBeNull();
      expect(await endedFor(world.playerA)).toContain(id);
      if (door === 'toast') expect(await undoLatest(registry, asDb(world.gm), user, world.campaignId, 'hook.end', { table: 'hook_send_ends', id: end })).toMatchObject({ kind: 'undone', result: { ok: true } });
      else expect(await runCommand(registry, asDb(world.gm), user, undoChange, { campaignId: world.campaignId, eventId, authorUserId: world.gm.id })).toMatchObject({ ok: true });
      expect(await endedFor(world.playerA)).not.toContain(id);
      const lines = must(await world.admin.from('events').select('type, audience').eq('target_table', 'hook_send_ends').eq('target_id', end).order('seq')) as Row[];
      states.push([(await endsOf(id)).map((e) => e.undone), lines]);
    }
    expect(states[0]).toEqual(states[1]);
    expect(states[0]).toMatchObject([[true], [{ type: 'hook.end', audience: 'all' }, { audience: 'all' }]]);
  });

  it("moves the campaign's tick with an end and with its Undo", async () => {
    const tick = async () => Number(must(await world.playerA.db.from('campaign_ticks').select('tick').eq('campaign_id', world.campaignId).is('user_id', null).single()).tick);
    const id = await send('tick');
    const before = await tick();
    const end = await ok(world.gm, endHook, refOf(id));
    const ended = await tick();
    expect(ended).toBeGreaterThan(before);
    expect(await run(world.gm, undoChange, { campaignId: world.campaignId, eventId: await lineOf(end, 'hook.end'), authorUserId: world.gm.id })).toMatchObject({ ok: true });
    expect(await tick()).toBeGreaterThan(ended);
  });

  it("ends nothing in a retired campaign and still reads it, and keeps both when the GM's account goes", async () => {
    const c = world.campaignId;
    const id = await send('late');
    must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', c).select('id'));
    try {
      expect((await run(world.gm, endHook, refOf(id))).ok).toBe(false);
      expect(await endsOf(id)).toEqual([]);
      expect((await loadSentHooks(asDb(world.playerA), c))!.givers.get(id)).toEqual({ name: 'Old Marrow', role: 'ferryman' });
    } finally {
      must(await world.admin.from('campaigns').update({ retired_at: null }).eq('id', c).select('id'));
    }
    const end = await ok(world.gm, endHook, refOf(id));
    const before = await loadSentHooks(asDb(world.playerB), c);
    expect(before!.ended).toContain(id);
    expect((await world.admin.auth.admin.deleteUser(world.gm.id)).error).toBeNull();
    expect(await loadSentHooks(asDb(world.playerB), c)).toEqual(before);
    expect(await endsOf(id)).toMatchObject([{ id: end, undone: false }]);
    // Its line stays, with nobody named.
    expect(must(await world.admin.from('events').select('actor_user_id').eq('target_id', end).eq('type', 'hook.end'))).toEqual([{ actor_user_id: null }]);
  });
});
