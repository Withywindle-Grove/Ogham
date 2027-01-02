// #2680 (docs/specs/town.md, TWN9; L7, L8 and L15; the migration …_town_2680_service_asks.sql): what the shared scenarios
// (townServiceAsks, townServiceAsksHidden, townServiceAsksUndo) can't hold: two devices at the same moment, a request sent
// again, the campaign's signal, a write past the commands, and the rights. A local database only; every name is invented.
//   Purpose:
//   1. The same ask, answer and payment twice, at the same moment and once more later, is one. Two payments of one offer: one
//      pays, and the other is told that it was closed. So for the three ways to pay. A request sent again for another
//      character, or by another person, gives nothing of the first.
//   2. Each step tells the campaign that the clock moved and nothing more, and every line is the owner's own.
//   3. Nobody reads the table of the asks, no write past the commands reaches an ask, and the inner functions are nobody's to
//      call.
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
const [TELLER, STALL] = ['service:teller', 'place:stall'];
/** The lines of the stall that have no price: one sells a horn, the other works on an item. */
const [HORN, MEND] = ['service:keeper:horn', 'service:keeper:mend'];

const rpc = async (person: Person, command: string, name: string, args: Row, requestId: string = crypto.randomUUID()) => {
  const { data, error } = await tagged(person, command, requestId).rpc(name as 'drop_service_ask', args as { ask: string; seen_version: number });
  return { data: data as string | null, error };
};
const ask = (person: Person, requestId?: string, who: Who = 'wren', ref = TELLER) =>
  rpc(person, 'service.ask', 'ask_town_service', { campaign: campaignId, actor: actors[who], entry_key: ref === TELLER ? TELLER : STALL, ref }, requestId);
const answer = (id: string, heron: number, requestId?: string, seen?: number) => rpc(world.gm, 'service.answer', 'answer_service_ask', { ask: id, price: { heron }, ...(seen ? { seen_version: seen } : {}) }, requestId);
const pay = (person: Person, id: string, requestId?: string) => rpc(person, 'service.pay', 'pay_service_ask', { ask: id, seen_price: { heron: 2 } }, requestId);
const buy = (person: Person, id: string, requestId?: string) => rpc(person, 'shop.buy', 'buy_service_ask', { ask: id, seen_price: { heron: 2 } }, requestId);
const leave = (person: Person, id: string, line: string, requestId?: string) => rpc(person, 'service.leaveItem', 'leave_for_service_ask', { ask: id, line, seen_price: { heron: 2 } }, requestId);
const row = async (id: string) => must(await world.admin.from('requests').select('status, answer, reply, closed, version').eq('id', id).single()) as Row & { version: number };
const coins = async (of: Who = 'wren') => must(await world.admin.from('purses').select('coins').eq('id', purses[of]).single()).coins as Row;
const pack = async () => (must(await world.admin.from('inventory_lines').select('name, qty').eq('actor_id', actors.wren)) as { name: string; qty: number }[]).map((l) => `${l.name} ×${l.qty}`).sort();
const lines = async () => must(await world.admin.from('events').select('id, type, audience, owner_user_id').eq('campaign_id', campaignId).order('seq')) as Row[];
const pages = async (qty: number) =>
  must(await world.admin.from('inventory_lines').insert({ campaign_id: campaignId, actor_id: actors.wren, name: 'Torn page', category: 'gear', qty, stack: 5, how_got: 'found' }).select('id').single()).id as string;
const offered = async (ref = TELLER): Promise<string> => {
  const asked = await ask(world.playerA, undefined, 'wren', ref);
  expect(asked.error).toBeNull();
  expect((await answer(asked.data!, 2)).error).toBeNull();
  return asked.data!;
};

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
  const services = [{ id: 'horn', name: 'A tin horn', itemId: 'horn', price: 'Ask' }, { id: 'mend', name: 'A page mended', price: 'Ask', onItem: true }];
  must(
    await world.admin.from('library_entries').insert([
      entry('rulesSet', 'rules', { currency: [{ key: 'heron', valueInBase: 1 }], settlement: { services: [{ id: 'teller', name: 'Bone teller', kind: 'identify' }] } }),
      entry('location', 'market', {}), entry('location', 'stall', { parentId: 'market', offers: 'service' }), entry('item', 'horn', { category: 'gear', value: { heron: 1 } }), entry('shop', 'keeper', { locationId: 'stall', services }),
    ]).select('id'),
  );
  const place = (id: string, name: string, more: object = {}) => ({ campaign_id: campaignId, name, pack_id: packId, pack_entry_id: id, ...more });
  const town = must(await world.admin.from('places').insert(place('market', 'Moth Market', { safety: 'safe', town: { [STALL]: { name: 'The Horn Stall', kind: 'other', shown: true, open: true } } })).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: town }).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
  expect((await rpc(world.gm, 'town.moveTo', 'move_in_town', { campaign: campaignId, who: [actors.wren], spot: STALL })).error).toBeNull();
}, 120_000);

