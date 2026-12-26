// What a player adds counts at once, and the GM's note on it (PLT10; ptb-26; #1825, migration PM2). What the shared
// scenarios (src/testing/scenarios/addedNotes.scenario.ts) can't ask: the same request sent again, two devices at once,
// what the database refuses past the app, and what the log's line keeps. Invented names and coins.
//   Purpose:
//   1. A player adds coin only to the purse of their own approved character in play: not the stash, a hireling's, a
//      waiting character's, an archived one's or another player's. A dead one's refuses too, and says why (#1870) to its
//      player and the GM alone: who may not add coin there learns nothing of the character.
//   2. The same take-back sent again, or two sent at once, takes the coin once and answers the same.
//   3. Two devices that put the same note away make one mark.
//   4. Nobody writes the marks table past its functions, the GM included; a mark is never changed.
//   5. A take-back's line keeps how much was added, and only the purse's player and the GM read it.
//   6. A take-back can't be undone, and its reversal can't make coin.
//   7. A player can't put a line's approval up themselves, nor add one as given.
//   8. A player's own Undo of their coin (public.undo_request, private.undo_own_coin_add) takes back all of it, once. It is
//      refused once the coin moved on, and to anyone else.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Coins = Record<string, number>;

let world: World;
let stashId: string;

const tagged = (person: Person, type: string, requestId: string = crypto.randomUUID()) =>
  taggedDb(person.db as unknown as Db, { type, level: 'simple', requestId }) as unknown as Person['db'];
/** An approved player character of Player A's, unless said, with an empty purse. */
const character = async (values: Record<string, unknown> = {}) =>
  must(await world.admin.from('actors').insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Fern', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', ...values }).select('id').single()).id as string;
const add = (person: Person, actor: string | null, coins: Coins, requestId?: string) =>
  tagged(person, 'purse.add', requestId).rpc('purse_add', { campaign: world.campaignId, actor: actor as string, location: (actor ? null : stashId) as string, coins });
const herons = async (actor: string) => (must(await world.admin.from('purses').select('coins').eq('actor_id', actor).single()).coins as Coins).heron ?? 0;
const through = async () => Math.max(...(must(await world.gm.db.rpc('added_notes', { campaign: world.campaignId })) as { player_user_id: string; through: number }[]).filter((n) => n.player_user_id === world.playerA.id).map((n) => Number(n.through)));
const note = async () => ({ campaign: world.campaignId, player: world.playerA.id, through: await through() });
const lineOf = async (requestId: string) => must(await world.admin.from('events').select('id, reason, audience, owner_user_id').eq('request_id', requestId).eq('target_table', 'purses').single());

