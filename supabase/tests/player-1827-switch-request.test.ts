// PM4 of the Player tab (#1827; migration 20261229000050_player_1827_switch_request.sql): a player's request to switch
// characters on an expedition. The rules people meet through the app are the shared scenarios'
// (src/testing/scenarios/characterSwitches.scenario.ts, run on this database by scenarios.test.ts). Here: what only the
// real database can answer. A local stack or the TEST project; invented names.
//   Purpose:
//   1. Nobody writes a request directly, nor who they play on an expedition; the functions' inner parts can't be called
//      by a signed-in person; a co-player finds nothing of a request through any table joined to it.
//   2. The expedition's end and the GM's Yes at the same moment switch once, whichever comes first, and leave no request
//      waiting; so do an archiving and a Yes, which never leave the player an archived character.
//   3. Two devices of one player that ask at once leave them one request; a send, a Yes or a taking back repeated (a
//      retry) changes nothing more.
//   4. An answer or a taking back from a copy that is out of date is refused as such.
//   5. A switch to a character the GM did not approve on this expedition waits, also when the player approved nothing
//      themselves but the approval was undone.
//   6. By the database's own door too, a person undoes what they did and nobody else's, and an old switch made before
//      the expedition isn't undone during it.
//   7. The Undo of an expedition's start makes the waiting switch, and the Undo of an end waits for nobody's word.
//   8. A player who has left neither asks nor takes back, and the GM's Yes to their request changes nobody.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { setActiveCharacter } from '../../src/core/campaignCommands.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { approveCharacterSwitch, loadCharacterSwitches, refuseCharacterSwitch, takeBackCharacterSwitch, type CharacterSwitch } from '../../src/modules/characters/characterSwitch.ts';
import { archiveCharacter, type CharacterRef } from '../../src/modules/characters/commands.ts';
import { endExpedition, loadScene, startExpedition } from '../../src/modules/expedition/play.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let c = '';
let moss = '';
let fern = '';
let trip = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
const run = async <I, T, O>(person: Person, command: Command<I, T, O>, input: I, requestId?: string) =>
  runCommand(registry, asDb(person), await userOf(person), command, input, requestId ? { requestId } : {});
