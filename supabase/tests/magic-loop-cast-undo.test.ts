// The magic loop's review fixes 1, 7 and 8 (PR #670; supabase/migrations/20261206130000_magic_loop_cast_undo.sql).
// TEST project only; invented names (Wren's glimmers Reed hum and Spark of the Fen, its light type "fen-glow", Wren's
// rushlights, Ash who is handed them).
//   Purpose:
//   1. The first cast of an always-ready glimmer makes the character's play row apart from the cast (a line of its
//      own, never the cast's), so the log's Undo of the cast is no longer refused: it gives the cast back, for the
//      player and for the GM, and with a light too.
//   2. The toast's Undo and the log's Undo give a rushlight back with the same time: relit from now with the time it
//      had left at the cast, the spell's burn kept off it (the clock moves before and after the cast).
//   3. The cast's Undo gives the rushlight back only while Wren still carries its line (hers, approved, at least
//      one); handed on, or not approved, the spell's light goes out and Wren is left unlit, and the line keeps the
//      time the cast kept on it. The log's Undo does the same where it runs.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { advanceTime, toClock, type Clock } from '../../src/modules/expedition/play.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const TURN = 600;
const asDb = (person: Person) => person.db as unknown as Db;

type Light = { line_id: string | null; spell_id: string | null; type_id: string | null; name: string; lit_at: number | null; burn_seconds: number | null; left_seconds: number | null; out_at: number | null; keep_lit: boolean; consumed: boolean; fuel_item: string | null; before_cast: unknown };
type Line = { id: string; type: string; target_table: string; target_id: string; request_id: string | null; before: unknown };
const SPARK = { light_type: 'fen-glow', light_name: 'Spark of the Fen', burn_seconds: 6 * TURN, warn_seconds: TURN };
const UNLIT = { line_id: null, spell_id: null, type_id: null, name: '', lit_at: null, burn_seconds: null, left_seconds: null, out_at: null, keep_lit: false, consumed: false, fuel_item: null, before_cast: null };

const cast = (person: Person, spell: string, change: 1 | -1, light: Partial<typeof SPARK> | null = null, requestId = crypto.randomUUID()) =>
  taggedDb(asDb(person), { type: change > 0 ? 'character.castSpell' : 'character.uncastSpell', level: 'simple', requestId }).rpc('cast_spell', {
    actor: world.wrenId,
    spell,
    spell_level: 0,
    change,
    ...(light ?? {}),
  } as never);
const lightNow = async () => must(await world.admin.from('character_lights').select('*').eq('actor_id', world.wrenId).single()) as unknown as Light;
const lineKept = async (id: string) => must(await world.admin.from('inventory_lines').select('qty, fuel_left_seconds').eq('id', id).single()) as { qty: number; fuel_left_seconds: number | null };
const linesOf = async (requestId: string) => must(await world.admin.from('events').select('id, type, target_table, target_id, request_id, before').eq('request_id', requestId).order('seq')) as Line[];
const castsNow = async () => (must(await world.admin.from('character_play').select('spells_cast').eq('actor_id', world.wrenId).single()) as { spells_cast: Record<string, number> }).spells_cast;
const clockOf = async (): Promise<Clock> => toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', world.campaignId).single()));
const clockNow = async () => (await clockOf()).seconds;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
const turns = async (n: number) => {
  const done = await as(world.gm, advanceTime, { campaignId: world.campaignId, clock: await clockOf(), seconds: n * TURN });
  if (!done.ok) throw new Error(done.message);
};
/** The log's Undo of the cast's first line, by this person. */
const undoFromLog = async (person: Person, requestId: string) => {
  const [first] = await linesOf(requestId);
  return as(person, undoChange, { campaignId: world.campaignId, eventId: first!.id, authorUserId: world.playerA.id });
};
let rushlights: string;
const lightRushlight = (burn: number | null = 6 * TURN) =>
  taggedDb(asDb(world.playerA), { type: 'light.light', level: 'verbose' }).rpc('light_light', {
    actor: world.wrenId,
    line: rushlights,
    light_type: 'rushlight',
    light_name: 'Rushlight',
    burn_seconds: burn as never,
    warn_seconds: TURN,
    consumed: true,
    fuel_item: null as never,
  });
