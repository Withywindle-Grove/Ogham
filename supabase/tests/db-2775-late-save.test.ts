// Issue #2775: a save that waits too long at its commit is refused whole, before the app says "Not saved". Every save of a
// campaign takes the campaign's tick (public.campaign_ticks) as it commits, and the limit of a request does not stop that
// wait, so private.tick_campaign_as now waits 2 seconds at most (supabase/migrations/…_db_2775_late_save.sql).
// TEST project or a local database; invented names, coins and load rules.
//   Purpose:
//   1. Hit points, coins and an item's move that wait at the commit longer than the limit are refused with the app's own words,
//      and nothing of them is saved: no value, no line in the log, no new load word. Coins and items come to the tick
//      through the load, whose triggers let a change stand when the load fails: this refusal they must not swallow.
//   2. A save that waits for less than the limit is saved, once.
//   3. A long step of the clock, and its Undo, that has the tick and then waits longer than the limit for something else is
//      saved; a save beside it is refused, with the words, and saves nothing.
//   4. The limit is for that one wait: the request's own lock limit is as it was after it, and the function keeps its
//      settings and rights.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { NO_ANSWER, TAP_LIMIT } from '../../src/core/commandQueue.ts';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Answer = { error: { message: string; code?: string } | null };
type Sent = { id: string; send: () => Promise<Answer> };
const DAY = 86_400;
const NOON = 2 * DAY + 43_200;
const INN = 'place:rest';
const REFUSED = { code: '57014', message: NO_ANSWER };
let world: World;
let campaignId: string;
let packId: string;
/** Wren is Player A's and sleeps at the inn; Ash is Player B's. */
let wren: string;
let ash: string;

const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Record<string, unknown>[];
const rpc = (person: Person, type: string, name: string, args: object): Sent => {
  const id = crypto.randomUUID();
  return { id, send: async () => ({ error: (await tagged(person, type, id).rpc(name as 'purse_give', args as never)).error }) };
};
const setHp = (hp: number): Sent => {
  const id = crypto.randomUUID();
  return { id, send: async () => ({ error: (await tagged(world.playerB, 'character.setHp', id).from('actors').update({ hp_current: hp }).eq('id', ash).select('id').single()).error }) };
};
const give = (heron: number) => rpc(world.playerB, 'purse.give', 'purse_give', { campaign: campaignId, from_actor: ash, to_actor: wren, to_location: null, coins: { heron } });
const handOver = (line: string): Sent => {
  const id = crypto.randomUUID();
  return { id, send: async () => ({ error: (await tagged(world.gm, 'inventory.move', id).from('inventory_lines').update({ actor_id: wren }).eq('id', line).select('id').single()).error }) };
};

/** All that the saves of this file can change, and the campaign's tick. */
async function stored() {
  const of = { campaign_id: campaignId };
  const two = [wren, ash];
  return {
    hp: must(await world.admin.from('actors').select('hp_current').eq('id', ash).single()).hp_current as number | null,
    coins: (must(await world.admin.from('purses').select('actor_id, coins').in('actor_id', two).order('actor_id')) as { coins: unknown }[]).map((p) => p.coins),
    items: must(await world.admin.from('inventory_lines').select('id, actor_id').match(of).order('id')),
    loads: must(await world.admin.from('carrier_loads').select('actor_id, tier').in('actor_id', two).order('actor_id')),
    clock: must(await world.admin.from('campaign_clocks').select('seconds').match(of).single()).seconds as number,
    tick: must(await world.admin.from('campaign_ticks').select('tick').match(of).is('user_id', null).single()).tick as number,
  };
}
const logged = async (sent: Sent) => must(await world.admin.from('events').select('id').eq('request_id', sent.id)).length;
const tickRow = () => `perform 1 from public.campaign_ticks where campaign_id = '${campaignId}' and user_id is null for update;`;
const waitingAtCommit = `s.wait_event_type = 'Lock' and s.query = 'COMMIT'`;

