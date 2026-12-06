// The magic loop, MG6 (#668): a cast that starts a light (supabase/migrations/20261206120000_magic_loop_cast_light.sql;
// docs/specs/magic-loop.md, SB-2, SB-8, SB-9; 11 G-113). TEST project only; invented names (Wren's glimmer Spark of the
// Fen, its light type "fen-glow", Wren's rushlights).
//   Purpose:
//   1. A cast with a light lights the caster's light with no item line, at the clock's time, for the length passed,
//      logged under the cast's command; with no length it burns until put out.
//   2. A rushlight lit before is put out with its time kept on its line; the cast's Undo puts the spell's light out
//      and relights the rushlight with that time, its line keeping none; the log's Undo of the cast does the same.
//   3. After the spell's light, the rushlight lit again burns on from its kept time, and the spell's marks go.
//   4. The clock burns a light with no line out (nothing is used up, Keep lit relights nothing), and Refill refuses it.
//   5. A cast with no light (any other spell; the reversed form, for which the app passes none) leaves the light as it is.
//   6. Another player and an outsider cannot cast with a light for another's character: the light is unchanged.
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
const SPARK = { light_type: 'fen-glow', light_name: 'Spark of the Fen', burn_seconds: 6 * TURN, warn_seconds: TURN };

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
const eventsOf = async (requestId: string) => must(await world.admin.from('events').select('id, type, target_table').eq('request_id', requestId).order('seq')) as { id: string; type: string; target_table: string }[];
const clockOf = async (): Promise<Clock> => toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', world.campaignId).single()));
const clockNow = async () => (await clockOf()).seconds;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
const turns = async (n: number) => {
  const done = await as(world.gm, advanceTime, { campaignId: world.campaignId, clock: await clockOf(), seconds: n * TURN });
  if (!done.ok) throw new Error(done.message);
};
let rushlights: string;
const lightRushlight = () =>
  taggedDb(asDb(world.playerA), { type: 'light.light', level: 'verbose' }).rpc('light_light', {
    actor: world.wrenId,
    line: rushlights,
    light_type: 'rushlight',
    light_name: 'Rushlight',
    burn_seconds: 6 * TURN,
    warn_seconds: TURN,
    consumed: true,
    fuel_item: null as never,
  });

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
  // Each test starts with Wren's light unlit, nothing cast and the rushlights' line keeping no time.
  must(
    await world.admin
      .from('character_lights')
      .update({ line_id: null, spell_id: null, type_id: null, name: '', lit_at: null, burn_seconds: null, full_seconds: null, warn_seconds: null, left_seconds: null, consumed: false, fuel_item: null, keep_lit: false, out_at: null, before_cast: null })
      .eq('actor_id', world.wrenId)
      .select('id'),
  );
  must(await world.admin.from('character_play').upsert({ actor_id: world.wrenId, campaign_id: world.campaignId, prepared: [], chosen: null, spells_cast: {} }).select('actor_id'));
  must(await world.admin.from('inventory_lines').update({ fuel_left_seconds: null, qty: 3 }).eq('id', rushlights).select('id'));
});

describe('1. a cast lights the caster light', () => {
  it('with no item line, at the clock, for the length passed; logged under the cast', async () => {
    const at = await clockNow();
    const requestId = crypto.randomUUID();
    must(await cast(world.playerA, 'spark-of-the-fen', 1, SPARK, requestId));
    expect(await lightNow()).toMatchObject({ line_id: null, spell_id: 'spark-of-the-fen', type_id: 'fen-glow', name: 'Spark of the Fen', lit_at: at, burn_seconds: 6 * TURN, consumed: false, fuel_item: null, keep_lit: false, out_at: null });
    expect(new Set((await eventsOf(requestId)).map((e) => e.type))).toEqual(new Set(['character.castSpell']));
  });

  it('with no length, it burns until put out', async () => {
    must(await cast(world.playerA, 'spark-of-the-fen', 1, { light_type: 'fen-glow', light_name: 'Spark of the Fen' }));
    expect(await lightNow()).toMatchObject({ spell_id: 'spark-of-the-fen', burn_seconds: null });
  });
});

