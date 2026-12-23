// M8 of the Scene build, part 2 (#1661; migration 20261223140000_m8s_1661_suggestions.sql): a player's suggestions. The
// rules people meet through the app are the shared scenarios' (src/testing/scenarios/sceneSuggestions.scenario.ts, run on
// this database by scenarios.test.ts). Here: what only the real database can answer. A local stack or the TEST project;
// invented names.
//   Purpose:
//   1. Nobody writes a suggestion or a mark of putting one away directly, and the functions' inner parts can't be called
//      by a signed-in person.
//   2. A co-player who is not the caller finds nothing of one through any table joined to it.
//   3. Two devices of one player that send at once leave them one suggestion; a send repeated (a retry) makes one.
//   4. What is sent is read strictly: a rest or a wait of another kind, a path too long or off the map is refused, and
//      the feet are the database's own whatever the app sends.
//   5. By the database's own door too, a person undoes what they did and nobody else's: the GM not a player's send nor
//      the caller's putting away, no player the GM's.
//   6. A player who has left the campaign neither sends nor reads one, and theirs is no longer read by anyone.
//   7. In a retired campaign nobody suggests, passes on or puts away, and one is still read.
//   8. A change of caller hands what stands to the new one.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import type { CharacterRef } from '../../src/modules/characters/commands.ts';
import { loadSceneSuggestions, passOnSceneSuggestion, putAwaySceneSuggestion, sendSceneSuggestion } from '../../src/modules/expedition/sceneSuggestions.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let c = '';
let grid = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
const run = async <I, T, O>(person: Person, command: Command<I, T, O>, input: I, requestId?: string) =>
  runCommand(registry, asDb(person), await userOf(person), command, input, requestId ? { requestId } : {});
const stored = async (table: string, match: Row = {}) => must(await world.admin.from(table).select('*').match({ campaign_id: c, ...match })) as Row[];
const refFor = (id: string, person: Person): CharacterRef => ({ id, campaignId: c, ownerType: 'user', ownerUserId: person.id, approval: 'approved', archived: false });
const wren = () => refFor(world.wrenId, world.playerA);
/** Player B, as Ash, asks the database itself. */
const send = (what: Row) => world.playerB.db.rpc('send_scene_suggestion', { actor: world.ashId, what });
const sent = async (what: Row = { kind: 'wait', wait: 'dusk' }) => {
  const made = await send(what);
  if (made.error) throw made.error;
  return (made.data as { id: string }).id;
};
const on = (id: string, caller: CharacterRef | null) => ({ suggestion: { id, campaignId: c, mine: false }, caller });
const readBy = async (person: Person) => ((await loadSceneSuggestions(asDb(person), c)) ?? []).map((s) => s.id);

beforeAll(async () => {
  world = await buildWorld();
  c = world.campaignId;
  must(await world.admin.from('campaigns').update({ settings: { caller: world.wrenId } }).eq('id', c).select('id'));
  const asset = must(await world.admin.from('assets').insert({ campaign_id: c, kind: 'map', name: 'The cellar plan', visibility: 'gm' }).select('id').single()).id as string;
  const place = must(await world.admin.from('places').insert({ campaign_id: c, name: 'The Lamp Cellar', map_asset_id: asset }).select('id').single()).id as string;
  const made = await world.gm.db.rpc('add_level_grid', { place, asset, width: 10, height: 8, feet: 5, pixels: 70 });
  if (made.error) throw made.error;
  grid = (made.data as { id: string }).id;
  const shown = await world.gm.db.rpc('reveal_grid', { grid, squares: Array.from({ length: 80 }, (_, i) => [i % 10, Math.floor(i / 10)]) });
  if (shown.error) throw shown.error;
}, 120_000);

