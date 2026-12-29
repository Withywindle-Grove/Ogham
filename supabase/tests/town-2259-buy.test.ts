// #2259 (docs/specs/town.md, TWN7, TWN8, L8; supabase/migrations/20270102000480_town_2259_buy.sql): what the shared scenarios
// (townBuy, townBuyHidden, townBuyUndo) can't hold: two devices at the same moment, the campaign's signal, the readers of
// each line, and the rights on the functions. A local database only; every name is invented.
//   Purpose:
//   1. Two devices of one player that buy at the same moment with coins for one: one buys, the other is told what is
//      missing, and there is one thing and one payment. Two players who buy the last one at the same moment both have it:
//      stock is in or out, never a count. The same request twice at the same moment buys once.
//   2. A purchase and its Undo tell the campaign that the clock moved and nothing more, so no other player's device reads
//      its whole page again; the buyer's own devices do. Every line they write is the buyer's own.
//   3. The inner functions are nobody's to call, no name in the payment list is a player's to read or add, and the shop's
//      new read is for the signed in alone.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let campaignId: string;
let packId: string;
const actors = { wren: '', ash: '' };
const purses = { wren: '', ash: '' };

const purchase = (actor: 'wren' | 'ash', ref = 'rope', seen: Row = { heron: 3 }) => ({ campaign: campaignId, actor: actors[actor], entry_key: 'service:general', trade: 'goods', make: '', ref, how_many: 1, seen_price: seen });
const buy = async (person: Person, asked: ReturnType<typeof purchase>, requestId = crypto.randomUUID() as string) => {
  const { data, error } = await tagged(person, 'shop.buy', requestId).rpc('buy_in_town_shop', asked);
  return { data: data as string | null, error };
};
const coins = async (of: 'wren' | 'ash') => must(await world.admin.from('purses').select('coins').eq('id', purses[of]).single()).coins as Row;
const pack = async (of: 'wren' | 'ash') => (must(await world.admin.from('inventory_lines').select('name, qty').eq('actor_id', actors[of])) as { name: string; qty: number }[]).map((l) => `${l.name} ×${l.qty}`);
const lines = async () => must(await world.admin.from('events').select('id, type, target_table, audience, owner_user_id, request_id, reverts_event_id').eq('campaign_id', campaignId).order('seq')) as Row[];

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
  must(await world.admin.from('campaigns').update({ settings: { encumbrance: { mode: 'coin' } } }).eq('id', campaignId).select('id'));
  // One rope is a heavier load, so a purchase writes a load's line too.
  const encumbrance = { coin: { tiers: [{ label: 'Nimble', max: 40 }, { label: 'Laden', max: 500 }] } };
  const rules = { encumbrance, currency: [{ key: 'heron', valueInBase: 10 }, { key: 'bit', valueInBase: 1 }], settlement: { services: [{ id: 'general', name: 'General goods', kind: 'buy' }] } };
  must(await world.admin.from('library_entries').insert([
    entry('rulesSet', 'rules', rules),
    entry('item', 'rope', { category: 'gear', weightCoin: 50, value: { heron: 3 }, availability: { chance: 'always' } }),
    entry('location', 'market', {}),
  ]).select('id'));
  const town = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe' }).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: town }).select('id'));
}, 120_000);

beforeEach(async () => {
  await world.admin.from('inventory_lines').delete().in('actor_id', [actors.wren, actors.ash]);
  for (const who of ['wren', 'ash'] as const) must(await world.admin.from('purses').update({ coins: { heron: 4 } }).eq('id', purses[who]).select('id'));
});

