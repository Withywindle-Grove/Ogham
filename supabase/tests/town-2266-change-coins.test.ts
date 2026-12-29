// #2266 (docs/specs/town.md, TWN10, L8, L9; the migration …_town_2266_money_changer.sql): what the shared scenarios
// (townChange, townChangeHidden) can't hold: the database's sum, two devices at the same moment, the campaign's signal, the
// readers of each line, and the rights on the functions. A local database only; every name is invented.
//   Purpose:
//   1. The database's sum gives the answers of the one table of cases, which the app's sum gives too.
//   2. Two devices of one player that change at the same moment with coins for one: one changes, the other is told what the
//      purse holds. The same request twice at the same moment changes once. A change that waits while the GM sets another
//      fee is not made at the old one.
//   3. A change and its Undo tell the campaign that the clock moved and nothing more; the player's own devices read again.
//      Every line they write is the player's own. The GM's fee tells the GM alone in the log.
//   4. The inner functions are nobody's to call, the reads and the change are for the signed in, and a change without a
//      request's own mark is refused.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CHANGE_COINS_CASES } from '../../src/testing/changeCoinsCases.ts';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
const KEY = 'service:scales';
let world: World;
let campaignId: string;
let packId: string;
let townId: string;
let wren: string;
let purse: string;

const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Row[];
const quoted = (value: string) => `'${value.replaceAll("'", "''")}'`;
const asked = (count = 60, get: Row = { heron: 6 }, fee: Row = {}) => ({ campaign: campaignId, actor: wren, entry_key: KEY, coin: 'bit', how_many: count, into_coin: 'heron', seen: { fee, get } as never });
const change = async (person: Person, input = asked(), requestId = crypto.randomUUID() as string) => {
  const { data, error } = await tagged(person, 'shop.changeCoins', requestId).rpc('change_coins_in_town', input);
  return { data: data as string | null, error };
};
const setFee = (value: number | null) => tagged(world.gm, 'shop.setChangeFee', crypto.randomUUID()).rpc('set_in_town_shop', { campaign: campaignId, town: townId, shop: KEY, what: 'fee', value });
const coins = async () => must(await world.admin.from('purses').select('coins').eq('id', purse).single()).coins as Row;
const lines = async () => must(await world.admin.from('events').select('id, type, target_table, audience, owner_user_id, request_id').eq('campaign_id', campaignId).order('seq')) as Row[];

beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Moth Road', created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player')]).select('user_id'));
  const pc = (name: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active' });
  wren = (must(await world.admin.from('actors').insert([pc('Wren', world.playerA), pc('Ash', world.playerB)]).select('id, name')) as { id: string; name: string }[]).find((a) => a.name === 'Wren')!.id;
  purse = must(await world.admin.from('purses').select('id').eq('actor_id', wren).single()).id as string;
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Moth market', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, created_by: world.gm.id, option_choices: {}, priority: 1 }).select('id'));
  const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  const rules = { currency: [{ key: 'heron', valueInBase: 10 }, { key: 'bit', valueInBase: 1 }], betweenAdventures: { coinChanging: true }, settlement: { services: [{ id: 'scales', name: 'The scales', kind: 'change' }] } };
  must(await world.admin.from('library_entries').insert([entry('rulesSet', 'rules', rules), entry('location', 'market', {})]).select('id'));
  townId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe' }).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: townId }).select('id'));
}, 120_000);

beforeEach(async () => {
  await world.admin.from('town_shop_marks').delete().eq('campaign_id', campaignId);
  must(await world.admin.from('purses').update({ coins: { bit: 100 } }).eq('id', purse).select('id'));
});

