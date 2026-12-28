// The Log names the way a spell was cast (#2386; supabase/migrations/20270102000130_magic_2386_log_cast_way.sql).
// TEST project or a local stack only; invented names. That both databases keep the way, and what the Log then says, is
// proved by src/testing/scenarios/castStatuses.scenario.ts; here, what only direct calls can show.
//   Purpose:
//   1. The app of today, which sends no `reversed_at_cast`, casts as before: one function answers, and no line has a mark.
//   2. A cast the reversed way keeps "way:reversed" on its own line alone: not on the light it changes, the empty play
//      row made before a first cast, or a cast after it. (The status it puts on: the scenario.)
//   3. A give-back, a cast with the argument null, and a cast of a spell memorised its reversed way keep no mark.
//   4. The mark wins over the reason of a GM's ruling, as a purse's words do, and the line stays a ruling.
//   5. Undo of a reversed cast gives the casting back, once.
//   6. Nobody signed in may call it; another player is refused and nothing is logged; an outsider does not
//      read the line; a character that the GM has not approved can't cast, so no hidden cast has a line.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import type { CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoEvent } from '../../src/core/undo.ts';
import { tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Record<string, unknown>[];

interface Line {
  id: string;
  target_table: string;
  reason: string | null;
  audience: string;
  fiat: boolean;
}

/** A character of player A's with Unmake fear ready twice; `play` false: no play row, and Glimmer in the book. */
async function hero({ play = true, approval = 'approved' } = {}): Promise<string> {
  const row = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Odo', owner_type: 'user', owner_user_id: world.playerA.id, approval, status: 'active', level: 1, classes: [], hp_max: 8, hp_current: 8, spell_book: ['glimmer'] })
      .select('id')
      .single(),
  ) as { id: string };
  if (play) {
    const prepared = [1, 2].map(() => ({ spell: 'unmake-fear', level: 1 }));
    must(await world.admin.from('character_play').upsert({ actor_id: row.id, campaign_id: world.campaignId, prepared, spells_cast: {} }).select('actor_id'));
  }
  return row.id;
}

/** The call as the app sends it; gives back the lines the request wrote. */
async function cast(actor: string, args: Record<string, unknown> = {}, person: Person = world.playerA): Promise<Line[]> {
  const request = crypto.randomUUID();
  must(await tagged(person, 'character.castSpell', request).rpc('cast_spell', { actor, spell: 'unmake-fear', spell_level: 1, change: 1, ...args }));
  return linesOf(request);
}
const linesOf = async (request: string) =>
  must(await world.admin.from('events').select('id, target_table, reason, audience, fiat').eq('request_id', request).order('seq')) as Line[];
const spent = async (actor: string) => (must(await world.admin.from('character_play').select('spells_cast').eq('actor_id', actor).single()) as { spells_cast: unknown }).spells_cast;
const said = (lines: Line[]) => lines.map((l) => [l.target_table, l.reason]);

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('1. the app of today', () => {
  it('casts with no new argument, and its line keeps no mark', async () => {
    const odo = await hero();
    expect(said(await cast(odo))).toEqual([['character_play', null]]);
    expect(await spent(odo)).toEqual({ '1:unmake-fear': 1 });
    expect(sql(`select count(*)::int as n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'cast_spell'`)).toEqual([{ n: 1 }]);
  });
});

