// #2263 (docs/specs/town.md, TWN8; L6 to L8; the migration …_town_2263_sell.sql): what the shared scenarios (townSell,
// townSellHidden, townSellUndo) can't hold: two devices at the same moment, a request sent again, the campaign's signal, a
// write past the commands, and the rights. A local database only; every name is invented.
//   Purpose:
//   1. The same sale, ask, answer and taking of an offer twice, at the same moment and once more later, is one. Two devices
//      that sell the same thing: one sells it, and the other is told that it is gone; the purse has the coins once. A request
//      sent again for another character, or by another person, gives nothing of the first.
//   2. Each step tells the campaign that the clock moved and nothing more, and every line is the owner's own.
//   3. Nobody reads the table of the asks to sell, no write past the commands reaches an ask, and the inner functions are
//      nobody's to call.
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
const KEY = 'service:general';

const rpc = async (person: Person, command: string, name: string, args: Row, requestId: string = crypto.randomUUID()) => {
  const { data, error } = await tagged(person, command, requestId).rpc(name as 'drop_shop_sale', args as { ask: string; seen_version: number });
  return { data: data as string | null, error };
};
/** A cup worth 4 herons, or an odd stone with no price, in a character's pack: the id of its line. */
const thing = async (priced: boolean, qty = 1, who: Who = 'wren') =>
  must(
    await world.admin.from('inventory_lines')
      .insert({ campaign_id: campaignId, actor_id: actors[who], name: priced ? 'Tin cup' : 'Odd stone', category: 'gear', qty, stack: 5, how_got: 'found', item_data: priced ? { madeValue: { heron: 4 } } : {} })
      .select('id').single(),
  ).id as string;
const sell = (person: Person, line: string, requestId?: string, who: Who = 'wren', count = 1) =>
  rpc(person, 'shop.sell', 'sell_in_town_shop', { campaign: campaignId, actor: actors[who], entry_key: KEY, line, how_many: count, seen_price: { heron: 2 * count } }, requestId);
const ask = (person: Person, line: string, requestId?: string, who: Who = 'wren') => rpc(person, 'shop.askSale', 'ask_town_shop_to_buy', { campaign: campaignId, actor: actors[who], entry_key: KEY, line, how_many: 1 }, requestId);
const answer = (id: string, heron: number, requestId?: string, seen?: number) => rpc(world.gm, 'shop.answerSale', 'answer_shop_sale', { ask: id, price: { heron }, ...(seen ? { seen_version: seen } : {}) }, requestId);
const take = (person: Person, id: string, requestId?: string) => rpc(person, 'shop.sell', 'sell_shop_offer', { ask: id, seen_price: { heron: 5 } }, requestId);
const row = async (id: string) => must(await world.admin.from('requests').select('status, answer, reply, closed, version').eq('id', id).single()) as Row & { version: number };
const coins = async (of: Who) => must(await world.admin.from('purses').select('coins').eq('id', purses[of]).single()).coins as Row;
const pack = async (of: Who) => (must(await world.admin.from('inventory_lines').select('name, qty').eq('actor_id', actors[of])) as { name: string; qty: number }[]).map((l) => `${l.name} ×${l.qty}`);
const lines = async () => must(await world.admin.from('events').select('id, type, audience, owner_user_id').eq('campaign_id', campaignId).order('seq')) as Row[];
const offered = async (): Promise<string> => {
  const asked = await ask(world.playerA, await thing(false));
  expect(asked.error).toBeNull();
  expect((await answer(asked.data!, 5)).error).toBeNull();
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
  const rules = { currency: [{ key: 'heron', valueInBase: 1 }], settlement: { services: [{ id: 'general', name: 'General goods', kind: 'buy' }] } };
  must(await world.admin.from('library_entries').insert([entry('rulesSet', 'rules', rules), entry('location', 'market', {})]).select('id'));
  const town = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe' }).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: town }).select('id'));
  expect((await rpc(world.gm, 'shop.setBuying', 'set_in_town_shop', { campaign: campaignId, town, shop: KEY, what: 'share', value: 50 })).error).toBeNull();
}, 120_000);

