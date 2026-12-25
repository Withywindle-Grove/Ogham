// Issue #1092: a request that arrives twice at the same moment under one request id applies once. A function that adds
// rows looks for what an earlier copy of its request made; the look takes a lock on the call (its person, request id and
// part) before it reads (private.hold_request; supabase/migrations/…_db_1092_hold_request.sql).
// TEST project or CI's local database; invented names and coins.
//   Purpose:
//   1. Two overlapping copies of one request change things once and get the same answer: a split of a stack and a
//      share-out of party XP (made_by_request), a travel move and the start of a group's first travel day
//      and a light's two refills (request_targets). Two guards, right before this change too: things joined to a stack
//      (request_join_done), and a status's new time, whose row's own trigger finds the repeat (repeated_request takes
//      no lock: a copy that waited there would answer with the row from before the change).
//   2. Each of the three looks that take the lock waits while another copy of its call is at work, and never for another
//      request, another part of the same request, another person, or a request with no id; repeated_request never waits.
//   3. Different requests on the same rows, each sent twice, all released at the same moment, end with no deadlock and
//      each applied once.
//   4. Nobody signed in can call the lock itself.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { encodeEventTag } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { holdWhile, sendTwiceAtOnce, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;

beforeAll(async () => {
  world = await buildWorld();
  const gmDb = world.gm.db as unknown as Db;
  const begun = await runCommand(createAppRegistry(), gmDb, (await loadCurrentUser(gmDb)) as CurrentUser, startExpedition, { campaignId: world.campaignId, mode: 'wilderness', place: 'The Sedge Ford' });
  if (!begun.ok) throw new Error(begun.message);
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

/** A stack in Wren's pack. */
const stack = async (name: string, qty: number) =>
  must(
    await world.admin
      .from('inventory_lines')
      .insert({ campaign_id: world.campaignId, actor_id: world.wrenId, name, category: 'gear', stack: 20, qty, how_got: 'found' })
      .select('id')
      .single(),
  ).id as string;
const stacksCalled = async (name: string) =>
  (must(await world.admin.from('inventory_lines').select('qty').eq('actor_id', world.wrenId).eq('name', name)) as { qty: number }[]).map((l) => l.qty).sort((a, b) => a - b);
const setCoins = async (actor: string, heron: number) => must(await world.admin.from('purses').update({ coins: { heron } }).eq('actor_id', actor).select('id').single()).id as string;
const coinsOf = async (actor: string) => must(await world.admin.from('purses').select('coins').eq('actor_id', actor).single()).coins as Record<string, number>;
const xpOf = async (actor: string) => (must(await world.admin.from('actors').select('classes').eq('id', actor).single()).classes as { xp: number }[]).map((c) => c.xp);
const travelRow = async () => must(await world.admin.from('travel_groups').select('id, spent, day').eq('campaign_id', world.campaignId).eq('group_number', 1).single()) as { id: string; spent: number; day: number };
const linesOf = async (requestId: string, table: string) => must(await world.admin.from('events').select('id').eq('request_id', requestId).eq('target_table', table));

describe('1. two overlapping copies of one request apply once, with one answer', () => {
  it('a split of a stack makes one new stack', async () => {
    const line = await stack('Reed torches', 10);
    const requestId = crypto.randomUUID();
    const [one, two] = await sendTwiceAtOnce(`public.inventory_lines where id = '${line}'`, () =>
      tagged(world.playerA, 'inventory.split', requestId).rpc('split_inventory_line', { line, how_many: 3 }),
    );
    expect(await stacksCalled('Reed torches')).toEqual([3, 7]);
    expect(one).toEqual(expect.any(String));
    expect(two).toBe(one);
  }, 90_000);

  it('a share-out of party XP raises a character once', async () => {
    must(await world.admin.from('actors').update({ classes: [{ classRef: 'lantern-warden', level: 1, xp: 100 }] }).eq('id', world.wrenId).select('id'));
    const line = must(await world.gm.db.rpc('add_party_xp', { campaign: world.campaignId, source: 'gm', amount: 40, what: 'The ford held' })) as { id: string };
    const requestId = crypto.randomUUID();
    const [one, two] = await sendTwiceAtOnce(`public.party_xp_lines where id = '${line.id}'`, () =>
      tagged(world.gm, 'xp.shareOut', requestId).rpc('share_out_party_xp', { campaign: world.campaignId, lines: [line.id], shares: [{ actor: world.wrenId, gains: [40] }] }),
    );
    expect(await xpOf(world.wrenId)).toEqual([140]);
    expect(must(await world.admin.from('xp_shares').select('id').eq('actor_id', world.wrenId))).toHaveLength(1);
    expect(one).toHaveLength(1);
    expect(two).toEqual(one);
  }, 90_000);

  it("the start of a group's first travel day makes one day, and a travel move one move", async () => {
    const start = crypto.randomUUID();
    const [day, sameDay] = await sendTwiceAtOnce(`public.campaigns where id = '${world.campaignId}'`, () =>
      tagged(world.gm, 'travel.dayStart', start).rpc('start_travel_day', { campaign: world.campaignId, group_no: 1, day: 0, total: 8, pace: 'foot' }),
    );
    expect(sameDay).toEqual(day);

    const row = await travelRow();
    const move = crypto.randomUUID();
    const [one, two] = await sendTwiceAtOnce(`public.travel_groups where id = '${row.id}'`, () =>
      tagged(world.gm, 'travel.move', move).rpc('travel_move', { campaign: world.campaignId, group_no: 1, cost: 2, place_name: 'The Reed Jetty' }),
    );
    expect(two).toEqual(one);
    expect((await travelRow()).spent).toBe(2);
    const jetty = must(await world.admin.from('places').select('id').eq('campaign_id', world.campaignId).eq('name', 'The Reed Jetty').single()).id as string;
    expect(must(await world.admin.from('group_places').select('id').eq('campaign_id', world.campaignId).eq('place_id', jetty))).toHaveLength(1);
  }, 120_000);

  it('a refill of a light, lit or not, uses one of two flasks', async () => {
    const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Fen lights' }).select('id').single()).id as string;
    const carry = async (name: string, qty: number, entry: string) =>
      must(
        await world.admin
          .from('inventory_lines')
          .insert({ campaign_id: world.campaignId, actor_id: world.wrenId, name, category: 'light', stack: 1, qty, how_got: 'found', source_pack_id: pack, source_entry_id: entry })
          .select('id')
          .single(),
      ).id as string;
    const lamp = await carry('Reed lamp', 1, 'reed-lamp');
    const flasks = await carry('Flask of fen oil', 2, 'fen-oil');
    const lights: [string, (db: World['admin']) => PromiseLike<{ data: unknown; error: unknown }>][] = [
      ['refill and light', (db) => db.rpc('refill_and_light', { actor: world.wrenId, line: lamp, light_type: 'reed-lamp', light_name: 'Reed lamp', burn_seconds: 2400, warn_seconds: 600, fuel_item: 'fen-oil' })],
      ['refill', (db) => db.rpc('refill_light', { actor: world.wrenId })],
    ];
    for (const [name, send] of lights) {
      must(await world.admin.from('inventory_lines').update({ qty: 2 }).eq('id', flasks).select('id'));
      const requestId = crypto.randomUUID();
      const [one, two] = await sendTwiceAtOnce(`public.inventory_lines where id = '${flasks}'`, () => send(tagged(world.playerA, 'light.refill', requestId)));
      expect([name, await stacksCalled('Flask of fen oil')]).toEqual([name, [1]]);
      expect(one).toMatchObject({ line_id: lamp, burn_seconds: 2400 });
      expect(two).toEqual(one);
    }
  }, 90_000);

  it("a status's new time is set once, and both answers show the row as it is after the change (a guard)", async () => {
    const [status] = must(await world.gm.db.rpc('add_status', { campaign: world.campaignId, actors: [world.wrenId], status_name: 'Fen-sight', timer_seconds: 600 })) as { id: string; version: number }[];
    const requestId = crypto.randomUUID();
    const answers = await sendTwiceAtOnce(`public.character_statuses where id = '${status!.id}'`, () =>
      tagged(world.gm, 'status.setTime', requestId).rpc('set_status_time', { status: status!.id, seconds_left: 1200 }),
    );
    const now = must(await world.admin.from('character_statuses').select('version, total_seconds').eq('id', status!.id).single());
    expect(now).toEqual({ version: status!.version + 1, total_seconds: 1200 });
    expect(answers).toEqual([expect.objectContaining(now), expect.objectContaining(now)]);
    expect(await linesOf(requestId, 'character_statuses')).toHaveLength(1);
  }, 90_000);

  it('things joined to a stack join once (a guard)', async () => {
    const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Fen stacks' }).select('id').single()).id as string;
    const data = { id: 'fen-dart', name: 'Fen dart', category: 'gear', stack: 20 };
    const entry = must(await world.admin.from('library_entries').insert({ pack_id: pack, kind: 'item', pack_entry_id: 'fen-dart', name: 'Fen dart', data }).select('id').single()).id as string;
    must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 9 }).select());
    const line = must(
      await world.admin
        .from('inventory_lines')
        .insert({ campaign_id: world.campaignId, actor_id: world.wrenId, library_entry_id: entry, name: 'Fen dart', category: 'gear', stack: 20, qty: 5, how_got: 'found' })
        .select('id')
        .single(),
    ).id as string;
    const requestId = crypto.randomUUID();
    const made = crypto.randomUUID();
    const answers = await sendTwiceAtOnce(`public.inventory_lines where id = '${line}'`, () =>
      tagged(world.playerA, 'inventory.add', requestId).rpc('join_added_line', { campaign: world.campaignId, actor: world.wrenId, location: null, container: null, entry, how_many: 4, made_id: made }),
    );
    expect(answers).toEqual([line, line]);
    expect(await stacksCalled('Fen dart')).toEqual([9]);
  }, 90_000);
});