beforeEach(async () => {
  await world.admin.from('requests').delete().eq('campaign_id', campaignId);
  await world.admin.from('town_left_items').delete().eq('campaign_id', campaignId);
  await world.admin.from('inventory_lines').delete().in('actor_id', [actors.wren, actors.ash]);
  for (const who of ['wren', 'ash'] as const) must(await world.admin.from('purses').update({ coins: { heron: 7 } }).eq('id', purses[who]).select('id'));
});

afterAll(async () => {
  expect((await world.admin.from('campaigns').delete().eq('id', campaignId)).error).toBeNull();
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('1. at the same moment, and sent again', () => {
  /** Runs all while another session holds that row, until each waits. */
  const together = async <T>(table: 'purses' | 'requests', id: string, all: (() => Promise<T>)[]) => {
    const { ended } = await holdWhile(
      `perform 1 from public.${table} where id = '${id}' for update;`,
      `count(*) filter (where s.wait_event_type = 'Lock' and (s.query ilike '%\\_service\\_ask%')) >= ${all.length}`,
    );
    const answers = await Promise.all(all.map((one) => one()));
    await ended;
    return answers;
  };

  it('the same ask twice is one, the same answer twice counts once, and of two answers one is told that it changed', async () => {
    const requestId = crypto.randomUUID();
    const both = await Promise.all([0, 1].map(() => ask(world.playerA, requestId)));
    const again = await ask(world.playerA, requestId);
    expect([...both, again].map((a) => [a.error, a.data])).toEqual([0, 1, 2].map(() => [null, both[0]!.data]));
    const id = both[0]!.data!;
    expect(must(await world.admin.from('requests').select('id').eq('campaign_id', campaignId))).toEqual([{ id }]);
    const answerId = crypto.randomUUID();
    const step = () => answer(id, 5, answerId, 1);
    const same = [...(await together('requests', id, [step, step])), await step()];
    expect(same.map((a) => [a.error, a.data])).toEqual(same.map(() => [null, id]));
    expect((await row(id)).version).toBe(2);
    const two = await together('requests', id, [() => answer(id, 6, undefined, 2), () => answer(id, 7, undefined, 2)]);
    expect(two.map((a) => a.error?.code ?? 'answered').sort()).toEqual(['GR409', 'answered']);
  }, 60_000);

  it.each([
    ['a service', TELLER, (id: string) => (person: Person, requestId?: string) => pay(person, id, requestId), ['Torn page ×3']],
    ['a line that sells a thing', HORN, (id: string) => (person: Person, requestId?: string) => buy(person, id, requestId), ['Torn page ×3', 'horn ×1']],
    ['a line that works on an item', MEND, (id: string, page: string) => (person: Person, requestId?: string) => leave(person, id, page, requestId), ['Torn page ×2']],
  ] as const)('%s: the same payment twice pays once; two payments of one offer: one of the two', async (_says, ref, way, after) => {
    const page = await pages(3);
    const step = way(await offered(ref), page);
    const requestId = crypto.randomUUID();
    const once = () => step(world.playerA, requestId);
    const all = [...(await together('purses', purses.wren, [once, once])), await once()];
    expect(all.map((a) => a.error)).toEqual([null, null, null]);
    expect(new Set(all.map((a) => a.data)).size).toBe(1);
    expect([await coins(), await pack()]).toEqual([{ heron: 5 }, after]);
    const next = way(await offered(ref), page);
    const two = await together('purses', purses.wren, [() => next(world.playerA), () => next(world.gm)]);
    expect(two.map((a) => a.error?.message ?? 'paid').sort()).toEqual(['That was closed already. You paid nothing.', 'paid']);
    expect(await coins()).toEqual({ heron: 3 });
  }, 60_000);

  it('a request sent again for another character, or by another person, gives nothing of the first', async () => {
    const [asked, paid, bought, left] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    const page = await pages(1);
    expect((await ask(world.playerA, asked)).error).toBeNull();
    const [teller, horn, mend] = [await offered(), await offered(HORN), await offered(MEND)];
    for (const done of [await pay(world.playerA, teller, paid), await buy(world.playerA, horn, bought), await leave(world.playerA, mend, page, left)]) expect(done.error).toBeNull();
    for (const [person, who] of [[world.playerA, 'ash'], [world.playerB, 'wren'], [world.outsider, 'wren'], [world.gm, 'wren']] as const) expect(await ask(person, asked, who).then((a) => [a.data, a.error?.code]), who).toEqual([null, '42501']);
    for (const person of [world.playerB, world.outsider]) {
      for (const run of [() => pay(person, teller, paid), () => buy(person, horn, bought), () => leave(person, mend, page, left)]) expect(await run().then((a) => [a.data, a.error?.code])).toEqual([null, '42501']);
    }
    // One request pays one ask: another ask under it is not taken for done.
    const other = await offered();
    const again = await pay(world.playerA, other, paid);
    expect([again.data === teller, (await row(other)).closed === null || again.error === null]).toEqual([false, true]);
  }, 60_000);
});

describe('2. what others learn', () => {
  const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId)) as { user_id: string | null; tick: number; place_at: number; rest_at: number }[];
  const own = (rows: Awaited<ReturnType<typeof ticks>>, person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;

  it('each step tells the campaign of the clock alone, and every line is the owner’s', async () => {
    const known = (await lines()).length;
    let id = '';
    const undo = async () => rpc(world.playerA, 'event.undo', 'undo_request', { event_id: String((await lines()).filter((l) => l.type === 'service.pay').at(-1)!.id) });
    const steps: (() => Promise<{ error: unknown }>)[] = [
      async () => {
        const done = await ask(world.playerA);
        id = done.data ?? '';
        return done;
      },
      () => answer(id, 2),
      () => pay(world.playerA, id),
      undo,
      async () => rpc(world.playerA, 'service.drop', 'drop_service_ask', { ask: id, seen_version: (await row(id)).version }),
    ];
    for (const [at, step] of steps.entries()) {
      const before = await ticks();
      expect((await step()).error, `step ${at}`).toBeNull();
      const after = await ticks();
      const whole = (rows: typeof before) => rows.filter((r) => r.user_id === null).map((r) => [r.place_at, r.rest_at]);
      expect([whole(after), own(after, world.playerB)], `step ${at}`).toEqual([whole(before), own(before, world.playerB)]);
      for (const person of [world.playerA, world.gm]) expect(own(after, person), `step ${at}`).toBeGreaterThan(own(before, person));
    }
    const wrote = (await lines()).slice(known);
    expect(wrote.length).toBeGreaterThan(steps.length);
    expect(wrote.filter((l) => l.audience !== 'owner' || l.owner_user_id !== world.playerA.id)).toEqual([]);
    const read = await Promise.all([world.playerA, world.gm, world.playerB].map(async (person) => (must(await person.db.from('events').select('id').in('id', wrote.map((l) => String(l.id)))) as Row[]).length));
    expect(read).toEqual([wrote.length, wrote.length, 0]);
    expect(await coins()).toEqual({ heron: 7 });
  }, 60_000);
});

describe('3. rights', () => {
  it('no write past the commands reaches an ask for a service, by its player or by the GM', async () => {
    const id = await offered();
    const before = JSON.stringify(await row(id));
    for (const person of [world.playerA, world.gm]) {
      const db = tagged(person, 'request.answer', crypto.randomUUID());
      for (const change of [{ reply: 'accept' }, { answer: { kind: 'serviceAsk', price: { heron: 0 } } }, { closed: 'paid' }, { status: 'withdrawn' }]) await db.from('requests').update(change).eq('id', id).select('id');
      await db.from('requests').delete().eq('id', id);
      const made = await db.from('requests').insert({ campaign_id: campaignId, group_number: 1, requester_id: person.id, actor_id: actors.wren, kind: 'serviceAsk', direction: 'playerAsks', prompt: { count: 1 } }).select('id');
      expect(made.error).not.toBeNull();
    }
    expect(JSON.stringify(await row(id))).toBe(before);
    for (const [person, rows] of [[world.playerA, 1], [world.gm, 1], [world.playerB, 0], [world.outsider, 0]] as const) expect((await person.db.from('requests').select('id').eq('id', id)).data).toHaveLength(rows);
    for (const person of [world.playerA, world.playerB, world.outsider]) expect((await person.db.rpc('service_asks_for_gm', { campaign: campaignId })).data).toBeNull();
  });

  it('nobody calls the inner functions or reads the table, and the public ones are for the signed in', () => {
    const may = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
         where p.proname in ('request_rules_service_ask', 'service_ask_for', 'service_ask_to_pay', 'service_ask_due', 'leave_for_service', 'service_asks_read', 'undo_left_item', 'town_part_orders', 'shop_ask_said', 'is_town_request',
           'ask_town_service', 'answer_service_ask', 'drop_service_ask', 'pay_service_ask', 'buy_service_ask', 'leave_for_service_ask', 'leave_at_town_service', 'service_asks_for_gm', 'town_services_for_players')
           and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
      ),
    ) as Row[];
    // The kinds of a town, and the place of an ask, are asked for as the one who reads; the second answers the GM alone. The
    // Undo of a left item runs as the one who undoes, and checks that person itself (#2265).
    expect(may.map((f) => `${String(f.name)}, ${String(f.role)}`)).toEqual(
      ['answer_service_ask', 'ask_town_service', 'buy_service_ask', 'drop_service_ask', 'is_town_request', 'leave_at_town_service', 'leave_for_service_ask', 'pay_service_ask', 'service_asks_for_gm', 'shop_ask_said', 'town_services_for_players', 'undo_left_item'].map((name) => `${name}, authenticated`),
    );
    const table = JSON.parse(runSql(sqlTarget(), `select r.role from (values ('anon'), ('authenticated')) r(role) where has_table_privilege(r.role, 'private.service_asks', 'select, insert, update, delete')`)) as Row[];
    expect(table).toEqual([]);
  });
});