beforeEach(async () => {
  await world.admin.from('requests').delete().eq('campaign_id', campaignId);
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
    const { ended } = await holdWhile(`perform 1 from public.${table} where id = '${id}' for update;`, `count(*) filter (where s.wait_event_type = 'Lock' and (s.query ilike '%sell_in_town_shop%' or s.query ilike '%sell_shop_offer%' or s.query ilike '%answer_shop_sale%')) >= ${all.length}`);
    const answers = await Promise.all(all.map((one) => one()));
    await ended;
    return answers;
  };

  it('the same sale twice at the same moment, and once more later, sells once', async () => {
    const cups = await thing(true, 3);
    const requestId = crypto.randomUUID();
    const step = () => sell(world.playerA, cups, requestId);
    const all = [...(await together('purses', purses.wren, [step, step])), await step()];
    expect(all.map((a) => [a.error, a.data])).toEqual(all.map(() => [null, purses.wren]));
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 9 }, ['Tin cup ×2']]);
  }, 60_000);

  it('two devices that sell the same thing: one sells it, the other is told that it is gone, and the coins come once', async () => {
    const cup = await thing(true);
    const both = await together('purses', purses.wren, [() => sell(world.playerA, cup), () => sell(world.gm, cup)]);
    expect(both.map((a) => a.error?.code ?? 'sold').sort()).toEqual(['GR427', 'sold']);
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 9 }, []]);
  }, 60_000);

  it('the same ask twice is one, the same answer twice counts once, and of two answers one is told that it changed', async () => {
    const stone = await thing(false);
    const requestId = crypto.randomUUID();
    const both = await Promise.all([0, 1].map(() => ask(world.playerA, stone, requestId)));
    const again = await ask(world.playerA, stone, requestId);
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

  it('the same taking of an offer twice pays once; two takings of one offer: one of the two', async () => {
    const id = await offered();
    const requestId = crypto.randomUUID();
    const step = () => take(world.playerA, id, requestId);
    const all = [...(await together('purses', purses.wren, [step, step])), await step()];
    expect(all.map((a) => [a.error, a.data])).toEqual(all.map(() => [null, purses.wren]));
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 12 }, []]);
    const next = await offered();
    const two = await together('purses', purses.wren, [() => take(world.playerA, next), () => take(world.gm, next)]);
    expect(two.map((a) => a.error?.message ?? 'sold').sort()).toEqual(['That was closed already. You sold nothing.', 'sold']);
    expect(await coins('wren')).toEqual({ heron: 17 });
  }, 60_000);

  it('a request sent again for another character, or by another person, gives nothing of the first', async () => {
    const [sale, asked, taken] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    const [cups, stone, theirs] = [await thing(true, 3), await thing(false), await thing(true, 1, 'ash')];
    expect((await sell(world.playerA, cups, sale)).data).toBe(purses.wren);
    expect((await ask(world.playerA, stone, asked)).error).toBeNull();
    const id = await offered();
    expect((await take(world.playerA, id, taken)).data).toBe(purses.wren);
    for (const [person, who] of [[world.playerA, 'ash'], [world.playerB, 'wren'], [world.outsider, 'wren']] as const) {
      for (const run of [() => sell(person, cups, sale, who), () => ask(person, stone, asked, who)]) expect(await run().then((a) => [a.data, a.error?.code]), who).toEqual([null, '42501']);
    }
    for (const person of [world.playerB, world.outsider]) expect(await take(person, id, taken).then((a) => [a.data, a.error?.code])).toEqual([null, '42501']);
    // The GM may sell for both: the second one, under the first one's request, is refused and not taken for done.
    const mine = crypto.randomUUID();
    expect((await sell(world.gm, cups, mine)).data).toBe(purses.wren);
    expect(await sell(world.gm, theirs, mine, 'ash').then((a) => [a.data, a.error?.code])).toEqual([null, '42501']);
    expect([await coins('ash'), await pack('ash')]).toEqual([{ heron: 7 }, ['Tin cup ×1']]);
  }, 60_000);
});