describe('2. what the lock holds up', () => {
  it('a look that takes it waits for a copy of its own call, and for nothing else', async () => {
    const requestId = crypto.randomUUID();
    const asCall = (person: string, request: string | null, part: number) =>
      `perform set_config('request.headers', '${request ? JSON.stringify({ 'x-grimoire-command': encodeEventTag({ type: 'test.look', level: 'simple', requestId: request, part }) }) : '{}'}', true);
       perform set_config('request.jwt.claims', '{"sub":"${person}","role":"authenticated"}', true);`;
    const looks = [
      { look: `private.made_by_request('inventory_lines')`, locks: true },
      { look: `private.request_targets('inventory_lines')`, locks: true },
      { look: `private.request_join_done()`, locks: true },
      { look: `private.repeated_request('inventory_lines', gen_random_uuid())`, locks: false },
    ];
    const calls = [
      { name: 'a copy of the call', set: asCall(world.gm.id, requestId, 1), waits: true },
      { name: 'another part of the request', set: asCall(world.gm.id, requestId, 2), waits: false },
      { name: 'another request', set: asCall(world.gm.id, crypto.randomUUID(), 1), waits: false },
      { name: 'another person', set: asCall(world.playerA.id, requestId, 1), waits: false },
      { name: 'a request with no id', set: asCall(world.gm.id, null, 1), waits: false },
    ];
    // A look that waits is given up after 200 ms (lock_timeout) and counts as waiting.
    const tries = calls.flatMap((call) =>
      looks.map(({ look, locks }) => {
        const waits = call.waits && locks;
        return `${call.set}
          begin perform ${look}; waited := false; exception when lock_not_available then waited := true; end;
          if waited <> ${waits} then wrong := wrong || E'\\n' || $said$${call.name}: ${look} ${waits ? 'did not wait' : 'waited'}$said$; end if;`;
      }),
    );
    const { ended } = await holdWhile(`${asCall(world.gm.id, requestId, 1)} perform private.hold_request();`);
    runSql(
      sqlTarget(),
      `do $body$ declare waited boolean; wrong text := ''; begin perform set_config('lock_timeout', '200ms', true);
         ${tries.join('\n')}
         if wrong <> '' then raise exception '%', wrong; end if; end $body$`,
    );
    await ended;
  }, 60_000);
});

