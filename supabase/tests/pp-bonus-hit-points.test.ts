// Bonus hit points kept and taken first (pp-32, ticket #636 PPhp1; supabase/migrations/20261206030000_pp_bonus_hit_points.sql).
// TEST project only; invented characters, sources and condition. Purposes:
//   - Who may change the bonus is who may change hp_current: the owner and the GM write the new columns, another player
//     can't, even writing the table directly; a monster never holds any; an amount always has its source.
//   - character.grantBonusHp replaces what is left (amount, source and end together) in one logged event; its Undo, by
//     the owning player on an approved character, puts back the earlier amount, source and end, or none.
//   - character.setHp with the bonus left writes both figures in one change: one log line, one Undo puts both back; a
//     bonus brought to 0 is stored as none.
//   - A rest ends a resting character's until-rest bonus hit points, and leaves one with an end on the clock and a
//     pushed-on character's; undoing the clock move brings the ended ones back (the rest's own Undo, no new road).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { toCharacterRef, type CharacterRef } from '../../src/modules/characters/commands.ts';
import { grantBonusHp, setHp } from '../../src/modules/characters/hp.ts';
import { advanceTime, startExpedition, toClock, type Clock } from '../../src/modules/expedition/play.ts';
import { answerRest, restArg } from '../../src/modules/expedition/restFlow.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
/** A pack holding the rest condition (one the campaign's setting rules don't hold goes on by name alone, with no condition id). */
let packId = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I, requestId?: string) {
  return runCommand(registry, asDb(person), await userOf(person), command, input, { requestId });
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const TURN = 600;
const WEARY = { name: 'Weary', conditionId: 'weary', icon: null, stacks: true, levels: null, note: 'Slow and sore.' };
const REED_LUCK = { id: 'reed-luck', name: 'Reed luck' };
const LANTERN = { id: 'lantern-blessing', name: 'Lantern blessing' };

type Bonus = { hp_current: number | null; bonus_hp: number | null; bonus_hp_source: unknown; bonus_hp_until_rest: boolean; bonus_hp_ends_at: number | null };
const bonusOf = async (id: string) =>
  must(await world.admin.from('actors').select('hp_current, bonus_hp, bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at').eq('id', id).single()) as Bonus;
const NONE = { bonus_hp: null, bonus_hp_source: null, bonus_hp_until_rest: false, bonus_hp_ends_at: null };

async function fresh(owner = world.playerA, campaignId = world.campaignId, name = 'Hollis Fenwright'): Promise<CharacterRef> {
  return toCharacterRef(
    must(
      await world.admin
        .from('actors')
        .insert({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1, hp_max: 8, hp_current: 8 })
        .select()
        .single(),
    ),
  );
}

const eventsOf = async (requestId: string) =>
  must(await world.admin.from('events').select('id, type, level, target_table, before, after').eq('request_id', requestId).order('seq')) as {
    id: string;
    type: string;
    level: string;
    target_table: string;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
  }[];

const undo = (person: Person, campaignId: string, eventId: string) => as(person, undoChange, { campaignId, eventId, authorUserId: person.id });

beforeAll(async () => {
  world = await buildWorld();
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Fen afflictions' }).select('id').single()).id as string;
  must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'condition', pack_entry_id: 'weary', name: 'Weary', data: { id: 'weary', name: 'Weary', stacks: true } }).select('id'));
}, 300_000);

afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('who may change bonus hit points (seam 1)', () => {
  it('the owner and the GM write them; another player is refused, even writing the table directly', async () => {
    const character = await fresh();
    const own = await world.playerA.db.from('actors').update({ bonus_hp: 3, bonus_hp_source: REED_LUCK, bonus_hp_until_rest: true }).eq('id', character.id).select('id');
    expect(own.error).toBeNull();
    expect(own.data).toHaveLength(1);
    const gm = await world.gm.db.from('actors').update({ bonus_hp: 5, bonus_hp_source: LANTERN, bonus_hp_until_rest: false }).eq('id', character.id).select('id');
    expect(gm.data).toHaveLength(1);
    const other = await world.playerB.db.from('actors').update({ bonus_hp: 99, bonus_hp_source: LANTERN }).eq('id', character.id).select('id');
    expect(other.error !== null || (other.data ?? []).length === 0).toBe(true);
    expect(await bonusOf(character.id)).toMatchObject({ bonus_hp: 5, bonus_hp_source: LANTERN, bonus_hp_until_rest: false });
    const viaCommand = await grantBonusHp.run(asDb(world.playerB), await userOf(world.playerB), { character, amount: 2, source: REED_LUCK, ends: 'rest' });
    expect(viaCommand).toMatchObject({ ok: false, reason: 'not-allowed' });
  });

  it('a monster never holds any, and an amount always has its source', async () => {
    const monster = await world.admin
      .from('actors')
      .insert({ campaign_id: world.campaignId, kind: 'monster', name: 'Bog lurker', owner_type: 'gm', bonus_hp: 4, bonus_hp_source: LANTERN })
      .select('id');
    expect(monster.error?.code).toBe('23514');
    const character = await fresh();
    const sourceless = await world.playerA.db.from('actors').update({ bonus_hp: 4 }).eq('id', character.id).select('id');
    expect(sourceless.error?.code).toBe('23514');
    const zero = await world.playerA.db.from('actors').update({ bonus_hp: 0, bonus_hp_source: REED_LUCK }).eq('id', character.id).select('id');
    expect(zero.error?.code).toBe('23514');
    expect(await bonusOf(character.id)).toMatchObject(NONE);
  });
});

