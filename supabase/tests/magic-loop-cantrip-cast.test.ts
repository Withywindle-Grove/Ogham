// The magic loop, MG3 (#667): Cast on an always-ready cantrip (supabase/migrations/20261205120000_magic_loop_cantrip_cast.sql;
// docs/specs/magic-loop.md, SB-1, SB-4, SB-5, SB-7). TEST project only; invented names (Wren's glimmers Reed hum and
// Mud wink, the level 1 spell Mire lamp).
//   Purpose:
//   1. An always-ready cantrip (level 0, in the book, not ready) casts, is logged under the command, and Undo gives it
//      back, logged too; with no uses a day it is never refused for a count.
//   2. A spell above level 0 that is not ready, and a level-0 spell not in the book, are still refused.
//   3. With uses a day the cast stops at the limit and Undo gives one back; a limit out of bounds, or passed above
//      level 0, is refused and changes nothing (SB-5).
//   4. A prepared cantrip still counts against the ready list and is spent at its last casting (SB-7).
//   5. Another player and an outsider cannot cast another's cantrip, and a refusal is not logged.
//   6. A character with no play row yet gets one with its first cast.
//   7. The GM's set with no casts given (the rest's, with none) clears the cantrip's uses (SB-4).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;

const cast = (person: Person, spell: string, level: number, change: number, usesPerDay: number | null = null, type = change > 0 ? 'character.castSpell' : 'character.uncastSpell', requestId = crypto.randomUUID()) =>
  taggedDb(person.db as unknown as Db, { type, level: 'simple', requestId }).rpc('cast_spell', {
    actor: world.wrenId,
    spell,
    spell_level: level,
    change,
    ...(usesPerDay === null ? {} : { uses_per_day: usesPerDay }),
  });
const castsNow = async () => (must(await world.admin.from('character_play').select('spells_cast').eq('actor_id', world.wrenId).single()) as { spells_cast: Record<string, number> }).spells_cast;
const readyAs = (prepared: unknown, spellsCast: unknown = {}) =>
  world.admin.from('character_play').upsert({ actor_id: world.wrenId, campaign_id: world.campaignId, prepared, chosen: null, spells_cast: spellsCast }).select('actor_id');
const eventsOf = async (requestId: string) => must(await world.admin.from('events').select('type').eq('request_id', requestId)) as { type: string }[];

beforeAll(async () => {
  world = await buildWorld();
  must(await world.admin.from('actors').update({ spell_book: ['reed-hum', 'mud-wink', 'mire-lamp'] }).eq('id', world.wrenId).select('id'));
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('1. and 2. at will', () => {
  it('casts a book cantrip that is not ready, logged; Undo gives it back, logged; never refused for a count', async () => {
    must(await readyAs([{ spell: 'mire-lamp', level: 1 }]));
    const castId = crypto.randomUUID();
    expect(must(await cast(world.playerA, 'reed-hum', 0, 1, null, 'character.castSpell', castId))).toEqual({ '0:reed-hum': 1 });
    expect((await eventsOf(castId)).map((e) => e.type)).toEqual(['character.castSpell']);
    must(await cast(world.gm, 'reed-hum', 0, 1));
    const undoId = crypto.randomUUID();
    expect(must(await cast(world.playerA, 'reed-hum', 0, -1, null, 'character.uncastSpell', undoId))).toEqual({ '0:reed-hum': 1 });
    expect((await eventsOf(undoId)).map((e) => e.type)).toEqual(['character.uncastSpell']);
    // A count at the column's limit is never a refusal.
    must(await readyAs([{ spell: 'mire-lamp', level: 1 }], { '0:reed-hum': 999 }));
    expect(must(await cast(world.playerA, 'reed-hum', 0, 1))).toEqual({ '0:reed-hum': 999 });
  });

  it('still refuses a spell above level 0 that is not ready, and a level-0 spell not in the book', async () => {
    must(await readyAs([]));
    expect((await cast(world.playerA, 'mud-wink', 1, 1)).error?.message).toBe("That spell isn't ready.");
    expect((await cast(world.playerA, 'spark-of-the-fen', 0, 1)).error?.message).toBe("That spell isn't ready.");
    expect(await castsNow()).toEqual({});
  });
});

describe('3. uses a day (SB-5)', () => {
  it('stops at the limit; Undo gives one back', async () => {
    must(await readyAs([]));
    must(await cast(world.playerA, 'mud-wink', 0, 1, 2));
    expect(must(await cast(world.playerA, 'mud-wink', 0, 1, 2))).toEqual({ '0:mud-wink': 2 });
    expect((await cast(world.playerA, 'mud-wink', 0, 1, 2)).error?.message).toBe('Every casting of that spell is spent.');
    expect(must(await cast(world.playerA, 'mud-wink', 0, -1, 2))).toEqual({ '0:mud-wink': 1 });
  });

  it('refuses a limit out of bounds, or one passed above level 0, and changes nothing', async () => {
    must(await readyAs([{ spell: 'mire-lamp', level: 1 }]));
    expect((await cast(world.playerA, 'mud-wink', 0, 1, 0)).error?.message).toBe('Uses a day must be a whole number from 1 to 99.');
    expect((await cast(world.playerA, 'mud-wink', 0, 1, 100)).error?.message).toBe('Uses a day must be a whole number from 1 to 99.');
    expect((await cast(world.playerA, 'mire-lamp', 1, 1, 2)).error?.message).toBe('Only a level 0 spell has uses a day.');
    expect(await castsNow()).toEqual({});
  });
});

describe('4. a prepared cantrip (SB-7)', () => {
  it('counts against the ready list and is spent at its last casting', async () => {
    must(await readyAs([{ spell: 'reed-hum', level: 0 }]));
    expect(must(await cast(world.playerA, 'reed-hum', 0, 1))).toEqual({ '0:reed-hum': 1 });
    expect((await cast(world.playerA, 'reed-hum', 0, 1)).error?.message).toBe('Every casting of that spell is spent.');
  });
});

describe('5. who may cast', () => {
  it('another player and an outsider are refused, and nothing is logged', async () => {
    must(await readyAs([]));
    for (const person of [world.playerB, world.outsider]) {
      const requestId = crypto.randomUUID();
      expect((await cast(person, 'reed-hum', 0, 1, null, 'character.castSpell', requestId)).error?.code).toBe('42501');
      expect(await eventsOf(requestId)).toEqual([]);
    }
    expect(await castsNow()).toEqual({});
  });
});

describe('6. no play row yet', () => {
  it('the first cast makes the row', async () => {
    must(await world.admin.from('character_play').delete().eq('actor_id', world.wrenId).select('actor_id'));
    expect(must(await cast(world.playerA, 'reed-hum', 0, 1, 3))).toEqual({ '0:reed-hum': 1 });
    expect(await castsNow()).toEqual({ '0:reed-hum': 1 });
  });
});

describe('7. the rest (SB-4)', () => {
  it("the GM's set with no casts clears the cantrip's uses", async () => {
    must(await readyAs([{ spell: 'mire-lamp', level: 1 }]));
    must(await cast(world.playerA, 'mud-wink', 0, 1, 1));
    expect((await taggedDb(world.gm.db as unknown as Db, { type: 'character.setSpells', level: 'simple' }).rpc('set_spells', { actor: world.wrenId, new_ready: [{ spell: 'mire-lamp', level: 1 }] as never, new_chosen: null as never, new_cast: {} as never })).error).toBeNull();
    expect(await castsNow()).toEqual({});
  });
});
