// #2257 (docs/specs/town.md, TWN7; migration 20270102001720_town_2257_prices_and_stock.sql): a town's shop, its prices and
// its stock. What a GM and a player meet through the app is the shared scenarios' (src/testing/scenarios/
// townShops.scenario.ts, run on this database by scenarios.test.ts). Here: what only the real database can answer. A
// local database only; invented names.
//   Purpose:
//   1. Nobody writes what the GM set but through the functions, the GM neither; a player reads no row of it, and nobody
//      signed in calls the inner functions, where a hidden make or the share could be read whole.
//   2. What the GM sets moves the campaign's tick, as every table does, and that bare number is all a player gets: no live
//      message holds the row, their own tick stands still, and the log's lines are the GM's.
//   3. The same request twice is one change, for a first setting, a change and an added item.
//   4. Two first settings at once make one row.
//   5. The table takes no value that its kind does not have, and a row's shop or item never changes.
//   6. An item that the campaign's choices switch off is not in the shop, and cannot be added.
//   7. In a retired campaign nothing changes, and the shop is still read.
//   8. Each of the five commands, undone from the log, leaves the shop as it was before it: a first setting, a second one.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { addShopItem, loadTownShop, merchantShop, setShopBuying, setShopPrice, setShopStock, showShopMake, type TownShop, type TownShopRef } from '../../src/modules/requests/townShops.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let campaignId = '';
let packId = '';
let marl: TownShopRef;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const run = async <I, T, O>(command: Command<I, T, O>, input: I, requestId?: string) => runCommand(registry, asDb(world.gm), (await loadCurrentUser(asDb(world.gm))) as CurrentUser, command, input, requestId ? { requestId } : undefined);
const marks = async () => must(await world.admin.from('town_shop_marks').select('*').eq('campaign_id', campaignId)) as Row[];
const linesOf = async (requestId: string) => must(await world.admin.from('events').select('id').eq('request_id', requestId)) as Row[];
const shop = async (): Promise<TownShop> => (await loadTownShop(asDb(world.gm), marl))!.shop!;
const knife = () => ({ ...marl, trade: 'blades', make: 'plain', itemId: 'knife' });

beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Moth Road', created_by: world.gm.id }).select('id').single()).id as string;
  must(await world.admin.from('members').insert([{ campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' }, { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' }]).select('user_id'));
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Moth market', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, created_by: world.gm.id, option_choices: {}, priority: 1 }).select('id'));
  const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  const goods = ['knife', 'night-lamp'].map((itemId) => ({ itemId }));
  must(
    await world.admin.from('library_entries').insert([
      entry('rulesSet', 'rules', { currency: [{ key: 'heron', valueInBase: 10 }, { key: 'bit', valueInBase: 1 }] }),
      entry('option', 'night-market', { default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }),
      entry('item', 'knife', { category: 'gear', value: { heron: 5 } }),
      entry('item', 'rope', { category: 'gear', value: { heron: 1 } }),
      entry('item', 'night-lamp', { category: 'gear', value: { heron: 2 }, option: 'night-market' }),
      entry('location', 'market', {}),
      entry('shop', 'marl', { locationId: 'market', trades: [{ id: 'blades', name: 'Blades', goods, makes: [{ id: 'plain', name: 'Plain' }, { id: 'silvered', name: 'Silvered', factor: 300 }] }] }),
    ]).select('id'),
  );
  const townId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe' }).select('id').single()).id as string;
  marl = { campaignId, townId, shop: merchantShop('marl') };
}, 120_000);

beforeEach(async () => {
  must(await world.admin.from('town_shop_marks').delete().eq('campaign_id', campaignId).select('id'));
});