beforeAll(async () => {
  world = await buildWorld();
  stashId = must(await world.admin.from('locations').select('id').eq('campaign_id', world.campaignId).eq('kind', 'stash').single()).id as string;
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('what a player adds, on the database', () => {
  it('takes coin from a player only for the purse of their own approved character in play', async () => {
    const mine = await character();
    expect((await add(world.playerA, mine, { heron: 7 })).error).toBeNull();
    expect(await herons(mine)).toBe(7);
    const others = [
      null,
      await character({ kind: 'hireling', name: 'Pip the link-boy' }),
      await character({ approval: 'pending' }),
      await character({ status: 'archived' }),
      await character({ owner_user_id: world.playerB.id, name: 'Ash' }),
    ];
    for (const actor of others) expect((await add(world.playerA, actor, { heron: 1 })).error?.code, String(actor)).toBe('42501');
    expect((await add(world.outsider, mine, { heron: 1 })).error?.code).toBe('42501');
  });

  it('refuses coin to a dead character: its player and the GM hear why, anyone else hears only that they may not', async () => {
    const fern = await character({ status: 'dead' });
    for (const person of [world.playerA, world.gm]) expect((await add(person, fern, { heron: 1 })).error?.message).toBe("Fern is dead and can't carry anything.");
    for (const person of [world.playerB, world.outsider]) expect((await add(person, fern, { heron: 1 })).error).toMatchObject({ code: '42501', message: "You don't have permission to do that." });
    expect(await herons(fern)).toBe(0);
  });

  it('takes back once: the same request again, and two at once, answer without a second change', async () => {
    const mine = await character();
    await add(world.playerA, mine, { heron: 30 });
    const asked = await note();
    const request = crypto.randomUUID();
    const first = await tagged(world.gm, 'added.takeBack', request).rpc('take_back_added', asked);
    expect(first.error).toBeNull();
    expect(first.data).toContainEqual({ kind: 'coin', what: 'heron', added: 37, back: 37 });
    await add(world.playerA, mine, { heron: 4 });
    const again = await tagged(world.gm, 'added.takeBack', request).rpc('take_back_added', asked);
    expect([again.error, again.data]).toEqual([null, first.data]);
    expect(await herons(mine)).toBe(4);

    const both = await note();
    const answers = await Promise.all([1, 2].map(() => tagged(world.gm, 'added.takeBack').rpc('take_back_added', both)));
    expect(answers.map((a) => a.error?.message ?? null).sort()).toEqual(['That note is already put away.', null].sort());
    expect(await herons(mine)).toBe(0);
  });

  it('makes one mark when two devices put the same note away', async () => {
    await add(world.playerA, await character(), { heron: 5 });
    const asked = await note();
    const answers = await Promise.all([1, 2].map(() => tagged(world.gm, 'added.putAway').rpc('put_added_away', asked)));
    expect(answers.map((a) => a.error)).toEqual([null, null]);
    expect(new Set(answers.map((a) => a.data!.id)).size).toBe(1);
  });

  it('lets nobody write or change a mark past its functions', async () => {
    const [mark] = must(await world.admin.from('added_note_marks').select('id').eq('campaign_id', world.campaignId).limit(1));
    for (const person of [world.gm, world.playerA]) {
      expect((await person.db.from('added_note_marks').insert({ campaign_id: world.campaignId, player_user_id: world.playerA.id, through_seq: 1 })).error?.code).toBe('42501');
      expect((await person.db.from('added_note_marks').update({ through_seq: 0 }).eq('id', mark!.id)).error?.code).toBe('42501');
    }
    expect((await world.admin.from('added_note_marks').update({ through_seq: 0 }).eq('id', mark!.id)).error?.message).toBe("That can't be changed.");
  });

  it("keeps how much was added on the take-back's line, for the purse's player and the GM alone, with no Undo", async () => {
    const mine = await character();
    await add(world.playerA, mine, { heron: 30 });
    must(await world.admin.from('purses').update({ coins: { heron: 20 } }).eq('actor_id', mine).select('id'));
    const request = crypto.randomUUID();
    expect((await tagged(world.gm, 'added.takeBack', request).rpc('take_back_added', await note())).data).toEqual([{ kind: 'coin', what: 'heron', added: 30, back: 20 }]);
    const line = await lineOf(request);
    expect(JSON.parse(line.reason!)).toEqual({ added: { heron: 30 } });
    expect([line.audience, line.owner_user_id]).toEqual(['owner', world.playerA.id]);
    const readBy = async (person: Person) => must(await person.db.from('events').select('id').eq('id', line.id)).length;
    expect([await readBy(world.gm), await readBy(world.playerA), await readBy(world.playerB)]).toEqual([1, 1, 0]);
    expect((await world.gm.db.rpc('undo_request', { event_id: line.id })).error).not.toBeNull();
    expect(await herons(mine)).toBe(0);
  });

  it("refuses a player's own approval of a line, and a line they call given", async () => {
    const mine = await character();
    const row = { campaign_id: world.campaignId, actor_id: mine, name: 'Mossy idol', category: 'gear', qty: 1, how_got: 'found' };
    const waiting = must(await world.admin.from('inventory_lines').insert({ ...row, approval: 'pending' }).select('id').single()).id as string;
    expect((await world.playerA.db.from('inventory_lines').update({ approval: 'approved' }).eq('id', waiting)).error?.code).toBe('42501');
    expect((await world.playerA.db.from('inventory_lines').insert({ ...row, how_got: 'given' })).error?.code).toBe('42501');
  });

  it("keeps a player's Undo of their own coin whole or refused", async () => {
    const mine = await character();
    const request = crypto.randomUUID();
    await add(world.playerA, mine, { heron: 9 }, request);
    const line = await lineOf(request);
    expect((await world.playerB.db.rpc('undo_request', { event_id: line.id })).error).not.toBeNull();
    expect(await herons(mine)).toBe(9);

    /** The inner step as a person signed in; every call is taken back, by its own refusal or by "done". */
    const inner = (person: Person, eventId: string): string => {
      const sql = `do $$ begin
          perform set_config('request.jwt.claims', '${JSON.stringify({ sub: person.id, role: 'authenticated' })}', true);
          set local role authenticated;
          perform private.undo_own_coin_add('${eventId}');
          raise exception 'done: %', (select p.coins from public.purses p where p.actor_id = '${mine}');
        end $$`;
      try {
        return runSql(sqlTarget(), sql);
      } catch (error) {
        return String(error);
      }
    };
    expect(inner(world.playerA, line.id)).toContain('done: {}');
    expect(inner(world.playerB, line.id)).toContain("You don't have permission to do that.");
    must(await world.admin.from('purses').update({ coins: { heron: 5 } }).eq('actor_id', mine).select('id'));
    expect(inner(world.playerA, line.id)).toContain("That's changed since. Undo the later change first.");
    expect((await world.playerA.db.rpc('undo_request', { event_id: line.id })).error?.message).toBe("That's changed since. Undo the later change first.");
    // While it is still there, the app's Undo takes back all of it (KM2, #1870), and once.
    const again = crypto.randomUUID();
    await add(world.playerA, mine, { heron: 2 }, again);
    const last = await lineOf(again);
    expect((await world.playerA.db.rpc('undo_request', { event_id: last.id })).error).toBeNull();
    expect((await world.playerA.db.rpc('undo_request', { event_id: last.id })).error?.message).toBe('That was already undone.');
    expect(await herons(mine)).toBe(5);
  });
});