const noPlayRow = async () => must(await world.admin.from('character_play').delete().eq('actor_id', world.wrenId).select('actor_id'));

beforeAll(async () => {
  world = await buildWorld();
  must(await world.admin.from('actors').update({ spell_book: ['spark-of-the-fen', 'reed-hum'] }).eq('id', world.wrenId).select('id'));
  rushlights = (
    must(
      await world.admin
        .from('inventory_lines')
        .insert({ campaign_id: world.campaignId, actor_id: world.wrenId, name: 'Rushlights', category: 'light', weight_coin: 1, stack: 1, qty: 3, how_got: 'found', item_data: { lightTypeId: 'rushlight' } })
        .select('id')
        .single(),
    ) as { id: string }
  ).id;
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);
beforeEach(async () => {
  // Each test starts with Wren's light unlit, nothing cast, and the rushlights hers, approved, keeping no time.
  must(await world.admin.from('character_lights').update(UNLIT).eq('actor_id', world.wrenId).select('id'));
  must(await world.admin.from('character_play').upsert({ actor_id: world.wrenId, campaign_id: world.campaignId, prepared: [], chosen: null, spells_cast: {} }).select('actor_id'));
  must(await world.admin.from('inventory_lines').update({ actor_id: world.wrenId, approval: 'approved', fuel_left_seconds: null, qty: 3 }).eq('id', rushlights).select('id'));
});

describe('1. the first cast, which makes the play row', () => {
  it("makes the row on a line of its own; the cast's lines are changes only, and the player's log Undo gives it back", async () => {
    await noPlayRow();
    const requestId = crypto.randomUUID();
    expect(must(await cast(world.playerA, 'reed-hum', 1, null, requestId))).toEqual({ '0:reed-hum': 1 });
    const lines = await linesOf(requestId);
    expect(lines.map((l) => l.type)).toEqual(['character.castSpell']);
    expect(lines.every((l) => l.before !== null)).toBe(true);
    const made = must(await world.admin.from('events').select('type, request_id').eq('target_table', 'character_play').eq('target_id', world.wrenId).is('before', null).order('seq')) as { type: string; request_id: string | null }[];
    expect(made.at(-1)?.type).toBe('character_play.insert');
    expect(made.at(-1)?.request_id).not.toBe(requestId);
    expect(await undoFromLog(world.playerA, requestId)).toMatchObject({ ok: true });
    expect(await castsNow()).toEqual({});
  });

  it("the GM's log Undo gives it back too", async () => {
    await noPlayRow();
    const requestId = crypto.randomUUID();
    must(await cast(world.playerA, 'reed-hum', 1, null, requestId));
    expect(await undoFromLog(world.gm, requestId)).toMatchObject({ ok: true });
    expect(await castsNow()).toEqual({});
  });

  it('with a light: the log Undo puts the cast back and gives the rushlight back', async () => {
    must(await lightRushlight());
    await noPlayRow();
    const requestId = crypto.randomUUID();
    must(await cast(world.playerA, 'spark-of-the-fen', 1, SPARK, requestId));
    expect(await undoFromLog(world.playerA, requestId)).toMatchObject({ ok: true });
    expect(await castsNow()).toEqual({});
    expect(await lightNow()).toMatchObject({ line_id: rushlights, spell_id: null, type_id: 'rushlight', before_cast: null });
  });
});

describe('2. both Undos give the rushlight the same time', () => {
  // Lit for 6 turns, 2 turns pass, the cast keeps 4; 1 more turn passes under the spell, which the rushlight keeps.
  const castAfterTwoTurns = async () => {
    must(await lightRushlight());
    await turns(2);
    const requestId = crypto.randomUUID();
    must(await cast(world.playerA, 'spark-of-the-fen', 1, SPARK, requestId));
    await turns(1);
    return requestId;
  };

  it("the toast's Undo relights it from now with the 4 turns it had left", async () => {
    await castAfterTwoTurns();
    must(await cast(world.playerA, 'spark-of-the-fen', -1));
    expect(await lightNow()).toMatchObject({ line_id: rushlights, spell_id: null, lit_at: await clockNow(), burn_seconds: 4 * TURN, left_seconds: null, before_cast: null });
    expect((await lineKept(rushlights)).fuel_left_seconds).toBeNull();
  });

  it("the player's log Undo does the same", async () => {
    const requestId = await castAfterTwoTurns();
    expect(await undoFromLog(world.playerA, requestId)).toMatchObject({ ok: true });
    expect(await lightNow()).toMatchObject({ line_id: rushlights, spell_id: null, lit_at: await clockNow(), burn_seconds: 4 * TURN, left_seconds: null, before_cast: null });
    expect((await lineKept(rushlights)).fuel_left_seconds).toBeNull();
  });

  it("the GM's log Undo does the same", async () => {
    const requestId = await castAfterTwoTurns();
    expect(await undoFromLog(world.gm, requestId)).toMatchObject({ ok: true });
    expect(await lightNow()).toMatchObject({ line_id: rushlights, lit_at: await clockNow(), burn_seconds: 4 * TURN });
  });
});

describe('3. the rushlight is no longer carried', () => {
  it("handed on: the cast's Undo leaves Wren unlit, and the line keeps the time the cast kept on it", async () => {
    must(await lightRushlight());
    must(await cast(world.playerA, 'spark-of-the-fen', 1, SPARK));
    must(await world.admin.from('inventory_lines').update({ actor_id: world.ashId }).eq('id', rushlights).select('id'));
    must(await cast(world.playerA, 'spark-of-the-fen', -1));
    expect(await lightNow()).toMatchObject(UNLIT);
    expect((await lineKept(rushlights)).fuel_left_seconds).toBe(6 * TURN);
    expect(await castsNow()).toEqual({});
  });

  it("not approved: the cast's Undo leaves Wren unlit", async () => {
    must(await lightRushlight());
    must(await cast(world.playerA, 'spark-of-the-fen', 1, SPARK));
    must(await world.admin.from('inventory_lines').update({ approval: 'pending' }).eq('id', rushlights).select('id'));
    must(await cast(world.playerA, 'spark-of-the-fen', -1));
    expect(await lightNow()).toMatchObject(UNLIT);
  });

  it("handed on, a rushlight that kept no time: the player's log Undo leaves Wren unlit too", async () => {
    // Lit with no length, it keeps no time on its line, so the cast changes only the light and the play row.
    must(await lightRushlight(null));
    const requestId = crypto.randomUUID();
    must(await cast(world.playerA, 'spark-of-the-fen', 1, SPARK, requestId));
    must(await world.admin.from('inventory_lines').update({ actor_id: world.ashId }).eq('id', rushlights).select('id'));
    expect(await undoFromLog(world.playerA, requestId)).toMatchObject({ ok: true });
    expect(await lightNow()).toMatchObject(UNLIT);
    expect(await castsNow()).toEqual({});
  });

  it("handed on with the time the cast kept on it: the player's log Undo is refused (it would change Ash's line)", async () => {
    must(await lightRushlight());
    const requestId = crypto.randomUUID();
    must(await cast(world.playerA, 'spark-of-the-fen', 1, SPARK, requestId));
    must(await world.admin.from('inventory_lines').update({ actor_id: world.ashId }).eq('id', rushlights).select('id'));
    expect(await undoFromLog(world.playerA, requestId)).toMatchObject({ ok: false });
    expect(await lightNow()).toMatchObject({ spell_id: 'spark-of-the-fen' });
  });
});