afterAll(async () => {
  await world.admin.from('campaigns').delete().eq('id', campaignId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe("what the GM set in a town's shop, in the database", () => {
  // Purpose: 1.
  it('is written by its functions alone, read by the GM alone, and its inner functions are nobody’s to call', async () => {
    expect((await run(showShopMake, { ...marl, trade: 'blades', make: 'silvered', shown: true })).ok).toBe(true);
    const [mark] = await marks();
    const row = { campaign_id: campaignId, town_id: marl.townId, shop: marl.shop, what: 'buys', value: false };
    for (const person of [world.gm, world.playerA, world.outsider]) {
      expect((await person.db.from('town_shop_marks').insert(row).select('id')).error?.code).toBe('42501');
      const changed = await person.db.from('town_shop_marks').update({ value: false }).eq('id', mark!.id as string).select('id');
      expect(changed.error?.code ?? changed.data).toEqual(person === world.gm ? '42501' : []);
      expect((await person.db.from('town_shop_marks').delete().eq('id', mark!.id as string).select('id')).error?.code).toBe('42501');
      for (const inner of ['town_shop', 'town_items', 'town_price', 'common_shop', 'setting_sale_share']) expect((await person.db.rpc(inner, {})).error, inner).not.toBeNull();
    }
    expect(await marks()).toEqual([mark]);
    for (const person of [world.playerA, world.outsider]) {
      expect(must(await person.db.from('town_shop_marks').select('id'))).toEqual([]);
      expect((await person.db.rpc('town_shop_for_gm', { campaign: campaignId, town: marl.townId, shop: marl.shop })).data).toBeNull();
      const set = { campaign: campaignId, town: marl.townId, shop: marl.shop };
      expect((await person.db.rpc('set_in_town_shop', { ...set, what: 'buys', value: false })).error?.code).toBe('42501');
      expect((await person.db.rpc('add_to_town_shop', { ...set, trade: 'blades', make: 'plain', item: 'rope' })).error?.code).toBe('42501');
    }
    expect(must(await world.gm.db.from('town_shop_marks').select('id'))).toHaveLength(1);
  });

  // Purpose: 2.
  it('tells a player no more than that something changed, and its log lines are the GM’s', async () => {
    const ticks = async () => {
      const rows = must(await world.admin.from('campaign_ticks').select('user_id, tick').eq('campaign_id', campaignId)) as Row[];
      return { campaign: rows.find((r) => r.user_id === null)!.tick as number, playerA: rows.find((r) => r.user_id === world.playerA.id)?.tick };
    };
    const before = await ticks();
    expect((await run(setShopPrice, { ...knife(), price: { heron: 2 } })).ok).toBe(true);
    expect((await run(addShopItem, { ...marl, trade: 'blades', make: 'plain', add: { itemId: 'rope' } })).ok).toBe(true);
    // One tick for each command, its log line with it.
    expect(await ticks()).toEqual({ campaign: before.campaign + 2, playerA: before.playerA });
    expect(runSql(sqlTarget(), "select count(*)::int as n from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'town_shop_marks'")).toMatch(/"n":\s*0/);
    expect(must(await world.playerA.db.from('events').select('id').eq('campaign_id', campaignId).eq('target_table', 'town_shop_marks'))).toEqual([]);
    const lines = must(await world.admin.from('events').select('audience').eq('campaign_id', campaignId).eq('target_table', 'town_shop_marks')) as Row[];
    expect(new Set(lines.map((line) => line.audience))).toEqual(new Set(['gm']));
  });

  // Purpose: 3.
  it('makes one change of a request sent twice', async () => {
    const twice = async <I, T, O>(command: Command<I, T, O>, input: I) => {
      const requestId = crypto.randomUUID();
      const answers = [await run(command, input, requestId), await run(command, input, requestId)];
      expect(answers.map((a) => a.ok)).toEqual([true, true]);
      expect(await linesOf(requestId)).toHaveLength(1);
      return requestId;
    };
    await twice(setShopStock, { ...knife(), inStock: false });
    await twice(addShopItem, { ...marl, trade: 'blades', make: 'plain', add: { made: { name: 'Bent hook' } } });
    expect(await marks()).toHaveLength(2);
    // A change sent again after another change does not undo that one.
    const late = await twice(setShopStock, { ...knife(), inStock: true });
    expect((await run(setShopStock, { ...knife(), inStock: false })).ok).toBe(true);
    expect((await run(setShopStock, { ...knife(), inStock: true }, late)).ok).toBe(true);
    expect((await shop()).trades[0]!.rows.find((r) => r.itemId === 'knife' && r.make === 'plain')!.inStock).toBe(false);
  });

  // Purpose: 3, asked of another campaign: a request sent again there gives back no row of this one (#2487).
  it('gives no row of this campaign to a request sent again for another one', async () => {
    const other = must(await world.admin.from('campaigns').insert({ name: 'The Fen Road', created_by: world.gm.id }).select('id').single()).id as string;
    try {
      must(await world.admin.from('members').insert({ campaign_id: other, user_id: world.gm.id, base_role: 'gm' }).select('user_id'));
      const where = { town: marl.townId, shop: marl.shop, trade: 'blades', make: 'plain' };
      const calls: ['set_in_town_shop' | 'add_to_town_shop', object][] = [['set_in_town_shop', { ...where, what: 'stock', value: false, item: 'knife' }], ['add_to_town_shop', { ...where, made: { name: 'Bent hook' } }]];
      for (const [fn, args] of calls) {
        const requestId = crypto.randomUUID();
        const send = (campaign: string) => taggedDb(asDb(world.gm), { type: 'test.repeat', level: 'simple', requestId }).rpc(fn, { ...args, campaign } as never);
        expect((must(await send(campaignId)) as Row).id).toBeTruthy();
        const again = await send(other);
        expect(again.error).toBeNull();
        expect((again.data as Row | null)?.id ?? null).toBeNull();
      }
      expect(await marks()).toHaveLength(2);
    } finally {
      must(await world.admin.from('campaigns').delete().eq('id', other).select('id'));
    }
  });

  // Purpose: 4.
  it('makes one row of two first settings at once', async () => {
    const both = await Promise.all([{ heron: 1 }, { heron: 2 }].map((price) => run(setShopPrice, { ...knife(), price })));
    expect(both.map((r) => r.ok)).toEqual([true, true]);
    expect(await marks()).toHaveLength(1);
  });

  // Purpose: 5.
  it('takes no wrong value, and keeps a row on its shop and item', async () => {
    const put = async (row: Row) => (await world.admin.from('town_shop_marks').insert({ campaign_id: campaignId, town_id: marl.townId, shop: marl.shop, ...row }).select('id')).error?.code;
    const at = { trade: 'blades', make: 'plain', item: 'knife' };
    for (const row of [{ ...at, what: 'stock', value: 'in' }, { ...at, what: 'price', value: { heron: 1.5 } }, { ...at, what: 'price', value: {} }, { what: 'share', value: 101 }, { what: 'share', value: 5.5 }, { ...at, what: 'added', value: false }, { ...at, what: 'added', value: { name: ' ' } }, { ...at, what: 'buys', value: true }, { trade: 'blades', what: 'shown', value: true }, { what: 'price', value: { heron: 1 } }]) {
      expect(await put(row), JSON.stringify(row)).toBe('23514');
    }
    expect(await put({ what: 'share', value: 0 })).toBeUndefined();
    const [mark] = await marks();
    expect((await world.admin.from('town_shop_marks').update({ shop: 'shop:other' }).eq('id', mark!.id as string).select('id')).error?.message).toBe("That can't be changed.");
  });

  // Purpose: 6.
  it('leaves out an item that the campaign’s choices switch off, and has it once they are on', async () => {
    const lamp = async () => (await shop()).trades[0]!.rows.filter((r) => r.itemId === 'night-lamp').length;
    expect(await lamp()).toBe(0);
    expect(await run(setShopStock, { ...knife(), itemId: 'night-lamp', inStock: true })).toMatchObject({ ok: false, message: "That item isn't in this shop." });
    expect(await run(addShopItem, { ...marl, trade: 'blades', make: 'plain', add: { itemId: 'night-lamp' } })).toMatchObject({ ok: false, message: "That item isn't in this campaign." });
    must(await world.admin.from('campaign_packs').update({ option_choices: { 'night-market': 'on' } }).eq('campaign_id', campaignId).select('id'));
    expect(await lamp()).toBe(2);
    must(await world.admin.from('campaign_packs').update({ option_choices: {} }).eq('campaign_id', campaignId).select('id'));
  });

  // Purpose: 8.
  it('goes back to what it was when each command is undone from the log', async () => {
    const make = { ...marl, trade: 'blades', make: 'plain' };
    const moves: [string, () => Promise<{ ok: boolean }>][] = [
      ['out of stock', () => run(setShopStock, { ...knife(), inStock: false })],
      ['a price', () => run(setShopPrice, { ...knife(), price: { heron: 2 } })],
      ['another price', () => run(setShopPrice, { ...knife(), price: { bit: 4 } })],
      ['a make open', () => run(showShopMake, { ...make, shown: true })],
      ['no buying', () => run(setShopBuying, { ...marl, set: { buys: false } })],
      ['a share', () => run(setShopBuying, { ...marl, set: { share: 30 } })],
      ['an item more', () => run(addShopItem, { ...make, add: { itemId: 'rope' } })],
    ];
    const states = [await shop()];
    const lines: string[] = [];
    for (const [says, move] of moves) {
      expect((await move()).ok, says).toBe(true);
      const [line] = must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('target_table', 'town_shop_marks').is('reverts_event_id', null).order('seq', { ascending: false }).limit(1)) as Row[];
      lines.push(String(line!.id));
      states.push(await shop());
      expect(states.at(-1), says).not.toEqual(states.at(-2));
    }
    // The newest first, so each Undo has one move to take back.
    for (const [i, [says]] of [...moves.entries()].reverse()) {
      expect((await run(undoChange, { campaignId, eventId: lines[i]!, authorUserId: world.gm.id })).ok, says).toBe(true);
      expect(await shop(), says).toEqual(states[i]);
    }
  });

  // Purpose: 7.
  it('stands still in a retired campaign, and is still read', async () => {
    expect((await run(setShopPrice, { ...knife(), price: { heron: 2 } })).ok).toBe(true);
    must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', campaignId).select('id'));
    try {
      expect((await run(setShopPrice, { ...knife(), price: { heron: 3 } })).ok).toBe(false);
      expect((await run(addShopItem, { ...marl, trade: 'blades', make: 'plain', add: { itemId: 'rope' } })).ok).toBe(false);
      expect((await shop()).trades[0]!.rows[0]).toMatchObject({ price: { heron: 2 } });
      expect(await marks()).toHaveLength(1);
    } finally {
      must(await world.admin.from('campaigns').update({ retired_at: null }).eq('id', campaignId).select('id'));
    }
  });
});
