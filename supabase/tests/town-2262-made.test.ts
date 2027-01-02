// #2262 (docs/specs/town.md, TWN8; L7, L8; the migration …_town_2262_made.sql): what the shared scenario (townMade) can't
// hold: two devices at the same moment, a request sent again, the campaign's signal, a write past the commands, and the
// rights. A local database only; every name is invented.
//   Purpose:
//   1. The same ask in words twice is one ask, the same answer twice makes one thing, and the same purchase twice pays once.
//      Two answers at the same moment: the one that comes second is told that the ask changed, and its thing is not kept. A
//      request sent again for another character gives nothing of the first.
//   2. Each step tells the campaign that the clock moved and nothing more, and every line is the owner's own. No line, for
//      anyone who reads the log, holds what the thing is.
//   3. Nobody reads the table of what the GM made, no write past the commands reaches an ask in words, a player puts no thing
//      in a pack as unidentified by a write of their own, and the inner functions are nobody's to call.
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
const WORDS = 'A key for an old lock';
const KEY = { name: 'Key of the drowned vault', category: 'gear', weightCoin: 5, slots: null, stack: 1, details: { startsUnidentified: true, appearsAs: 'Green key', description: 'It opens the drowned vault.' } };

const rpc = async (person: Person, command: string, name: string, args: Row, requestId: string = crypto.randomUUID()) => {
  const { data, error } = await tagged(person, command, requestId).rpc(name as 'drop_shop_ask', args as { ask: string; seen_version: number });
  return { data: data as string | null, error };
};
const ask = (person: Person, requestId?: string, who: Who = 'wren', words = WORDS) => rpc(person, 'shop.ask', 'ask_town_shop_in_words', { campaign: campaignId, actor: actors[who], entry_key: 'service:general', words }, requestId);
const answer = (id: string, made: Row | null, requestId?: string, seen?: number) =>
  rpc(world.gm, 'shop.answer', 'answer_shop_ask', { ask: id, price: { heron: 3 }, days: 0, made, ...(seen ? { seen_version: seen } : {}) }, requestId);
const buy = (person: Person, id: string, requestId?: string) => rpc(person, 'shop.buy', 'buy_shop_ask', { ask: id, seen_price: { heron: 3 } }, requestId);
const row = async (id: string) => must(await world.admin.from('requests').select('status, answer, reply, closed, version, text').eq('id', id).single()) as Row & { version: number };
const coins = async (of: Who) => must(await world.admin.from('purses').select('coins').eq('id', purses[of]).single()).coins as Row;
const pack = async (of: Who) => must(await world.admin.from('inventory_lines').select('name, qty, identified').eq('actor_id', actors[of])) as Row[];
const lines = async () => must(await world.admin.from('events').select('id, type, target_id, audience, owner_user_id, before, after, reason').eq('campaign_id', campaignId).order('seq')) as Row[];
/** How many things are kept for an ask. */
const makings = (id: string) => Number((JSON.parse(runSql(sqlTarget(), `select count(*) as n from private.shop_made where ask = '${id}'`)) as Row[])[0]!.n);
const offered = async (who: Who = 'wren'): Promise<string> => {
  const asked = await ask(who === 'wren' ? world.playerA : world.playerB, undefined, who);
  expect(asked.error).toBeNull();
  expect((await answer(asked.data!, KEY)).error).toBeNull();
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
}, 120_000);

beforeEach(async () => {
  await world.admin.from('requests').delete().eq('campaign_id', campaignId);
  await world.admin.from('inventory_lines').delete().in('actor_id', [actors.wren, actors.ash]);
  for (const who of ['wren', 'ash'] as const) must(await world.admin.from('purses').update({ coins: { heron: 7 } }).eq('id', purses[who]).select('id'));
});