beforeAll(async () => {
  world = await buildWorld();
  const settings = { encumbrance: { mode: 'coin' } };
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Moth Road', created_by: world.gm.id, settings }).select('id').single()).id as string;
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player')]).select('user_id'));
  const pc = async (name: string, owner: Person) =>
    must(await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', hp_current: 5 }).select('id').single()).id as string;
  [wren, ash] = [await pc('Wren', world.playerA), await pc('Ash', world.playerB)];
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Moth market', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, created_by: world.gm.id, option_choices: {}, priority: 1 }).select('id'));
  const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  const encumbrance = { coin: { tiers: [{ label: 'Nimble', max: 500 }, { label: 'Laden', max: 1200 }, { label: 'Bowed', max: 3000 }] } };
  must(
    await world.admin
      .from('library_entries')
      .insert([
        entry('rulesSet', 'rules', { encumbrance, currency: [{ key: 'heron', valueInBase: 10 }], betweenAdventures: { lodging: { pay: ['byDay'] } } }),
        entry('location', 'market', {}),
        entry('location', 'rest', { parentId: 'market', offers: 'lodging', quality: 'common' }),
        entry('shop', 'host', { locationId: 'rest', services: [{ id: 'barn', name: 'The barn', price: { heron: 1 }, innList: 'lodging', sleeps: 4 }] }),
      ])
      .select('id'),
  );
  // The party has come to a town, and Wren pays a room there by the day: a step of the clock then writes each night.
  const town = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe', town: { [INN]: { name: 'rest', kind: 'other', shown: true, open: true } } }).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: town }).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
  for (const actor of [wren, ash]) must(await world.admin.from('purses').update({ coins: { heron: 400 } }).eq('actor_id', actor).select('id').single());
  must(await world.admin.from('campaign_clocks').update({ seconds: NOON }).eq('campaign_id', campaignId).select('id'));
  for (const sent of [
    rpc(world.playerA, 'town.moveTo', 'move_in_town', { campaign: campaignId, who: [wren], spot: INN }),
    rpc(world.playerA, 'lodging.takeRoom', 'take_town_room', { campaign: campaignId, actor: wren, entry_key: INN, room: 'service:host:barn', pay_way: 'byDay', seen_price: { heron: 1 }, nights: 0 }),
  ])
    expect(await sent.send()).toEqual({ error: null });
}, 300_000);
afterAll(async () => {
  await world.admin.from('campaigns').delete().eq('id', campaignId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

const timed = async (sent: Sent) => {
  const began = Date.now();
  return { ...(await sent.send()), took: Date.now() - began };
};

it('saves that wait too long at the commit are refused with the words, and nothing of them is saved', async () => {
  const line = must(await world.admin.from('inventory_lines').insert({ campaign_id: campaignId, actor_id: ash, name: 'Fen anvil', category: 'gear', stack: 1, qty: 1, weight_coin: 300, how_got: 'found' }).select('id').single()).id as string;
  const before = await stored();
  const saves = [setHp(3), give(200), handOver(line)];
  // One after the other: coins and items also meet at the two characters' rows.
  for (const sent of saves) {
    const { ended } = await holdWhile(tickRow());
    const answer = await timed(sent);
    await ended;
    expect(answer.error).toMatchObject(REFUSED);
    // Long before the app gives up, so the person never reads "not saved" of a save that still waits.
    expect(answer.took).toBeLessThan(TAP_LIMIT / 2);
    expect(await logged(sent)).toBe(0);
  }
  expect(await stored()).toEqual(before);
  // The same three go through when nothing is in their way, and the loads they change are told.
  for (const sent of saves) expect(await sent.send()).toEqual({ error: null });
  const after = await stored();
  expect(after.hp).toBe(3);
  expect(after.coins).not.toEqual(before.coins);
  expect(after.items).not.toEqual(before.items);
  expect(after.loads).not.toEqual(before.loads);
  expect(after.tick).toBe(before.tick + 3);
}, 120_000);

it('the refusal passes a load trigger, which lets a change stand on any other fault', async () => {
  const before = await stored();
  const { ended } = await holdWhile(tickRow());
  // The load trigger alone runs at once, so it is the one that comes to the tick.
  runSql(
    sqlTarget(),
    `do $$ declare code text := 'none'; begin
       begin
         set constraints all deferred;
         update public.purses set coins = '{"heron": 900}' where actor_id = '${ash}';
         set constraints public.settle_load_tier_on_coin immediate;
       exception when query_canceled then code := sqlstate;
       end;
       if code <> '57014' then raise exception 'The load trigger let the change stand (%).', code; end if;
     end $$`,
  );
  await ended;
  expect(await stored()).toEqual(before);
}, 60_000);

it('a save that waits for less than the limit is saved, once', async () => {
  const before = await stored();
  const sent = setHp(4);
  const { ended } = await holdWhile(tickRow(), `count(*) filter (where ${waitingAtCommit}) >= 1`, 'perform pg_sleep(0.7);');
  const answer = await timed(sent);
  await ended;
  expect(answer.error).toBeNull();
  expect(answer.took).toBeGreaterThan(700);
  expect(await logged(sent)).toBe(1);
  expect(await stored()).toMatchObject({ hp: 4, tick: before.tick + 1 });
}, 60_000);

it('a long step of the clock and its Undo wait as long as they need once they have the tick; a save beside them is refused', async () => {
  const start = await stored();
  const step = rpc(world.gm, 'time.advanceBy', 'advance_clock', { campaign: campaignId, by_seconds: 60 * DAY });
  const undoOf = async () =>
    rpc(world.gm, 'undo', 'undo_request_said', { event_id: must(await world.admin.from('events').select('id').eq('request_id', step.id).eq('type', 'time.advanceBy').eq('target_table', 'campaign_clocks').single()).id });
  /** Wren's load is held until the long request has waited for it, with the tick, for three seconds. */
  const withASaveBeside = async (long: Sent, hp: number) => {
    const held = await holdWhile(
      `perform 1 from public.carrier_loads where actor_id = '${wren}' for update;`,
      `count(*) filter (where ${waitingAtCommit} and clock_timestamp() - s.query_start > interval '5 seconds') >= 1`,
    );
    const ends = long.send();
    // The long request has the tick: nobody else can take it.
    await expect
      .poll(() => sql(`select count(*)::int as n from pg_stat_activity s where ${waitingAtCommit}`)[0]!.n, { timeout: 15_000 })
      .toBe(1);
    const small = setHp(hp);
    const beside = await small.send();
    const answer = await ends;
    await held.ended;
    expect(beside.error).toMatchObject(REFUSED);
    expect(await logged(small)).toBe(0);
    expect(answer.error).toBeNull();
  };
  await withASaveBeside(step, 1);
  const stepped = await stored();
  expect(stepped).toMatchObject({ hp: start.hp, clock: start.clock + 60 * DAY, tick: start.tick + 1 });
  expect(stepped.coins).not.toEqual(start.coins);
  await withASaveBeside(await undoOf(), 2);
  expect(await stored()).toEqual({ ...start, tick: start.tick + 2 });
}, 120_000);

it('the limit is for that one wait, and the function keeps its settings and rights', () => {
  const said = sql(
    `select p.prosecdef as definer, p.proconfig as config, has_function_privilege('authenticated', p.oid, 'execute') as signed_in, has_function_privilege('anon', p.oid, 'execute') as anyone
     from pg_catalog.pg_proc p where p.oid = 'private.tick_campaign_as(uuid, text)'::regprocedure`,
  );
  expect(said).toEqual([{ definer: true, config: ['search_path=""'], signed_in: false, anyone: false }]);
  // Runs without a fault only when the request's own limit is back after the tick.
  runSql(
    sqlTarget(),
    `do $$ begin
       perform set_config('lock_timeout', '7s', true);
       perform private.tick_campaign_as('${campaignId}', 'rest');
       if current_setting('lock_timeout') <> '7s' then raise exception 'The lock limit is now %.', current_setting('lock_timeout'); end if;
     end $$`,
  );
}, 30_000);
