// #2261 (docs/specs/town.md, TWN8; L7, L8; twn-60, twn-61; the migration …_town_2261_orders.sql): what the shared scenarios
// (townOrders, townOrdersHidden, townOrdersUndo) can't hold: two devices at the same moment, the campaign's signal, a write
// past the commands, and the rights. A local database only; every name is invented.
//   Purpose:
//   1. The same request twice asks, answers, orders, cancels and pays once. An offer that two devices order is ordered once,
//      and one that two devices buy is paid once. An offer that is ordered while the GM changes it is ordered as it was
//      read, or not at all. A request sent again for another ask, or for another character, gives nothing of the first.
//   2. Each step and each Undo of one tell the campaign that the clock moved and nothing more: its owner's devices and the
//      GM's read again, and another player's do not. Every line is the owner's own.
//   3. Nobody reads the inner table, no write past the commands reaches an ask, the functions of the requests from before do
//      nothing to one, and the inner functions are nobody's to call.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
type Who = 'wren' | 'ash';
let world: World;
let campaignId: string;
let packId: string;
const actors = { wren: '', ash: '' };
const purses = { wren: '', ash: '' };

const rpc = async (person: Person, command: string, name: string, args: Row, requestId: string = crypto.randomUUID()) => {
  const { data, error } = await tagged(person, command, requestId).rpc(name as 'drop_shop_ask', args as { ask: string; seen_version: number });
  return { data: data as string | null, error };
};
const ask = (person: Person, requestId?: string, who: Who = 'wren') =>
  rpc(person, 'shop.ask', 'ask_in_town_shop', { campaign: campaignId, actor: actors[who], entry_key: 'service:general', trade: 'goods', make: '', ref: 'rope', how_many: 2 }, requestId);
const answer = (id: string, price: Row | null, days: number, requestId?: string, seen?: number) =>
  rpc(world.gm, 'shop.answer', 'answer_shop_ask', { ask: id, price, days, ...(seen ? { seen_version: seen } : {}) }, requestId);
const row = async (id: string) => must(await world.admin.from('requests').select('status, answer, reply, closed, version').eq('id', id).single()) as Row & { version: number };
const order = async (person: Person, id: string, requestId?: string, seen?: number) => rpc(person, 'shop.order', 'order_shop_ask', { ask: id, seen_version: seen ?? (await row(id)).version }, requestId);
const drop = async (person: Person, id: string, requestId?: string, seen?: number) => rpc(person, 'shop.drop', 'drop_shop_ask', { ask: id, seen_version: seen ?? (await row(id)).version }, requestId);
const buy = (person: Person, id: string, requestId?: string) => rpc(person, 'shop.buy', 'buy_shop_ask', { ask: id, seen_price: { heron: 3 } }, requestId);
const undo = (person: Person, event: string) => rpc(person, 'event.undo', 'undo_request', { event_id: event });

/** An offer that is ready now, for 3 heron. */
const offered = async (who: Who = 'wren', days = 0): Promise<string> => {
  const asked = await ask(who === 'wren' ? world.playerA : world.playerB, undefined, who);
  expect(asked.error).toBeNull();
  expect((await answer(asked.data!, { heron: 3 }, days)).error).toBeNull();
  return asked.data!;
};
const coins = async (of: Who) => must(await world.admin.from('purses').select('coins').eq('id', purses[of]).single()).coins as Row;
const pack = async (of: Who) => (must(await world.admin.from('inventory_lines').select('name, qty').eq('actor_id', actors[of])) as Row[]).map((l) => `${String(l.name)} ×${Number(l.qty)}`).sort();
const lines = async () => must(await world.admin.from('events').select('id, type, target_table, target_id, audience, owner_user_id').eq('campaign_id', campaignId).order('seq')) as Row[];
const newest = async (type: string, table = 'requests') => String((await lines()).filter((l) => l.type === type && l.target_table === table).at(-1)!.id);

beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Moth Road', created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player')]).select('user_id'));
  const pc = (name: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active' });
  const [wren, ash] = must(await world.admin.from('actors').insert([pc('Wren', world.playerA), pc('Ash', world.playerB)]).select('id')) as { id: string }[];
  Object.assign(actors, { wren: wren!.id, ash: ash!.id });
  for (const who of ['wren', 'ash'] as const) purses[who] = must(await world.admin.from('purses').select('id').eq('actor_id', actors[who]).single()).id as string;
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Moth market', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, created_by: world.gm.id, option_choices: {}, priority: 1 }).select('id'));
  const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  const rules = { currency: [{ key: 'heron', valueInBase: 10 }, { key: 'bit', valueInBase: 1 }], settlement: { services: [{ id: 'general', name: 'General goods', kind: 'buy' }] } };
  must(await world.admin.from('library_entries').insert([
    entry('rulesSet', 'rules', rules),
    entry('item', 'rope', { category: 'gear', stack: 10, value: { heron: 3 }, availability: { chance: 'always' } }),
    entry('location', 'market', {}),
  ]).select('id'));
  const town = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe' }).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: town }).select('id'));
  expect((await rpc(world.gm, 'shop.setStock', 'set_in_town_shop', { campaign: campaignId, town, shop: 'service:general', what: 'stock', value: false, trade: 'goods', make: '', item: 'rope' })).error).toBeNull();
}, 120_000);

beforeEach(async () => {
  await world.admin.from('requests').delete().eq('campaign_id', campaignId);
  await world.admin.from('inventory_lines').delete().in('actor_id', [actors.wren, actors.ash]);
  for (const who of ['wren', 'ash'] as const) must(await world.admin.from('purses').update({ coins: { heron: 7 } }).eq('id', purses[who]).select('id'));
});

afterAll(async () => {
  // The last test left an ask there: it goes with its campaign.
  expect((await world.admin.from('campaigns').delete().eq('id', campaignId)).error).toBeNull();
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('1. at the same moment, and sent again', () => {
  /** Runs all while another session holds that ask, until each waits. */
  const together = async <T>(id: string, all: (() => Promise<T>)[]) => {
    const names = ['answer_shop_ask', 'order_shop_ask', 'drop_shop_ask', 'buy_shop_ask'];
    const { ended } = await holdWhile(`perform 1 from public.requests where id = '${id}' for update;`, `count(*) filter (where s.wait_event_type = 'Lock' and (${names.map((n) => `s.query ilike '%${n}%'`).join(' or ')})) >= ${all.length}`);
    const answers = await Promise.all(all.map((one) => one()));
    await ended;
    return answers;
  };
  const stepsOf = async (type: string, id: string) => (await lines()).filter((l) => l.type === type && l.target_id === id).length;

  it('the same ask twice at the same moment, and once more later, is one ask', async () => {
    const requestId = crypto.randomUUID();
    const both = await Promise.all([0, 1].map(() => ask(world.playerA, requestId)));
    const again = await ask(world.playerA, requestId);
    expect([...both, again].map((a) => [a.error, a.data])).toEqual([0, 1, 2].map(() => [null, both[0]!.data]));
    expect(must(await world.admin.from('requests').select('id').eq('campaign_id', campaignId))).toHaveLength(1);
  }, 60_000);

  it.each(['shop.answer', 'shop.order', 'shop.drop'] as const)('the same %s twice at the same moment, and once more later, is one step', async (type) => {
    const id = await offered();
    const { version } = await row(id);
    const requestId = crypto.randomUUID();
    const step = { 'shop.answer': () => answer(id, { heron: 5 }, 2, requestId), 'shop.order': () => order(world.playerA, id, requestId, version), 'shop.drop': () => drop(world.playerA, id, requestId, version) }[type];
    const known = await stepsOf(type, id);
    const all = [...(await together(id, [step, step])), await step()];
    expect(all.map((a) => [a.error, a.data])).toEqual(all.map(() => [null, id]));
    expect([(await stepsOf(type, id)) - known, (await row(id)).version]).toEqual([1, version + 1]);
  }, 60_000);

  it('the same purchase twice pays once and gives the one thing back; two purchases of one order: one of the two', async () => {
    const id = await offered();
    const requestId = crypto.randomUUID();
    const both = await together(id, [0, 1].map(() => () => buy(world.playerA, id, requestId)));
    const again = await buy(world.playerA, id, requestId);
    expect([...both, again].map((a) => [a.error, a.data])).toEqual([0, 1, 2].map(() => [null, both[0]!.data]));
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 4 }, ['rope ×2']]);

    const next = await offered();
    const two = await together(next, [() => buy(world.playerA, next), () => buy(world.gm, next)]);
    expect(two.filter((a) => a.error === null)).toHaveLength(1);
    expect(two.find((a) => a.error)!.error!.message).toBe('That was closed already. You paid nothing.');
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 1 }, ['rope ×4']]);
  }, 60_000);

  it('two devices that order one offer: one orders, and the other is told that it changed', async () => {
    const id = await offered();
    const { version } = await row(id);
    const both = await together(id, [0, 1].map(() => () => order(world.playerA, id, undefined, version)));
    expect(both.map((a) => a.error?.code ?? 'ordered').sort()).toEqual(['GR409', 'ordered']);
    expect(await row(id)).toMatchObject({ reply: 'accept', version: version + 1 });
  }, 60_000);

  it('the GM changes the price while the player orders: the order holds what the player read, or there is none', async () => {
    const id = await offered();
    const { version } = await row(id);
    const [ordering, changing] = await together(id, [() => order(world.playerA, id, undefined, version), () => answer(id, { heron: 6 }, 1, undefined, version)]);
    const now = await row(id);
    if (ordering!.error === null) {
      expect(changing!.error?.message).toBe('The player has answered already.');
      expect(now).toMatchObject({ reply: 'accept', answer: { price: { heron: 3 } } });
    } else {
      expect([ordering!.error.code, changing!.error]).toEqual(['GR409', null]);
      expect(now).toMatchObject({ reply: null, answer: { price: { heron: 6 } } });
    }
  }, 60_000);

  it('a request sent again for another ask or another character gives nothing of the first', async () => {
    const requestId = crypto.randomUUID();
    const mine = await ask(world.playerA, requestId);
    for (const [person, who] of [[world.playerA, 'ash'], [world.playerB, 'wren'], [world.outsider, 'wren'], [world.gm, 'wren']] as const) {
      expect(await ask(person, requestId, who).then((a) => [a.data, a.error?.code]), who).toEqual([null, '42501']);
    }
    const theirs = await ask(world.playerB, requestId, 'ash');
    expect([theirs.error, theirs.data === mine.data]).toEqual([null, false]);

    const [first, second] = [await offered(), await offered('ash')];
    const buying = crypto.randomUUID();
    expect((await buy(world.playerA, first, buying)).error).toBeNull();
    for (const step of [() => buy(world.playerA, second, buying), () => order(world.playerA, second, buying), () => drop(world.playerA, second, buying)]) {
      const sent = await step();
      expect([sent.data, sent.error?.code]).toEqual([null, '42501']);
    }
    expect(await row(second)).toMatchObject({ reply: null, closed: null });
  }, 60_000);
});