afterAll(async () => {
  // The last test left an ask there, with what was made for it: both go with their campaign.
  expect((await world.admin.from('campaigns').delete().eq('id', campaignId)).error).toBeNull();
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('1. at the same moment, and sent again', () => {
  /** Runs all while another session holds that ask, until each waits. */
  const together = async <T>(id: string, all: (() => Promise<T>)[]) => {
    const { ended } = await holdWhile(`perform 1 from public.requests where id = '${id}' for update;`, `count(*) filter (where s.wait_event_type = 'Lock' and (s.query ilike '%answer_shop_ask%' or s.query ilike '%buy_shop_ask%')) >= ${all.length}`);
    const answers = await Promise.all(all.map((one) => one()));
    await ended;
    return answers;
  };

  it('the same ask in words twice at the same moment, and once more later, is one ask; two devices that ask are two', async () => {
    const requestId = crypto.randomUUID();
    const both = await Promise.all([0, 1].map(() => ask(world.playerA, requestId)));
    const again = await ask(world.playerA, requestId, 'wren', 'Other words');
    expect([...both, again].map((a) => [a.error, a.data])).toEqual([0, 1, 2].map(() => [null, both[0]!.data]));
    expect(must(await world.admin.from('requests').select('kind, text').eq('campaign_id', campaignId))).toEqual([{ kind: 'shopAskWords', text: WORDS }]);
    const two = await Promise.all([0, 1].map(() => ask(world.playerA)));
    expect(two.map((a) => a.error)).toEqual([null, null]);
    expect(two[0]!.data).not.toBe(two[1]!.data);
  }, 60_000);

  it('the same answer twice at the same moment, and once more later, makes one thing', async () => {
    const id = (await ask(world.playerA)).data!;
    const requestId = crypto.randomUUID();
    const step = () => answer(id, KEY, requestId, 1);
    const all = [...(await together(id, [step, step])), await step()];
    expect(all.map((a) => [a.error, a.data])).toEqual(all.map(() => [null, id]));
    expect([makings(id), (await row(id)).version]).toEqual([1, 2]);
  }, 60_000);

  it('two answers with two things at the same moment: one stands, and the other is told that it changed and keeps nothing', async () => {
    const id = (await ask(world.playerA)).data!;
    const both = await together(id, [() => answer(id, KEY, undefined, 1), () => answer(id, { name: 'Tin key' }, undefined, 1)]);
    expect(both.map((a) => a.error?.code ?? 'answered').sort()).toEqual(['GR409', 'answered']);
    expect(makings(id)).toBe(1);
    expect(((await row(id)).answer as Row).name).toBe(both[0]!.error ? 'Tin key' : 'Green key');
  }, 60_000);

  it('the same purchase twice pays once, and one thing lands by its look; two purchases of one offer: one of the two', async () => {
    const id = await offered();
    const requestId = crypto.randomUUID();
    const both = await together(id, [0, 1].map(() => () => buy(world.playerA, id, requestId)));
    const again = await buy(world.playerA, id, requestId);
    expect([...both, again].map((a) => [a.error, a.data])).toEqual([0, 1, 2].map(() => [null, both[0]!.data]));
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 4 }, [{ name: 'Green key', qty: 1, identified: false }]]);
    const next = await offered();
    const two = await together(next, [() => buy(world.playerA, next), () => buy(world.gm, next)]);
    expect(two.map((a) => a.error?.message ?? 'bought').sort()).toEqual(['That was closed already. You paid nothing.', 'bought']);
    expect(await coins('wren')).toEqual({ heron: 1 });
  }, 60_000);

  it('a request sent again for another character, or by another person, gives nothing of the first', async () => {
    const requestId = crypto.randomUUID();
    const mine = await ask(world.playerA, requestId);
    for (const [person, who] of [[world.playerA, 'ash'], [world.playerB, 'wren'], [world.outsider, 'wren'], [world.gm, 'wren']] as const) {
      expect(await ask(person, requestId, who).then((a) => [a.data, a.error?.code]), who).toEqual([null, '42501']);
    }
    const theirs = await ask(world.playerB, requestId, 'ash');
    expect([theirs.error, theirs.data === mine.data]).toEqual([null, false]);
    // The kind of ask is looked at too: the same request as an ask for a row is not the one in words.
    const listed = await rpc(world.playerA, 'shop.ask', 'ask_in_town_shop', { campaign: campaignId, actor: actors.wren, entry_key: 'service:general', trade: 'goods', make: '', ref: 'none', how_many: 1 }, requestId);
    expect(listed.data).toBeNull();
  }, 60_000);
});