describe('character.grantBonusHp (seam 1)', () => {
  it('a new grant replaces what is left; each Undo, by the owning player, puts back the earlier amount, source and end, or none', async () => {
    const character = await fresh();
    const first = crypto.randomUUID();
    expect(await as(world.playerA, grantBonusHp, { character, amount: 3, source: REED_LUCK, ends: 'rest' }, first)).toMatchObject({
      ok: true,
      value: { amount: 3, source: REED_LUCK, untilRest: true, endsAt: null },
    });
    expect(await bonusOf(character.id)).toMatchObject({ bonus_hp: 3, bonus_hp_source: REED_LUCK, bonus_hp_until_rest: true, bonus_hp_ends_at: null });

    const second = crypto.randomUUID();
    await ok(as(world.playerA, grantBonusHp, { character, amount: 6, source: LANTERN, ends: { atClock: 7200 } }, second));
    expect(await bonusOf(character.id)).toMatchObject({ bonus_hp: 6, bonus_hp_source: LANTERN, bonus_hp_until_rest: false, bonus_hp_ends_at: 7200 });

    const logged = await eventsOf(second);
    expect(logged.map((e) => [e.type, e.level, e.target_table])).toEqual([['character.grantBonusHp', 'simple', 'actors']]);

    expect(await undo(world.playerA, world.campaignId, logged[0]!.id)).toMatchObject({ ok: true });
    expect(await bonusOf(character.id)).toMatchObject({ bonus_hp: 3, bonus_hp_source: REED_LUCK, bonus_hp_until_rest: true, bonus_hp_ends_at: null });
    expect(await undo(world.playerA, world.campaignId, (await eventsOf(first))[0]!.id)).toMatchObject({ ok: true });
    expect(await bonusOf(character.id)).toMatchObject(NONE);
  });

  it('the GM grants them for a player’s character; an amount under 1 or a blank source is refused', async () => {
    const character = await fresh();
    await ok(as(world.gm, grantBonusHp, { character, amount: 999, source: LANTERN, ends: null }));
    expect(await bonusOf(character.id)).toMatchObject({ bonus_hp: 999, bonus_hp_until_rest: false, bonus_hp_ends_at: null });
    expect(await as(world.playerA, grantBonusHp, { character, amount: 0, source: REED_LUCK, ends: 'rest' })).toMatchObject({ ok: false, reason: 'failed' });
    expect(await as(world.playerA, grantBonusHp, { character, amount: 2, source: { name: '  ' }, ends: 'rest' })).toMatchObject({ ok: false, reason: 'failed' });
    expect((await bonusOf(character.id)).bonus_hp).toBe(999);
  });
});

describe('character.setHp with the bonus left (seam 1, the split’s one write)', () => {
  it('writes both figures in one change: one log line, and one Undo puts both back', async () => {
    const character = await fresh();
    await ok(as(world.playerA, grantBonusHp, { character, amount: 4, source: REED_LUCK, ends: 'rest' }));
    const blow = crypto.randomUUID();
    expect(await as(world.playerA, setHp, { character, hpCurrent: 7, bonusLeft: 1 }, blow)).toMatchObject({ ok: true, value: 7 });
    expect(await bonusOf(character.id)).toMatchObject({ hp_current: 7, bonus_hp: 1, bonus_hp_source: REED_LUCK, bonus_hp_until_rest: true });
    const logged = await eventsOf(blow);
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({ type: 'character.setHp', before: { hp_current: 8, bonus_hp: 4 }, after: { hp_current: 7, bonus_hp: 1 } });
    expect(await undo(world.playerA, world.campaignId, logged[0]!.id)).toMatchObject({ ok: true });
    expect(await bonusOf(character.id)).toMatchObject({ hp_current: 8, bonus_hp: 4, bonus_hp_source: REED_LUCK, bonus_hp_until_rest: true });
  });

  it('a bonus brought to 0 is stored as none; setHp without the bonus left leaves it as it is', async () => {
    const character = await fresh();
    await ok(as(world.gm, grantBonusHp, { character, amount: 2, source: LANTERN, ends: { atClock: 3600 } }));
    await ok(as(world.playerA, setHp, { character, hpCurrent: 6 }));
    expect(await bonusOf(character.id)).toMatchObject({ hp_current: 6, bonus_hp: 2, bonus_hp_ends_at: 3600 });
    await ok(as(world.playerA, setHp, { character, hpCurrent: 5, bonusLeft: 0 }));
    expect(await bonusOf(character.id)).toMatchObject({ hp_current: 5, ...NONE });
  });
});