beforeEach(async () => {
  must(await world.admin.from('scene_suggestions').delete().eq('campaign_id', c).select('id'));
});

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('suggestions, in the database', () => {
  it('takes no direct write from anyone signed in, and keeps its inner functions to itself', async () => {
    const id = await sent();
    const away = must(await world.admin.from('scene_suggestions_put_away').insert({ campaign_id: c, suggestion_id: id, by_user_id: world.playerB.id, by_gm: false }).select('id').single()).id as string;
    for (const person of [world.playerA, world.playerB, world.gm, world.outsider]) {
      const code = async (asking: PromiseLike<{ error: { code?: string } | null }>) => (await asking).error?.code;
      expect(await code(person.db.from('scene_suggestions').insert({ campaign_id: c, player_user_id: person.id, actor_id: world.ashId, kind: 'wait', wait_for: 'dusk' }).select('id'))).toBe('42501');
      expect(await code(person.db.from('scene_suggestions').delete().eq('id', id).select('id'))).toBe('42501');
      expect(await code(person.db.from('scene_suggestions_put_away').insert({ campaign_id: c, suggestion_id: id, by_user_id: person.id, by_gm: false }).select('id'))).toBe('42501');
      expect(await code(person.db.from('scene_suggestions_put_away').delete().eq('id', away).select('id'))).toBe('42501');
      // An update is refused, or finds no row it may take; the rows below are whole.
      await person.db.from('scene_suggestions').update({ undone: true, to_gm: true }).eq('id', id).select('id');
      await person.db.from('scene_suggestions_put_away').update({ undone: true }).eq('id', away).select('id');
    }
    // Of the inner functions, a signed-in person may run only those the access rules themselves call.
    const inner = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as fn, has_function_privilege('authenticated', p.oid, 'EXECUTE') as signed_in, has_function_privilege('anon', p.oid, 'EXECUTE') as signed_out
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'private' and (p.proname ~ 'scene_suggestion' or p.proname in ('scene_player_group', 'scene_caller', 'suggested_travel', 'undoes_own_suggestion')) order by 1`,
      ),
    ) as { fn: string; signed_in: boolean; signed_out: boolean }[];
    expect(inner).toHaveLength(13);
    expect(inner.filter((f) => f.signed_in).map((f) => f.fn)).toEqual(['scene_caller', 'scene_player_group', 'scene_suggestion_endings', 'undoes_own_suggestion']);
    expect(inner.filter((f) => f.signed_out)).toEqual([]);
    expect(await stored('scene_suggestions')).toMatchObject([{ id, undone: false, to_gm: false, ended_at: null }]);
    expect(await stored('scene_suggestions_put_away')).toMatchObject([{ id: away, undone: false }]);
  });

  it("gives a co-player nothing of the caller's own, through any table joined to it", async () => {
    const own = await world.playerA.db.rpc('send_scene_suggestion', { actor: world.wrenId, what: { kind: 'wait', wait: 'dawn' } });
    if (own.error) throw own.error;
    const { db } = world.playerB;
    expect(must(await db.from('scene_suggestions').select('*'))).toEqual([]);
    expect(must(await db.from('campaigns').select('id, scene_suggestions(id)').eq('id', c))).toEqual([{ id: c, scene_suggestions: [] }]);
    expect(must(await db.from('actors').select('id, scene_suggestions(id)').eq('id', world.wrenId))).toEqual([{ id: world.wrenId, scene_suggestions: [] }]);
    const theirs = (own.data as { id: string }).id;
    const line = (person: Person) => person.db.from('events').select('target_table').eq('target_id', theirs);
    expect([must(await line(world.playerA)), must(await line(world.gm))]).toEqual([[{ target_table: 'scene_suggestions' }], [{ target_table: 'scene_suggestions' }]]);
    expect(must(await line(world.playerB))).toEqual([]);
  });

  it('leaves one suggestion of two sent at once, and of one sent twice', async () => {
    const both = await Promise.all([send({ kind: 'wait', wait: 'dusk' }), send({ kind: 'wait', wait: 'dawn' })]);
    expect(both.map((r) => r.error)).toEqual([null, null]);
    expect((await stored('scene_suggestions')).map((s) => s.ended_by).sort()).toEqual(['replaced', null].sort());
    expect(await readBy(world.playerB)).toHaveLength(1);

    must(await world.admin.from('scene_suggestions').delete().eq('campaign_id', c).select('id'));
    const requestId = crypto.randomUUID();
    const input = { character: refFor(world.ashId, world.playerB), what: { kind: 'wait' as const, wait: 'hour' as const } };
    const [first, second] = [await run(world.playerB, sendSceneSuggestion, input, requestId), await run(world.playerB, sendSceneSuggestion, input, requestId)];
    expect(first.ok && second.ok && second.value).toBe(first.ok && first.value);
    expect(await stored('scene_suggestions')).toHaveLength(1);
    expect(must(await world.admin.from('events').select('type').eq('request_id', requestId))).toEqual([{ type: 'sceneSuggestion.send' }]);
  });

  it('reads what is sent strictly, and works out the feet itself', async () => {
    const walk = (length: number) => Array.from({ length }, (_, i) => [i % 2, 0]);
    const unsure = 'Suggest a rest, a wait or a way on.';
    const refused: [unknown, string][] = [
      [{}, unsure],
      [{ kind: 'dance' }, unsure],
      [{ kind: 'rest' }, unsure],
      [{ kind: 'rest', rest: 'week' }, unsure],
      [{ kind: 'wait', wait: 'noon' }, unsure],
      [{ kind: 'travel' }, unsure],
      [{ kind: 'travel', way: null }, "That way isn't open to your group."],
      [{ kind: 'travel', path: [[1, 1]] }, "That path isn't on a map."],
      [{ kind: 'travel', grid, path: [] }, "That path isn't on this map."],
      [{ kind: 'travel', grid, path: walk(501) }, "That path isn't on this map."],
      [{ kind: 'travel', grid, path: [[9, 7], [10, 7]] }, "That path isn't on this map."],
      [{ kind: 'travel', grid, path: [[1, 1]], doors: [[3, 3]] }, "Those doors aren't on the path."],
    ];
    for (const [what, words] of refused) expect((await send(what as Row)).error?.message, JSON.stringify(what).slice(0, 60)).toBe(words);
    expect(await stored('scene_suggestions')).toEqual([]);

    await sent({ kind: 'travel', grid, path: walk(500), feet: 1, to_gm: true });
    expect(await stored('scene_suggestions')).toMatchObject([{ feet: 2500, to_gm: false, doors: [], route_id: null, way_by: null }]);
  });

  it("lets each person undo what they did and nobody else's, by the database's own door", async () => {
    // Each Undo goes through the same call, so the one that works shows that the others are refused for whose they are.
    const undo = async (person: Person, targetId: unknown) => {
      const [line] = await stored('events', { target_id: targetId });
      return (await person.db.rpc('undo_request', { event_id: line!.id })).error?.code ?? 'undone';
    };
    const made = await run(world.playerB, sendSceneSuggestion, { character: refFor(world.ashId, world.playerB), what: { kind: 'wait', wait: 'dusk' } });
    const id = made.ok ? made.value : '';
    expect((await run(world.playerA, putAwaySceneSuggestion, on(id, wren()))).ok).toBe(true);
    expect((await run(world.gm, putAwaySceneSuggestion, on(id, null))).ok).toBe(true);
    const aways = await stored('scene_suggestions_put_away');
    const [callers, gms] = [aways.find((a) => !a.by_gm)!, aways.find((a) => a.by_gm)!];

    expect([await undo(world.gm, id), await undo(world.playerA, id)]).toEqual(['42501', '42501']);
    expect([await undo(world.gm, callers.id), await undo(world.playerB, callers.id)]).toEqual(['42501', '42501']);
    expect([await undo(world.playerA, gms.id), await undo(world.playerB, gms.id)]).toEqual(['42501', '42501']);
    expect([await stored('scene_suggestions'), await stored('scene_suggestions_put_away', { undone: false })]).toMatchObject([[{ undone: false, ended_at: null }], [{}, {}]]);

    expect([await undo(world.gm, gms.id), await undo(world.playerA, callers.id), await undo(world.playerB, id)]).toEqual(['undone', 'undone', 'undone']);
    expect([await stored('scene_suggestions'), await stored('scene_suggestions_put_away', { undone: false })]).toMatchObject([[{ undone: true }], []]);
  });

  it("refuses the GM's Undo of a send that named no command", async () => {
    const id = await sent();
    const [line] = await stored('events', { target_id: id });
    await world.gm.db.rpc('undo_request', { event_id: line!.id });
    expect(await stored('scene_suggestions')).toMatchObject([{ undone: false, ended_at: null }]);
  });

  it('takes none from a player who has left, reads them none, and shows theirs to nobody', async () => {
    const id = await sent();
    must(await world.admin.from('members').delete().eq('campaign_id', c).eq('user_id', world.playerB.id).select('user_id'));
    try {
      expect((await send({ kind: 'wait', wait: 'turn' })).error?.code).toBe('42501');
      expect((await world.playerB.db.rpc('put_away_scene_suggestion', { suggestion: id })).error?.code).toBe('42501');
      expect(must(await world.playerB.db.from('scene_suggestions').select('id'))).toEqual([]);
      for (const person of [world.playerB, world.playerA, world.gm]) expect(await readBy(person)).toEqual([]);
    } finally {
      must(await world.admin.from('members').insert({ campaign_id: c, user_id: world.playerB.id, base_role: 'player' }).select('user_id'));
    }
  });

  it('takes nothing in a retired campaign, and still reads one', async () => {
    const id = await sent();
    must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', c).select('id'));
    try {
      expect((await send({ kind: 'wait', wait: 'turn' })).error).not.toBeNull();
      expect((await run(world.playerA, passOnSceneSuggestion, on(id, wren()))).ok).toBe(false);
      expect((await run(world.gm, putAwaySceneSuggestion, on(id, null))).ok).toBe(false);
      expect(await readBy(world.playerA)).toEqual([id]);
    } finally {
      must(await world.admin.from('campaigns').update({ retired_at: null }).eq('id', c).select('id'));
    }
  });

  it('hands what stands to a new caller, and with none to the GM', async () => {
    const own = await world.playerA.db.rpc('send_scene_suggestion', { actor: world.wrenId, what: { kind: 'wait', wait: 'dawn' } });
    if (own.error) throw own.error;
    const wrens = (own.data as { id: string }).id;
    const ashs = await sent();
    const settings = async (caller: string | null) => must(await world.admin.from('campaigns').update({ settings: { caller } }).eq('id', c).select('id'));
    try {
      await settings(world.ashId);
      expect([await readBy(world.playerA), await readBy(world.playerB)]).toEqual([[wrens], [ashs, wrens]]);
      await settings(null);
      expect([await readBy(world.playerA), await readBy(world.playerB)]).toEqual([[wrens], [ashs]]);
      expect(((await loadSceneSuggestions(asDb(world.gm), c)) ?? []).map((s) => s.to)).toEqual(['gm', 'gm']);
    } finally {
      await settings(world.wrenId);
    }
  });
});
