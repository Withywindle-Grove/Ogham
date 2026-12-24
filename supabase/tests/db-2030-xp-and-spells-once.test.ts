// Issue #2030: giving XP and casting a spell apply once when their request arrives twice under one request id
// (public.give_xp, public.cast_spell; supabase/migrations/…_db_2030_xp_and_spells_once.sql).
// TEST project or CI's local database; invented names.
//   Purpose:
//   1. Two overlapping copies of one gift of XP raise each character once, and both answer with every character named,
//      in the order named, one who gains nothing included; so does a copy sent again later.
//   2. Two overlapping copies of one cast count one casting when more are left, and both answer with the same count; a
//      copy sent again later counts nothing, also when that cast made the caster's play row.
//   3. Two requests still apply twice: two gifts, two casts, and a cast and its giving back.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sendTwiceAtOnce, tagged } from './sendTwice.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

const setXp = async (actor: string, xp: number) => must(await world.admin.from('actors').update({ classes: [{ classRef: 'lantern-warden', level: 1, xp }] }).eq('id', actor).select('id'));
const xpOf = async (actor: string) => (must(await world.admin.from('actors').select('classes').eq('id', actor).single()).classes as { xp: number }[]).map((c) => c.xp);
const give = (requestId: string, gives: { actor: string; gains: number[] }[]) => tagged(world.gm, 'xp.give', requestId).rpc('give_xp', { campaign: world.campaignId, gives });

const ready = async (times: number) =>
  must(
    await world.admin
      .from('character_play')
      .upsert({ actor_id: world.wrenId, campaign_id: world.campaignId, prepared: Array.from({ length: times }, () => ({ spell: 'mire-lamp', level: 1 })), chosen: null, spells_cast: {} })
      .select('actor_id'),
  );
const cast = (requestId: string, change = 1, spell = 'mire-lamp', level = 1) =>
  tagged(world.playerA, change > 0 ? 'character.castSpell' : 'character.uncastSpell', requestId).rpc('cast_spell', { actor: world.wrenId, spell, spell_level: level, change });
const castsNow = async () => must(await world.admin.from('character_play').select('spells_cast').eq('actor_id', world.wrenId).single()).spells_cast;

describe('1. one gift of XP', () => {
  it('sent twice at once, then again, raises each character once with one answer', async () => {
    await setXp(world.wrenId, 100);
    await setXp(world.ashId, 40);
    const requestId = crypto.randomUUID();
    // Ash is named first and gains nothing.
    const gives = [{ actor: world.ashId, gains: [0] }, { actor: world.wrenId, gains: [25] }];
    const answers = await sendTwiceAtOnce(`public.actors where id = '${world.wrenId}'`, () => give(requestId, gives));
    const named = [world.ashId, world.wrenId];
    expect(answers).toEqual([named, named]);
    expect(must(await give(requestId, gives))).toEqual(named);
    expect(await xpOf(world.wrenId)).toEqual([125]);
    expect(await xpOf(world.ashId)).toEqual([40]);
  }, 90_000);
});

describe('2. one cast', () => {
  it('sent twice at once, then again, counts one casting with one answer', async () => {
    await ready(3);
    const requestId = crypto.randomUUID();
    const answers = await sendTwiceAtOnce(`public.character_play where actor_id = '${world.wrenId}'`, () => cast(requestId));
    expect(answers).toEqual([{ '1:mire-lamp': 1 }, { '1:mire-lamp': 1 }]);
    expect(must(await cast(requestId))).toEqual({ '1:mire-lamp': 1 });
    expect(await castsNow()).toEqual({ '1:mire-lamp': 1 });
  }, 90_000);

  it("sent again after it made the caster's play row, counts nothing more", async () => {
    must(await world.admin.from('actors').update({ spell_book: ['reed-hum'] }).eq('id', world.wrenId).select('id'));
    must(await world.admin.from('character_play').delete().eq('actor_id', world.wrenId).select('actor_id'));
    const requestId = crypto.randomUUID();
    expect(must(await cast(requestId, 1, 'reed-hum', 0))).toEqual({ '0:reed-hum': 1 });
    expect(must(await cast(requestId, 1, 'reed-hum', 0))).toEqual({ '0:reed-hum': 1 });
    expect(await castsNow()).toEqual({ '0:reed-hum': 1 });
  });
});

describe('3. two requests', () => {
  it('still apply twice', async () => {
    await setXp(world.wrenId, 0);
    const gives = [{ actor: world.wrenId, gains: [10] }];
    must(await give(crypto.randomUUID(), gives));
    must(await give(crypto.randomUUID(), gives));
    expect(await xpOf(world.wrenId)).toEqual([20]);

    await ready(3);
    must(await cast(crypto.randomUUID()));
    expect(must(await cast(crypto.randomUUID()))).toEqual({ '1:mire-lamp': 2 });
    expect(must(await cast(crypto.randomUUID(), -1))).toEqual({ '1:mire-lamp': 1 });
  });
});