describe('2. what others learn', () => {
  const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId)) as { user_id: string | null; tick: number; place_at: number; rest_at: number }[];
  const own = (rows: Awaited<ReturnType<typeof ticks>>, person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;
  const readsOf = async (person: Person, wrote: Row[]) => (must(await person.db.from('events').select('id').in('id', wrote.map((l) => String(l.id)))) as Row[]).length;

  it.each(['the player', 'the GM'] as const)('each step, by %s where they may, and each Undo: the campaign hears of the clock alone, and every line is the owner’s', async (who) => {
    const person = who === 'the GM' ? world.gm : world.playerA;
    const known = (await lines()).length;
    let id = '';
    const steps: (() => Promise<{ error: unknown }>)[] = [
      async () => {
        const done = await ask(world.playerA);
        id = done.data ?? '';
        return done;
      },
      () => answer(id, { heron: 3 }, 0),
      () => answer(id, null, 0),
      async () => undo(world.gm, await newest('shop.answer')),
      () => order(person, id),
      () => buy(person, id),
      async () => undo(person, await newest('shop.buy', 'inventory_lines')),
      () => drop(person, id),
      async () => undo(person, await newest('shop.drop')),
    ];
    for (const [at, step] of steps.entries()) {
      const before = await ticks();
      expect((await step()).error, `step ${at}`).toBeNull();
      const after = await ticks();
      const whole = (rows: typeof before) => rows.filter((r) => r.user_id === null).map((r) => [r.place_at, r.rest_at]);
      expect([whole(after), own(after, world.playerB)], `step ${at}`).toEqual([whole(before), own(before, world.playerB)]);
      expect(own(after, world.playerA), `step ${at}`).toBeGreaterThan(own(before, world.playerA));
      expect(own(after, world.gm), `step ${at}, the GM's notice`).toBeGreaterThan(own(before, world.gm));
    }
    const wrote = (await lines()).slice(known);
    expect(wrote.filter((l) => l.audience !== 'owner' || l.owner_user_id !== world.playerA.id)).toEqual([]);
    expect([await readsOf(world.playerA, wrote), await readsOf(world.gm, wrote), await readsOf(world.playerB, wrote)]).toEqual([wrote.length, wrote.length, 0]);
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 7 }, []]);
  }, 60_000);

  it('another player reads no row of an ask, and no read of the asks answers them', async () => {
    const id = await offered();
    for (const [person, rows] of [[world.playerA, 1], [world.gm, 1], [world.playerB, 0], [world.outsider, 0]] as const) {
      expect((await person.db.from('requests').select('id').eq('id', id)).data).toHaveLength(rows);
    }
    for (const person of [world.playerA, world.playerB, world.outsider]) expect((await person.db.rpc('shop_asks_for_gm', { campaign: campaignId })).data).toBeNull();
    expect((await world.gm.db.rpc('shop_asks_for_gm', { campaign: campaignId })).data).toMatchObject([{ id }]);
  });
});