describe('2. what others learn', () => {
  const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId)) as { user_id: string | null; tick: number; place_at: number; rest_at: number }[];
  const own = (rows: Awaited<ReturnType<typeof ticks>>, person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;

  it('each step tells the campaign of the clock alone, every line is the owner’s, and none holds what the thing is', async () => {
    const known = (await lines()).length;
    let id = '';
    const steps: (() => Promise<{ error: unknown }>)[] = [
      async () => {
        const done = await ask(world.playerA);
        id = done.data ?? '';
        return done;
      },
      () => answer(id, KEY),
      async () => rpc(world.playerA, 'shop.order', 'order_shop_ask', { ask: id, seen_version: (await row(id)).version }),
      () => buy(world.playerA, id),
      async () => rpc(world.playerA, 'event.undo', 'undo_request', { event_id: String((await lines()).filter((l) => l.type === 'shop.buy').at(-1)!.id) }),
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
    expect(JSON.stringify(wrote)).not.toContain('drowned');
    const read = await Promise.all([world.playerA, world.gm, world.playerB].map(async (person) => (must(await person.db.from('events').select('id').in('id', wrote.map((l) => String(l.id)))) as Row[]).length));
    expect(read).toEqual([wrote.length, wrote.length, 0]);
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 7 }, []]);
  }, 60_000);

  it('another player reads no row of it; its player reads no truth in it, and the GM’s read alone has it', async () => {
    const id = await offered();
    for (const [person, rows] of [[world.playerA, 1], [world.gm, 1], [world.playerB, 0], [world.outsider, 0]] as const) {
      const { data } = await person.db.from('requests').select('*').eq('id', id);
      expect(data).toHaveLength(rows);
      expect(JSON.stringify(data)).not.toContain('drowned');
    }
    for (const person of [world.playerA, world.playerB, world.outsider]) expect((await person.db.rpc('shop_asks_for_gm', { campaign: campaignId })).data).toBeNull();
    expect((await world.gm.db.rpc('shop_asks_for_gm', { campaign: campaignId })).data).toMatchObject([{ id, words: WORDS, name: 'Green key', true_name: KEY.name, made: KEY }]);
  });
});

describe('3. rights', () => {
  it('no write past the commands reaches an ask in words, by its player or by the GM', async () => {
    const id = await offered();
    const before = JSON.stringify(await row(id));
    for (const person of [world.playerA, world.gm]) {
      const db = tagged(person, 'request.answer', crypto.randomUUID());
      for (const change of [{ text: 'Other words' }, { reply: 'accept' }, { answer: { kind: 'shopAskWords', price: { heron: 0 }, days: 0 } }, { closed: 'bought' }, { status: 'withdrawn' }]) await db.from('requests').update(change).eq('id', id).select('id');
      await db.from('requests').delete().eq('id', id);
      const made = await db.from('requests').insert({ campaign_id: campaignId, group_number: 1, requester_id: person.id, actor_id: actors.wren, kind: 'shopAskWords', direction: 'playerAsks', text: WORDS, prompt: { count: 1 } }).select('id');
      expect(made.error).not.toBeNull();
    }
    expect(JSON.stringify(await row(id))).toBe(before);
  });

  it('a player still puts nothing in a pack as unidentified by a write of their own, after a purchase of such a thing too', async () => {
    expect((await buy(world.playerA, await offered())).error).toBeNull();
    const line = { campaign_id: campaignId, actor_id: actors.wren, name: 'Odd key', category: 'gear', qty: 1, how_got: 'found', identified: false, appears_as: 'Odd key' };
    const made = await tagged(world.playerA, 'inventory.add', crypto.randomUUID()).from('inventory_lines').insert(line).select('id');
    expect(made.error?.message).toBe('Only the GM changes what players see of an item.');
    expect(await pack('wren')).toHaveLength(1);
  });

  it('nobody calls the inner functions or reads what was made, and the public ones are for the signed in', () => {
    const may = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
         where p.proname in ('request_rules_shop_ask_words', 'made_line', 'made_line_shown', 'land_bought', 'check_face', 'shop_ask_for', 'begin_shop_step', 'shop_asks_read', 'is_town_request',
           'ask_town_shop_in_words', 'answer_shop_ask', 'buy_shop_ask', 'shop_asks_for_gm') and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
      ),
    ) as Row[];
    // The kinds of a town are asked for by the access rule, as the one who reads.
    expect(may.map((f) => `${String(f.name)}, ${String(f.role)}`)).toEqual(['answer_shop_ask', 'ask_town_shop_in_words', 'buy_shop_ask', 'is_town_request', 'shop_asks_for_gm'].map((name) => `${name}, authenticated`));
    const table = JSON.parse(runSql(sqlTarget(), `select r.role from (values ('anon'), ('authenticated')) r(role) where has_table_privilege(r.role, 'private.shop_made', 'select, insert, update, delete')`)) as Row[];
    expect(table).toEqual([]);
  });
});