afterAll(async () => {
  await world.admin.from('campaigns').delete().eq('id', campaignId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('1. at the same moment', () => {
  /** Runs both while another session holds this purse until both wait. */
  const together = async (held: string, both: (() => ReturnType<typeof buy>)[]) => {
    const { ended } = await holdWhile(`perform 1 from public.purses where id in (${held}) for update;`, `count(*) filter (where s.wait_event_type = 'Lock' and s.query ilike '%buy_in_town_shop%') >= 2`);
    const answers = await Promise.all(both.map((one) => one()));
    await ended;
    return answers;
  };

  it('two devices of one player, coins for one: one buys and the other is told what is missing', async () => {
    const answers = await together(`'${purses.wren}'`, [0, 1].map(() => () => buy(world.playerA, purchase('wren'))));
    expect(answers.filter((a) => a.data !== null)).toHaveLength(1);
    const { error } = answers.find((a) => a.data === null)!;
    expect([error?.code, JSON.parse(error?.details ?? '{}')]).toEqual(['GR425', { name: 'Wren', missing: { heron: 2 } }]);
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 1 }, ['rope ×1']]);
  }, 60_000);

  it('two players on the last one: both have it, each paid once, and it is still in stock', async () => {
    const answers = await together(`'${purses.wren}', '${purses.ash}'`, [() => buy(world.playerA, purchase('wren')), () => buy(world.playerB, purchase('ash'))]);
    expect(answers.map((a) => a.error)).toEqual([null, null]);
    for (const who of ['wren', 'ash'] as const) expect([await coins(who), await pack(who)], who).toEqual([{ heron: 1 }, ['rope ×1']]);
    const shop = must(await world.playerB.db.rpc('town_shop_for_players', { campaign: campaignId, who: actors.ash, entry_key: 'service:general' })) as { trades: { rows: Row[] }[] };
    expect(shop.trades[0]!.rows.map((r) => [r.ref, r.in_stock])).toEqual([['rope', true]]);
  }, 60_000);

  it('the same request twice buys once', async () => {
    const requestId = crypto.randomUUID();
    const answers = await together(`'${purses.wren}'`, [0, 1].map(() => () => buy(world.playerA, purchase('wren'), requestId)));
    expect(answers.map((a) => a.error)).toEqual([null, null]);
    expect(answers[0]!.data).toBe(answers[1]!.data);
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 1 }, ['rope ×1']]);
    expect((await buy(world.playerA, purchase('wren'), requestId)).data, 'and again later').toBe(answers[0]!.data);
    expect(await coins('wren')).toEqual({ heron: 1 });
  }, 60_000);
});

describe('2. what others learn', () => {
  it('the campaign hears of the clock alone, the buyer of themselves, and every line is the buyer’s own', async () => {
    const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId)) as { user_id: string | null; tick: number; place_at: number; rest_at: number }[];
    const whole = (rows: Awaited<ReturnType<typeof ticks>>) => rows.filter((r) => r.user_id === null).map((r) => [r.place_at, r.rest_at]);
    const own = (rows: Awaited<ReturnType<typeof ticks>>, person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;
    const known = (await lines()).length;
    const before = await ticks();
    const requestId = crypto.randomUUID();
    expect((await buy(world.playerA, purchase('wren'), requestId)).error).toBeNull();
    const bought = await ticks();
    const event = (await lines()).find((l) => l.request_id === requestId && l.target_table === 'inventory_lines')!;
    expect((await tagged(world.playerA, 'event.undo', crypto.randomUUID()).rpc('undo_request', { event_id: event.id })).error).toBeNull();
    const undone = await ticks();

    for (const after of [bought, undone]) {
      expect(whole(after)).toEqual(whole(before));
      expect(own(after, world.playerB)).toBe(own(before, world.playerB));
    }
    expect(own(bought, world.playerA)).toBeGreaterThan(own(before, world.playerA));
    expect(own(undone, world.playerA)).toBeGreaterThan(own(bought, world.playerA));

    const wrote = (await lines()).slice(known);
    // The payment, the thing and Wren's load, then the same three back.
    expect(new Set(wrote.map((l) => l.target_table))).toEqual(new Set(['purses', 'inventory_lines', 'carrier_loads']));
    expect(wrote.filter((l) => l.audience !== 'owner' || l.owner_user_id !== world.playerA.id)).toEqual([]);
    const read = async (person: Person) => (must(await person.db.from('events').select('id').in('id', wrote.map((l) => String(l.id)))) as Row[]).length;
    expect([await read(world.playerA), await read(world.gm), await read(world.playerB)]).toEqual([wrote.length, wrote.length, 0]);
  });
});

describe('3. rights', () => {
  it('no inner function is a person’s to call, and only the signed in ask for a shop or buy', () => {
    const may = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
         where p.proname in ('town_where', 'town_seller', 'town_shop_for_players', 'buy_in_town_shop') and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
      ),
    ) as Row[];
    expect(may).toEqual([{ name: 'buy_in_town_shop', role: 'authenticated' }, { name: 'town_shop_for_players', role: 'authenticated' }]);
  });
  it('a person can’t reach the two that an Undo runs, nor buy without a request’s own mark', async () => {
    for (const [name, args] of [['end_own_trade', { campaign: campaignId, owner: world.playerB.id }], ['undo_check_bought', { change: null }]] as const) {
      expect((await world.playerA.db.rpc(name, args)).error, name).not.toBeNull();
    }
    const plain = await world.playerA.db.rpc('buy_in_town_shop', purchase('wren'));
    expect(plain.error).not.toBeNull();
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 4 }, []]);
  });
});