describe('3. different requests on the same rows', () => {
  it('each sent twice and released together: no deadlock, each applied once', async () => {
    const [wrens, ashes] = [await setCoins(world.wrenId, 500), await setCoins(world.ashId, 500)];
    const line = await stack('Tallow candles', 60);
    const row = await travelRow();
    const sends: (() => PromiseLike<{ error: unknown }>)[] = [];
    const twice = (person: Person, type: string, send: (db: World['admin']) => PromiseLike<{ error: unknown }>) => {
      const requestId = crypto.randomUUID();
      for (let copy = 0; copy < 2; copy += 1) sends.push(() => send(tagged(person, type, requestId)));
    };
    const campaign = world.campaignId;
    // Coins both ways between two purses, two splits of one stack, and two moves of one group.
    for (let round = 0; round < 2; round += 1) {
      twice(world.playerA, 'purse.give', (db) => db.rpc('purse_give', { campaign, from_actor: world.wrenId, to_actor: world.ashId, to_location: null, coins: { heron: 7 } }));
      twice(world.playerB, 'purse.give', (db) => db.rpc('purse_give', { campaign, from_actor: world.ashId, to_actor: world.wrenId, to_location: null, coins: { heron: 2 } }));
      twice(world.gm, 'inventory.split', (db) => db.rpc('split_inventory_line', { line, how_many: 5 }));
      twice(world.gm, 'travel.move', (db) => db.rpc('travel_move', { campaign, group_no: 1, cost: 1, place_name: `The Low Dyke ${round}` }));
    }
    const { ended } = await holdWhile(
      `perform 1 from public.purses where id in ('${wrens}', '${ashes}') for update; perform 1 from public.inventory_lines where id = '${line}' for update; perform 1 from public.travel_groups where id = '${row.id}' for update;`,
    );
    const answers = await Promise.all(sends.map((send) => send()));
    await ended;
    expect(answers.map((a) => a.error)).toEqual(answers.map(() => null));
    expect(await coinsOf(world.wrenId)).toEqual({ heron: 490 });
    expect(await coinsOf(world.ashId)).toEqual({ heron: 510 });
    expect(await stacksCalled('Tallow candles')).toEqual([5, 5, 50]);
    expect((await travelRow()).spent).toBe(row.spent + 2);
  }, 90_000);
});

describe('4. the lock itself', () => {
  it('is for the database alone', () => {
    const [row] = JSON.parse(
      runSql(
        sqlTarget(),
        `select count(*)::int as who from unnest(array['anon', 'authenticated']) r where has_function_privilege(r, 'private.hold_request()', 'execute')`,
      ),
    ) as { who: number }[];
    expect(row).toEqual({ who: 0 });
  });
});