describe('3. rights', () => {
  it('no write past the commands reaches an ask, by its player or by the GM, and the functions from before do nothing to one', async () => {
    const id = await offered();
    const before = JSON.stringify(await row(id));
    const { version } = await row(id);
    for (const person of [world.playerA, world.gm]) {
      const db = tagged(person, 'request.answer', crypto.randomUUID());
      for (const change of [{ reply: 'accept' }, { answer: { kind: 'shopAsk', price: { heron: 0 }, days: 0 } }, { closed: 'bought' }, { ready_seconds: 0 }, { status: 'withdrawn' }, { kind: 'purchase' }]) await db.from('requests').update(change).eq('id', id).select('id');
      await db.from('requests').delete().eq('id', id);
      const made = await db.from('requests').insert({ campaign_id: campaignId, group_number: 1, requester_id: person.id, actor_id: actors.wren, kind: 'shopAsk', direction: 'playerAsks', prompt: { name: 'rope', count: 1 } }).select('id');
      expect(made.error).not.toBeNull();
      expect((await db.rpc('answer_request', { request: id, answer: { kind: 'shopAsk', price: { heron: 0 }, days: 0 }, seen_version: version })).error?.code).toMatch(/^(42501|P0001)$/);
      expect((await db.rpc('withdraw_request', { request: id, seen_version: version })).error?.code).toMatch(/^(42501|P0001)$/);
    }
    expect(JSON.stringify(await row(id))).toBe(before);
    expect(must(await world.admin.from('requests').select('id').eq('campaign_id', campaignId))).toHaveLength(1);
  });

  it('nobody calls the inner functions or reads the inner table, and the public ones are for the signed in', () => {
    const may = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
         where p.proname in ('is_town_request', 'request_rules_shop_ask', 'town_request_for_me', 'town_request_told', 'town_shop_row', 'shop_ask_for', 'shop_ask_open', 'shop_ready_at', 'begin_shop_step', 'at_shop_ask',
           'shop_asks_read', 'shop_ask_said', 'ask_in_town_shop', 'answer_shop_ask', 'order_shop_ask', 'drop_shop_ask', 'buy_shop_ask', 'shop_asks_for_gm') and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
      ),
    ) as Row[];
    // The three inner ones are asked by the access rule and by the Undo, as the one who asks: each checks who that is.
    expect(may.map((f) => `${String(f.name)}, ${String(f.role)}`)).toEqual(
      ['answer_shop_ask', 'ask_in_town_shop', 'buy_shop_ask', 'drop_shop_ask', 'is_town_request', 'order_shop_ask', 'shop_ask_said', 'shop_asks_for_gm', 'town_request_for_me'].map((name) => `${name}, authenticated`),
    );
    const table = JSON.parse(runSql(sqlTarget(), `select r.role from (values ('anon'), ('authenticated')) r(role) where has_table_privilege(r.role, 'private.shop_asks', 'select, insert, update, delete')`)) as Row[];
    expect(table).toEqual([]);
  });
});