afterAll(async () => {
  await world.admin.from('campaigns').delete().eq('id', campaignId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('1. the sum', () => {
  it('is the one of the table of cases', () => {
    const rows = CHANGE_COINS_CASES.map((c, at) => `(${at}, private.change_sum(${quoted(JSON.stringify(c.worths))}::jsonb, ${quoted(c.from)}, ${c.count}, ${quoted(c.into)}, ${c.share}))`);
    const said = sql(`select v.at, v.said from (values ${rows.join(', ')}) v(at, said) order by v.at`);
    expect(said.map((row, at) => [CHANGE_COINS_CASES[at]!.says, row.said])).toEqual(CHANGE_COINS_CASES.map((c) => [c.says, c.sum]));
  });
});

describe('2. at the same moment', () => {
  /** Runs these while another session holds Wren's purse until all of them wait, and what `during` does is `saved` (SQL). */
  const together = async <T>(all: (() => Promise<T>)[], during = async () => {}, saved = 'true'): Promise<T[]> => {
    const { ended } = await holdWhile(`perform 1 from public.purses where id = '${purse}' for update;`, `count(*) filter (where s.wait_event_type = 'Lock' and s.query ilike '%change_coins_in_town%') >= ${all.length} and ${saved}`);
    const answers = Promise.all(all.map((one) => one()));
    await during();
    const said = await answers;
    await ended;
    return said;
  };

  it('two devices of one player, coins for one: one changes and the other is told what the purse holds', async () => {
    const answers = await together([0, 1].map(() => () => change(world.playerA)));
    expect(answers.filter((a) => a.data !== null)).toHaveLength(1);
    const { error } = answers.find((a) => a.data === null)!;
    expect([error?.code, JSON.parse(error?.details ?? '{}')]).toEqual(['GR422', { name: 'Wren', coin: 'bit', has: 40 }]);
    expect(await coins()).toEqual({ bit: 40, heron: 6 });
  }, 60_000);

  it('the same request twice changes once', async () => {
    const requestId = crypto.randomUUID();
    const answers = await together([0, 1].map(() => () => change(world.playerA, asked(), requestId)));
    expect(answers).toEqual([0, 1].map(() => ({ data: purse, error: null })));
    expect((await change(world.playerA, asked(), requestId)).data, 'and again later').toBe(purse);
    expect(await coins()).toEqual({ bit: 40, heron: 6 });
  }, 60_000);

  it('a change that waits while the GM sets a fee is not made without it', async () => {
    const [answer] = await together([() => change(world.playerA)], async () => {
      expect((await setFee(10)).error).toBeNull();
    }, `exists (select 1 from public.town_shop_marks m where m.campaign_id = '${campaignId}' and m.what = 'fee' and m.value = '10'::jsonb)`);
    expect([answer!.error?.code, JSON.parse(answer!.error?.details ?? '{}')]).toEqual(['GR426', { share: 10, fee: { bit: 6 }, get: { heron: 5, bit: 4 } }]);
    expect(await coins()).toEqual({ bit: 100 });
    expect((await change(world.playerA, asked(60, { heron: 5, bit: 4 }, { bit: 6 }))).error).toBeNull();
    expect(await coins()).toEqual({ bit: 44, heron: 5 });
  }, 60_000);
});

describe('3. what others learn', () => {
  it('the campaign hears of the clock alone, the player of themselves, and every line is the player’s own', async () => {
    const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId)) as { user_id: string | null; tick: number; place_at: number; rest_at: number }[];
    const whole = (rows: Awaited<ReturnType<typeof ticks>>) => rows.filter((r) => r.user_id === null).map((r) => [r.place_at, r.rest_at]);
    const own = (rows: Awaited<ReturnType<typeof ticks>>, person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;
    const known = (await lines()).length;
    const before = await ticks();
    const requestId = crypto.randomUUID();
    expect((await change(world.playerA, asked(), requestId)).error).toBeNull();
    const changed = await ticks();
    const event = (await lines()).find((l) => l.request_id === requestId)!;
    expect((await tagged(world.playerA, 'event.undo', crypto.randomUUID()).rpc('undo_request', { event_id: event.id as string })).error).toBeNull();
    const undone = await ticks();
    for (const after of [changed, undone]) {
      expect(whole(after)).toEqual(whole(before));
      expect(own(after, world.playerB)).toBe(own(before, world.playerB));
    }
    expect(own(changed, world.playerA)).toBeGreaterThan(own(before, world.playerA));
    expect(own(undone, world.playerA)).toBeGreaterThan(own(changed, world.playerA));

    const wrote = (await lines()).slice(known);
    expect(wrote.filter((l) => l.target_table === 'purses')).toHaveLength(2);
    expect(wrote.filter((l) => l.audience !== 'owner' || l.owner_user_id !== world.playerA.id)).toEqual([]);
    const read = async (person: Person) => (must(await person.db.from('events').select('id').in('id', wrote.map((l) => String(l.id)))) as Row[]).length;
    expect([await read(world.playerA), await read(world.gm), await read(world.playerB)]).toEqual([wrote.length, wrote.length, 0]);
  });

  it('the line and the row of the GM’s fee are the GM’s alone', async () => {
    const known = (await lines()).length;
    expect((await setFee(5)).error).toBeNull();
    const wrote = (await lines()).slice(known);
    expect(wrote.map((l) => [l.type, l.audience])).toEqual([['shop.setChangeFee', 'gm']]);
    for (const [person, count] of [[world.gm, 1], [world.playerA, 0], [world.playerB, 0]] as const) {
      expect(must(await person.db.from('events').select('id').eq('id', String(wrote[0]!.id)))).toHaveLength(count);
      expect(must(await person.db.from('town_shop_marks').select('id').eq('campaign_id', campaignId))).toHaveLength(count);
    }
  });
});

describe('4. rights', () => {
  it('no inner function is a person’s to call, and only the signed in ask or change', () => {
    const names = ['setting_entry_now', 'setting_list', 'coin_changing', 'has_stored_place', 'town_services', 'coins_worth', 'change_sum', 'money_changer', 'money_changer_for_players', 'money_changer_for_gm', 'change_coins_in_town'];
    const list = names.map(quoted).join(', ');
    expect(sql(`select count(distinct p.proname)::int as found from pg_proc p where p.proname in (${list})`)).toEqual([{ found: names.length }]);
    const may = sql(
      `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
       where p.proname in (${list}) and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
    );
    expect(may).toEqual(['change_coins_in_town', 'money_changer_for_gm', 'money_changer_for_players'].map((name) => ({ name, role: 'authenticated' })));
  });
  it('another player and an outsider change nothing of Wren’s, and a change needs its request’s mark', async () => {
    for (const person of [world.playerB, world.outsider]) expect((await change(person)).error?.code).toBe('42501');
    expect((await world.playerA.db.rpc('change_coins_in_town', asked())).error).not.toBeNull();
    expect(await coins()).toEqual({ bit: 100 });
  });
});