describe('2. what others learn', () => {
  const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId)) as { user_id: string | null; tick: number; place_at: number; rest_at: number }[];
  const own = (rows: Awaited<ReturnType<typeof ticks>>, person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;

  it('each step tells the campaign of the clock alone, and every line is the owner’s', async () => {
    const [stone, cup] = [await thing(false), await thing(true)];
    const known = (await lines()).length;
    let id = '';
    const undo = async () => rpc(world.playerA, 'event.undo', 'undo_request', { event_id: String((await lines()).filter((l) => l.type === 'shop.sell').at(-1)!.id) });
    const steps: (() => Promise<{ error: unknown }>)[] = [
      () => sell(world.playerA, cup),
      undo,
      async () => {
        const done = await ask(world.playerA, stone);
        id = done.data ?? '';
        return done;
      },
      () => answer(id, 5),
      () => take(world.playerA, id),
      undo,
      async () => rpc(world.playerA, 'shop.dropSale', 'drop_shop_sale', { ask: id, seen_version: (await row(id)).version }),
    ];
    for (const [at, step] of steps.entries()) {
      const before = await ticks();
      expect((await step()).error, `step ${at}`).toBeNull();
      const after = await ticks();
      const whole = (rows: typeof before) => rows.filter((r) => r.user_id === null).map((r) => [r.place_at, r.rest_at]);
      expect([whole(after), own(after, world.playerB)], `step ${at}`).toEqual([whole(before), own(before, world.playerB)]);
      // A sale at the shop's own price is the seller's alone, as a purchase is (#2259); an ask is the GM's too.
      for (const person of at < 2 ? [world.playerA] : [world.playerA, world.gm]) expect(own(after, person), `step ${at}`).toBeGreaterThan(own(before, person));
    }
    const wrote = (await lines()).slice(known);
    expect(wrote.length).toBeGreaterThan(steps.length);
    expect(wrote.filter((l) => l.audience !== 'owner' || l.owner_user_id !== world.playerA.id)).toEqual([]);
    const read = await Promise.all([world.playerA, world.gm, world.playerB].map(async (person) => (must(await person.db.from('events').select('id').in('id', wrote.map((l) => String(l.id)))) as Row[]).length));
    expect(read).toEqual([wrote.length, wrote.length, 0]);
    expect([await coins('wren'), (await pack('wren')).sort()]).toEqual([{ heron: 7 }, ['Odd stone ×1', 'Tin cup ×1']]);
  }, 60_000);
});

describe('3. rights', () => {
  it('no write past the commands reaches an ask to sell, by its player or by the GM', async () => {
    const id = await offered();
    const before = JSON.stringify(await row(id));
    for (const person of [world.playerA, world.gm]) {
      const db = tagged(person, 'request.answer', crypto.randomUUID());
      for (const change of [{ reply: 'accept' }, { answer: { kind: 'shopSell', price: { heron: 900 } } }, { closed: 'sold' }, { status: 'withdrawn' }]) await db.from('requests').update(change).eq('id', id).select('id');
      await db.from('requests').delete().eq('id', id);
      const made = await db.from('requests').insert({ campaign_id: campaignId, group_number: 1, requester_id: person.id, actor_id: actors.wren, kind: 'shopSell', direction: 'playerAsks', prompt: { count: 1 } }).select('id');
      expect(made.error).not.toBeNull();
    }
    expect(JSON.stringify(await row(id))).toBe(before);
    for (const [person, rows] of [[world.playerA, 1], [world.gm, 1], [world.playerB, 0], [world.outsider, 0]] as const) expect((await person.db.from('requests').select('id').eq('id', id)).data).toHaveLength(rows);
    for (const person of [world.playerA, world.playerB, world.outsider]) expect((await person.db.rpc('shop_sales_for_gm', { campaign: campaignId })).data).toBeNull();
  });

  it('nobody calls the inner functions or reads the table, and the public ones are for the signed in', () => {
    const may = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
         where p.proname in ('request_rules_shop_sell', 'sale_shop', 'sale_prices', 'sale_sum', 'sale_look', 'sale_shop_here', 'sale_thing', 'do_sale', 'shop_sale_for', 'shop_sales_read', 'town_part_orders', 'shop_ask_said', 'is_town_request',
           'sell_in_town_shop', 'ask_town_shop_to_buy', 'answer_shop_sale', 'sell_shop_offer', 'drop_shop_sale', 'shop_sale_for_players', 'shop_sales_for_gm') and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
      ),
    ) as Row[];
    // The kinds of a town, and the shop of an ask, are asked for as the one who reads; the second answers the GM alone.
    expect(may.map((f) => `${String(f.name)}, ${String(f.role)}`)).toEqual(
      ['answer_shop_sale', 'ask_town_shop_to_buy', 'drop_shop_sale', 'is_town_request', 'sell_in_town_shop', 'sell_shop_offer', 'shop_ask_said', 'shop_sale_for_players', 'shop_sales_for_gm'].map((name) => `${name}, authenticated`),
    );
    const table = JSON.parse(runSql(sqlTarget(), `select r.role from (values ('anon'), ('authenticated')) r(role) where has_table_privilege(r.role, 'private.shop_sales', 'select, insert, update, delete')`)) as Row[];
    expect(table).toEqual([]);
  });
});