describe('2. and 3. the mark', () => {
  it("is on the cast's own line alone, not on its light's, and not on the next cast's", async () => {
    const odo = await hero();
    const lines = await cast(odo, { reversed_at_cast: true, light_type: 'fen-glow', light_name: 'Make fear' });
    expect(said(lines).sort()).toEqual([['character_lights', null], ['character_play', 'way:reversed']]);
    expect(await spent(odo)).toEqual({ '1:unmake-fear': 1 });
    expect(said(await cast(odo))).toEqual([['character_play', null]]);
  });

  it('is not on the empty play row made before a first cast', async () => {
    const odo = await hero({ play: false });
    expect(said(await cast(odo, { spell: 'glimmer', spell_level: 0, reversed_at_cast: true }))).toEqual([['character_play', 'way:reversed']]);
    const all = must(await world.admin.from('events').select('type, reason').eq('target_table', 'character_play').eq('target_id', odo).order('seq'));
    expect(all).toEqual([{ type: 'character_play.insert', reason: null }, { type: 'character.castSpell', reason: 'way:reversed' }]);
  });

  it('is on no give-back, and on no cast with the argument null', async () => {
    const odo = await hero();
    expect(said(await cast(odo, { reversed_at_cast: null }))).toEqual([['character_play', null]]);
    expect(said(await cast(odo, { change: -1, reversed_at_cast: true }))).toEqual([['character_play', null]]);
    expect(await spent(odo)).toEqual({});
  });

  it('is on no cast of a spell memorised its reversed way, whose key says it', async () => {
    const odo = await hero();
    must(await world.admin.from('character_play').update({ prepared: [{ spell: 'unmake-fear', level: 1, reversed: true }] }).eq('actor_id', odo).select('actor_id'));
    expect(said(await cast(odo, { reversed: true, reversed_at_cast: true }))).toEqual([['character_play', null]]);
    expect(await spent(odo)).toEqual({ '~1:unmake-fear': 1 });
  });
});

describe('4. a GM ruling', () => {
  it("keeps the way over the ruling's reason, and stays a ruling", async () => {
    const odo = await hero();
    const requestId = crypto.randomUUID();
    const db = taggedDb(world.gm.db as unknown as Db, { type: 'character.castSpell', level: 'simple', requestId, fiat: true, reason: 'The fen allows it' }) as unknown as World['admin'];
    must(await db.rpc('cast_spell', { actor: odo, spell: 'unmake-fear', spell_level: 1, change: 1, reversed_at_cast: true }));
    expect(await linesOf(requestId)).toMatchObject([{ reason: 'way:reversed', fiat: true }]);
  });
});

describe('5. Undo', () => {
  it('gives the casting of a reversed cast back, once', async () => {
    const odo = await hero();
    const [line] = await cast(odo, { reversed_at_cast: true });
    const db = world.playerA.db as unknown as Db;
    const undo = async () => undoEvent(createAppRegistry(), db, (await loadCurrentUser(db)) as CurrentUser, world.campaignId, line!.id, null);
    expect((await undo()).ok).toBe(true);
    expect(await spent(odo)).toEqual({});
    expect((await undo()).ok).toBe(false);
    expect(await spent(odo)).toEqual({});
  });
});

describe('6. who may, and who reads it', () => {
  it('refuses nobody signed in and another player; a refusal logs nothing', async () => {
    const odo = await hero();
    expect(sql(`select has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as signed_in from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'cast_spell'`)).toEqual([{ anon: false, signed_in: true }]);
    const request = crypto.randomUUID();
    const refused = await tagged(world.playerB, 'character.castSpell', request).rpc('cast_spell', { actor: odo, spell: 'unmake-fear', spell_level: 1, change: 1, reversed_at_cast: true });
    expect(refused.error).toMatchObject({ code: '42501' });
    expect(await linesOf(request)).toEqual([]);
  });

  it("the campaign reads the line of a character in play, an outsider does not; one the GM hasn't approved can't cast at all", async () => {
    const readBy = async (person: Person, id: string) => must(await person.db.from('events').select('id').eq('id', id)) as unknown[];
    const [open] = await cast(await hero(), { reversed_at_cast: true });
    expect(open!.audience).toBe('all');
    expect(await readBy(world.playerB, open!.id)).toHaveLength(1);
    expect(await readBy(world.outsider, open!.id)).toEqual([]);
    const waiting = await hero({ approval: 'pending' });
    for (const person of [world.playerA, world.gm]) {
      const request = crypto.randomUUID();
      const refused = await tagged(person, 'character.castSpell', request).rpc('cast_spell', { actor: waiting, spell: 'unmake-fear', spell_level: 1, change: 1, reversed_at_cast: true });
      expect(refused.error).toMatchObject({ code: '42501' });
      expect(await linesOf(request)).toEqual([]);
    }
  });
});