const stored = async (table: string, match: Row = {}) => must(await world.admin.from(table).select('*').match({ campaign_id: c, ...match })) as Row[];
const refFor = (id: string): CharacterRef => ({ id, campaignId: c, ownerType: 'user', ownerUserId: world.playerA.id, approval: 'approved', archived: false });
const pick = (id: string, requestId?: string) => run(world.playerA, setActiveCharacter, { campaignId: c, character: refFor(id) }, requestId);
const playing = async () => (await stored('members', { user_id: world.playerA.id }))[0]?.active_actor_id;
const statuses = async () => (await stored('character_switches')).map((s) => s.status).sort();
/** Player A asks for Moss, or another, and the request as their device reads it. */
async function ask(id = moss): Promise<CharacterSwitch> {
  expect(await pick(id)).toMatchObject({ ok: true, value: { waiting: true } });
  return (await loadCharacterSwitches(asDb(world.playerA), c, { waiting: true }))![0]!;
}
const make = async (name: string) =>
  must(await world.admin.from('actors').insert({ campaign_id: c, kind: 'pc', name, owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active' }).select('id').single()).id as string;
const code = async (asking: PromiseLike<{ error: { code?: string } | null }>) => (await asking).error?.code;
/** The answer of an Undo by the database's own door. */
const undo = async (person: Person, match: Row) => {
  const lines = (await stored('events', match)).sort((a, b) => Number(b.seq) - Number(a.seq));
  return (await person.db.rpc('undo_request', { event_id: lines[0]!.id })).error?.message ?? 'undone';
};
const DENIED = "You don't have permission to do that.";

beforeAll(async () => {
  world = await buildWorld();
  c = world.campaignId;
}, 120_000);

// Each test has its own characters and expedition, so nothing one leaves reaches the next.
beforeEach(async () => {
  must(await world.admin.from('character_switches').delete().eq('campaign_id', c).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0, summary: { seconds: 0 } }).eq('campaign_id', c).is('ended_at', null).eq('undone', false).select('id'));
  moss = await make('Moss the Ferrier');
  fern = await make('Fern Underhill');
  must(await world.admin.from('members').update({ active_actor_id: world.wrenId }).eq('campaign_id', c).eq('user_id', world.playerA.id).select('id'));
  trip = must(await world.admin.from('expeditions').insert({ campaign_id: c, mode: 'dungeon' }).select('id').single()).id as string;
});

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a request to switch characters, in the database', () => {
  it('takes no direct write from anyone signed in, tells a co-player nothing, and keeps its inner functions to itself', async () => {
    const { id } = await ask();
    for (const person of [world.playerA, world.playerB, world.gm, world.outsider]) {
      expect(await code(person.db.from('character_switches').insert({ campaign_id: c, player_user_id: person.id, actor_id: moss, expedition_id: trip }).select('id'))).toBe('42501');
      expect(await code(person.db.from('character_switches').delete().eq('id', id).select('id'))).toBe('42501');
      // An update is refused, or finds no row it may take; the row below is whole.
      await person.db.from('character_switches').update({ status: 'approved', undone: true }).eq('id', id).select('id');
      await person.db.from('members').update({ active_actor_id: moss }).eq('campaign_id', c).eq('user_id', world.playerA.id).select('id');
    }
    expect(await stored('character_switches')).toMatchObject([{ id, status: 'waiting', undone: false }]);
    expect(await playing()).toBe(world.wrenId);

    const { db } = world.playerB;
    expect(must(await db.from('character_switches').select('*'))).toEqual([]);
    expect(must(await db.from('actors').select('id, character_switches(id)').eq('id', moss))).toEqual([{ id: moss, character_switches: [] }]);
    expect(must(await db.from('events').select('id').eq('target_id', id))).toEqual([]);

    const inner = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as fn, has_function_privilege('authenticated', p.oid, 'EXECUTE') as signed_in, has_function_privilege('anon', p.oid, 'EXECUTE') as signed_out
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where p.proname ~ 'character_switch|switch_of_character|undoes_own_switch|switch_may_wait|switch_at_trip_end|^switch_character$' order by 1`,
      ),
    ) as { fn: string; signed_in: boolean; signed_out: boolean }[];
    expect(inner.filter((f) => f.signed_in).map((f) => f.fn)).toEqual(['answer_character_switch', 'switch_character', 'switch_may_wait', 'take_back_character_switch', 'undoes_own_switch']);
    expect(inner.filter((f) => !f.signed_in).map((f) => f.fn)).toEqual([
      'character_switch_rules', 'end_switch_of_character', 'lock_character_switches', 'log_audience_character_switches', 'switch_at_trip_end',
    ]);
    expect(inner.filter((f) => f.signed_out)).toEqual([]);
  });

  it("switches once when the expedition ends at the moment of the GM's Yes, and never to an archived character", async () => {
    for (let round = 0; round < 4; round += 1) {
      const request = await ask();
      const { expedition } = (await loadScene(asDb(world.gm), c))!;
      const both = await Promise.all([run(world.gm, endExpedition, { campaignId: c, expedition: expedition! }), run(world.gm, approveCharacterSwitch, { request })]);
      expect(both.map((r) => r.ok), JSON.stringify(both)).toEqual([true, true]);
      expect(await playing()).toBe(moss);
      const [row] = await stored('character_switches', { id: request.id });
      expect(['approved', 'switched']).toContain(row!.status);
      const switches = (await stored('events', { target_table: 'members' })).filter((e) => (e.after as Row | null)?.active_actor_id === moss);
      expect(switches).toHaveLength(1);

      // Again, from a new expedition, with another character.
      must(await world.admin.from('members').update({ active_actor_id: world.wrenId }).eq('campaign_id', c).eq('user_id', world.playerA.id).select('id'));
      moss = await make('Moss the Younger');
      must(await world.admin.from('expeditions').insert({ campaign_id: c, mode: 'dungeon' }).select('id').single());
    }
    for (let round = 0; round < 4; round += 1) {
      const request = await ask();
      await Promise.all([run(world.gm, archiveCharacter, { character: refFor(moss) }), run(world.gm, approveCharacterSwitch, { request })]);
      expect(await playing()).not.toBe(moss);
      expect(await stored('character_switches', { status: 'waiting' })).toEqual([]);
      must(await world.admin.from('members').update({ active_actor_id: world.wrenId }).eq('campaign_id', c).eq('user_id', world.playerA.id).select('id'));
      moss = await make('Moss the Third');
    }
  });

  it('leaves one request of two asked at once, and changes nothing more for a repeat', async () => {
    const both = await Promise.all([pick(moss), pick(fern)]);
    expect(both).toMatchObject([{ ok: true, value: { waiting: true } }, { ok: true, value: { waiting: true } }]);
    expect(await statuses()).toEqual(['replaced', 'waiting']);

    must(await world.admin.from('character_switches').delete().eq('campaign_id', c).select('id'));
    const twice = async (send: (requestId: string) => Promise<{ ok: boolean }>) => {
      const requestId = crypto.randomUUID();
      expect([(await send(requestId)).ok, (await send(requestId)).ok]).toEqual([true, true]);
      return must(await world.admin.from('events').select('target_table').eq('request_id', requestId)).map((e) => e.target_table).sort();
    };
    expect(await twice((id) => pick(moss, id))).toEqual(['character_switches']);
    const [request] = (await loadCharacterSwitches(asDb(world.playerA), c, { waiting: true }))!;
    expect(await twice((id) => run(world.gm, approveCharacterSwitch, { request: request! }, id))).toEqual(['character_switches', 'members']);
    const next = await ask(fern);
    expect(await twice((id) => run(world.playerA, takeBackCharacterSwitch, { request: next }, id))).toEqual(['character_switches']);
  });

  it('refuses an answer, or a taking back, from a copy that is out of date', async () => {
    const request = await ask();
    await run(world.playerA, takeBackCharacterSwitch, { request });
    expect(await undo(world.playerA, { target_id: request.id })).toBe('undone');
    for (const [person, command] of [[world.gm, approveCharacterSwitch], [world.gm, refuseCharacterSwitch], [world.playerA, takeBackCharacterSwitch]] as const) {
      expect(await run(person, command, { request })).toMatchObject({ ok: false, message: "That's changed since. Here's the latest." });
    }
    expect(await statuses()).toEqual(['waiting']);
  });

  it("waits for the GM when the approval that would let it through was undone", async () => {
    must(await world.admin.from('actors').update({ approval: 'pending' }).eq('id', moss).select('id'));
    must(await world.gm.db.from('actors').update({ approval: 'approved' }).eq('id', moss).select('id'));
    must(await world.admin.from('members').update({ active_actor_id: null }).eq('campaign_id', c).eq('user_id', world.playerA.id).select('id'));
    // Fern was approved with the secret key, by no GM: she waits. Moss the GM approved on this expedition.
    await ask(fern);
    expect(await pick(moss)).toMatchObject({ ok: true, value: { waiting: false } });
    expect(await playing()).toBe(moss);

    must(await world.admin.from('members').update({ active_actor_id: null }).eq('campaign_id', c).eq('user_id', world.playerA.id).select('id'));
    expect(await undo(world.gm, { target_table: 'actors', target_id: moss })).toBe('undone');
    must(await world.admin.from('actors').update({ approval: 'approved' }).eq('id', moss).select('id'));
    must(await world.admin.from('members').update({ active_actor_id: null }).eq('campaign_id', c).eq('user_id', world.playerA.id).select('id'));
    expect(await pick(moss)).toMatchObject({ ok: true, value: { waiting: true } });
  });

  it("lets each person undo what they did and nobody else's, and no old switch during an expedition", async () => {
    const request = await ask();
    const made = { target_id: request.id, type: 'member.setActiveCharacter' };
    expect([await undo(world.gm, made), await undo(world.playerB, made)]).toEqual([DENIED, DENIED]);
    await run(world.gm, refuseCharacterSwitch, { request });
    const no = { target_id: request.id, type: 'characterSwitch.refuse' };
    expect([await undo(world.playerA, no), await undo(world.playerB, no)]).toEqual([DENIED, DENIED]);
    expect(await undo(world.gm, no)).toBe('undone');
    expect(await undo(world.playerA, made)).toBe('undone');
    expect(await stored('character_switches')).toMatchObject([{ undone: true }]);

    // Made at home, then an expedition began: taking it back is a switch, so it is refused.
    const { expedition } = (await loadScene(asDb(world.gm), c))!;
    expect((await run(world.gm, endExpedition, { campaignId: c, expedition: expedition! })).ok).toBe(true);
    expect(await pick(fern)).toMatchObject({ ok: true, value: { waiting: false } });
    must(await world.admin.from('expeditions').insert({ campaign_id: c, mode: 'dungeon' }).select('id').single());
    expect(await undo(world.playerA, { target_table: 'members', type: 'member.setActiveCharacter' })).toBe('On an expedition your GM must agree to a switch.');
    expect(await playing()).toBe(fern);
  });

  it("makes the waiting switch when the expedition's start is undone, and takes it back with the Undo of an end", async () => {
    const first = (await loadScene(asDb(world.gm), c))!.expedition!;
    expect((await run(world.gm, endExpedition, { campaignId: c, expedition: first })).ok).toBe(true);
    const begun = await run(world.gm, startExpedition, { campaignId: c, mode: 'dungeon' });
    expect(begun, JSON.stringify(begun)).toMatchObject({ ok: true });
    await ask();
    expect(await undo(world.gm, { target_table: 'expeditions', type: 'expedition.start' })).toBe('undone');
    expect([await playing(), await statuses()]).toEqual([moss, ['switched']]);
  });

  it('takes none from a player who has left, and a Yes to theirs changes nobody', async () => {
    const request = await ask();
    must(await world.admin.from('members').delete().eq('campaign_id', c).eq('user_id', world.playerA.id).select('id'));
    try {
      expect(await code(world.playerA.db.rpc('switch_character', { campaign: c, actor: fern }))).toBe('42501');
      expect(await code(world.playerA.db.rpc('take_back_character_switch', { switch: request.id }))).toBe('42501');
      expect(must(await world.playerA.db.from('character_switches').select('id'))).toEqual([]);
      const before = await stored('members');
      expect((await run(world.gm, approveCharacterSwitch, { request })).ok).toBe(true);
      expect(await stored('members')).toEqual(before);
    } finally {
      must(await world.admin.from('members').insert({ campaign_id: c, user_id: world.playerA.id, base_role: 'player' }).select('id'));
    }
  });
});