describe('a rest ends until-rest bonus hit points (seam 1)', () => {
  async function freshTable() {
    const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Sedge Ferry Road', created_by: world.gm.id }).select().single());
    must(await world.admin.from('campaign_packs').insert({ campaign_id: campaign.id, pack_id: packId, option_choices: {}, priority: 1 }).select());
    must(
      await world.admin
        .from('members')
        .insert([
          { campaign_id: campaign.id, user_id: world.gm.id, base_role: 'gm' },
          { campaign_id: campaign.id, user_id: world.playerA.id, base_role: 'player' },
        ])
        .select(),
    );
    const campaignId = campaign.id as string;
    const tansy = await fresh(world.playerA, campaignId, 'Tansy Reedwalker');
    const bramm = await fresh(world.playerA, campaignId, 'Old Bramm');
    const wick = await fresh(world.playerA, campaignId, 'Wick');
    await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon' }));
    return { campaignId, tansy, bramm, wick };
  }
  const clockOf = async (campaignId: string): Promise<Clock> => toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', campaignId).single()));
  const turns = async (campaignId: string, n: number, rest: unknown = null, requestId?: string) =>
    ok(as(world.gm, advanceTime, { campaignId, clock: await clockOf(campaignId), seconds: n * TURN, rest: rest as never }, requestId));

  it('rested: until-rest ones end, an end on the clock stays; pushed on: kept; undoing the move brings them back', async () => {
    const t = await freshTable();
    await turns(t.campaignId, 6);
    // Tansy rests with until-rest bonus hit points; Bramm rests with ones that end on the clock; Wick pushes on.
    await ok(as(world.playerA, grantBonusHp, { character: t.tansy, amount: 3, source: REED_LUCK, ends: 'rest' }));
    await ok(as(world.playerA, grantBonusHp, { character: t.bramm, amount: 5, source: LANTERN, ends: { atClock: 99 * TURN } }));
    await ok(as(world.playerA, grantBonusHp, { character: t.wick, amount: 2, source: REED_LUCK, ends: 'rest' }));
    const who = (c: CharacterRef) => ({ id: c.id, campaignId: c.campaignId, ownerUserId: c.ownerUserId });
    await ok(as(world.playerA, answerRest, { target: { campaignId: t.campaignId, characters: [who(t.tansy), who(t.bramm)] }, answer: 'rest' }));
    await ok(as(world.playerA, answerRest, { target: { campaignId: t.campaignId, characters: [who(t.wick)] }, answer: 'push' }));

    const requestId = crypto.randomUUID();
    await turns(t.campaignId, 1, restArg({ actors: [t.tansy.id, t.bramm.id, t.wick.id], condition: WEARY }), requestId);
    expect(await bonusOf(t.tansy.id)).toMatchObject(NONE);
    expect(await bonusOf(t.bramm.id)).toMatchObject({ bonus_hp: 5, bonus_hp_ends_at: 99 * TURN });
    expect(await bonusOf(t.wick.id)).toMatchObject({ bonus_hp: 2, bonus_hp_until_rest: true });

    // Logged with the rest itself (rest.applied, simple): its own line, no separate one.
    const events = await eventsOf(requestId);
    const ended = events.filter((e) => e.target_table === 'actors');
    expect(ended.map((e) => [e.type, e.level, e.after?.bonus_hp])).toEqual([['rest.applied', 'simple', null]]);
    expect(events.filter((e) => e.type === 'rest.applied' && e.target_table === 'character_rests')).toHaveLength(3);

    const clockMove = events.find((e) => e.target_table === 'campaign_clocks')!;
    expect(await as(world.gm, undoChange, { campaignId: t.campaignId, eventId: clockMove.id, authorUserId: world.gm.id })).toMatchObject({ ok: true });
    expect(await bonusOf(t.tansy.id)).toMatchObject({ bonus_hp: 3, bonus_hp_source: REED_LUCK, bonus_hp_until_rest: true });
  });
});