describe('2. and 3. a rushlight lit before', () => {
  it('is put out with its time kept; the cast Undo relights it with that time', async () => {
    must(await lightRushlight());
    await turns(2);
    must(await cast(world.playerA, 'spark-of-the-fen', 1, SPARK));
    expect(await lineKept(rushlights)).toEqual({ qty: 3, fuel_left_seconds: 4 * TURN });
    must(await cast(world.playerA, 'spark-of-the-fen', -1));
    expect(await lightNow()).toMatchObject({ line_id: rushlights, spell_id: null, type_id: 'rushlight', name: 'Rushlight', lit_at: await clockNow(), burn_seconds: 4 * TURN, consumed: true, before_cast: null });
    expect((await lineKept(rushlights)).fuel_left_seconds).toBeNull();
  });

  it('the log Undo of the cast gives the rushlight back too', async () => {
    must(await lightRushlight());
    const requestId = crypto.randomUUID();
    must(await cast(world.playerA, 'spark-of-the-fen', 1, SPARK, requestId));
    const [first] = await eventsOf(requestId);
    const undone = await as(world.playerA, undoChange, { campaignId: world.campaignId, eventId: first!.id, authorUserId: world.playerA.id });
    expect(undone).toMatchObject({ ok: true });
    expect(await lightNow()).toMatchObject({ line_id: rushlights, spell_id: null, type_id: 'rushlight' });
    expect((await lineKept(rushlights)).fuel_left_seconds).toBeNull();
  });

  it('lit again after the spell, it burns on from its kept time, and the spell marks go', async () => {
    must(await lightRushlight());
    await turns(1);
    must(await cast(world.playerA, 'spark-of-the-fen', 1, SPARK));
    must(await lightRushlight());
    expect(await lightNow()).toMatchObject({ line_id: rushlights, spell_id: null, burn_seconds: 5 * TURN, before_cast: null });
    expect((await lineKept(rushlights)).fuel_left_seconds).toBeNull();
  });
});

describe('4. the clock and a light with no line', () => {
  it('burns it out, uses nothing up and relights nothing with Keep lit; Refill refuses it', async () => {
    must(await cast(world.playerA, 'spark-of-the-fen', 1, SPARK));
    must(await taggedDb(asDb(world.playerA), { type: 'light.keepLit', level: 'verbose' }).rpc('keep_light_lit', { actor: world.wrenId, keep: true }));
    const start = await clockNow();
    await turns(7);
    expect(await lightNow()).toMatchObject({ line_id: null, spell_id: 'spark-of-the-fen', lit_at: null, out_at: start + 6 * TURN });
    expect(await lineKept(rushlights)).toEqual({ qty: 3, fuel_left_seconds: null });
    expect((await taggedDb(asDb(world.playerA), { type: 'light.refill', level: 'simple' }).rpc('refill_light', { actor: world.wrenId })).error?.message).toBe("That light doesn't take fuel.");
  });
});

describe('5. a cast with no light', () => {
  it('leaves the light as it is', async () => {
    must(await lightRushlight());
    const before = await lightNow();
    must(await cast(world.playerA, 'reed-hum', 1));
    must(await cast(world.playerA, 'spark-of-the-fen', 1));
    expect(await lightNow()).toEqual(before);
  });
});

describe('6. who may light', () => {
  it('another player and an outsider are refused, and the light is unchanged', async () => {
    const before = await lightNow();
    for (const person of [world.playerB, world.outsider]) {
      expect((await cast(person, 'spark-of-the-fen', 1, SPARK)).error?.code).toBe('42501');
    }
    expect(await lightNow()).toEqual(before);
  });
});
