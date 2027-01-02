// #2264 (docs/specs/town.md, TWN9, L8; the migration …_town_2264_services.sql): what the shared scenarios (townServices,
// townServicesHidden, townServicesUndo) can't hold: two devices at the same moment, the campaign's signal, the readers of
// each line, a stored eye that is wrong, and the rights on the functions. A local database only; every name is invented.
//   Purpose:
//   1. Two devices that pay for one character at the same moment with coins for one pay once, for a service and for a thing.
//      Two characters at one line at the same moment both have it. The same request twice pays, and lands, once.
//   2. A service, a thing and the Undo of each tell the campaign that the clock moved and nothing more; the character's own
//      devices read again, and every line is the character's own.
//   3. A hidden line that names no item stays shut and unpaid with a stored eye that says "open", for the GM too.
//   4. The inner functions are nobody's to call, and a request without its own mark does nothing.
//   5. The pack's shapes of a line: what is written wrong is an Ask or left out, never an error; a merchant's two lines of
//      one id are the first; and an item's unit is not told where its name is not.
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
let townId: string;
let hallId: string;
const actors = { wren: '', ash: '' };
const purses = { wren: '', ash: '' };
const HALL = 'place:hall';

const ask = (who: Who, ref: string, seen: Row = { heron: 3 }, how_many = 1) => ({ campaign: campaignId, actor: actors[who], entry_key: HALL, ref: `service:clerk:${ref}`, how_many, seen_price: seen });
const send = (command: string, name: 'pay_town_service' | 'buy_service_thing') => async (person: Person, asked: ReturnType<typeof ask>, requestId = crypto.randomUUID() as string) => {
  const { data, error } = await tagged(person, command, requestId).rpc(name, asked);
  return { data: data as string | null, error };
};
const pay = send('service.pay', 'pay_town_service');
const buy = send('shop.buy', 'buy_service_thing');
const coins = async (of: Who) => must(await world.admin.from('purses').select('coins').eq('id', purses[of]).single()).coins as Row;
const pack = async (of: Who) => (must(await world.admin.from('inventory_lines').select('name, qty').eq('actor_id', actors[of])) as { name: string; qty: number }[]).map((l) => `${l.name} ×${l.qty}`);
const lines = async () => must(await world.admin.from('events').select('id, type, target_table, audience, owner_user_id, request_id').eq('campaign_id', campaignId).order('seq')) as Row[];
const read = async (person: Person, who: Who) => must(await person.db.rpc('town_services_for_players', { campaign: campaignId, who: actors[who], entry_key: HALL })) as { rows: Row[] };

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
  const price = { heron: 3 };
  must(await world.admin.from('library_entries').insert([
    entry('rulesSet', 'rules', { currency: [{ key: 'heron', valueInBase: 10 }, { key: 'bit', valueInBase: 1 }] }),
    entry('location', 'market', {}),
    entry('location', 'hall', { parentId: 'market', offers: 'service' }),
    entry('item', 'seal', { category: 'gear', value: { heron: 3 }, per: 'seal' }),
    entry('item', 'odd-seal', { category: 'gear', value: { heron: 3 }, per: 'true seal', startsUnidentified: true, appearsAs: 'Dull disc' }),
    entry('shop', 'clerk', {
      locationId: 'hall',
      services: [
        { id: 'letter', name: 'A letter', price }, { id: 'letter', name: 'Another letter', price: { heron: 9 } }, { id: 'seal', name: 'A seal', itemRef: 'item:seal', price }, { id: 'odd', name: 'A disc', itemId: 'odd-seal', price },
        { id: 'fraction', name: 'A fraction', price: { heron: 1.5 } }, { id: 'coin', name: 'A strange coin', price: { shell: 2 } }, { id: 'list', name: 'A list', price: ['3 heron'] }, { id: 'ends', name: 'Two ends', price: { from: { heron: 1 } } },
        { id: 'gone', name: 'A lost thing', itemId: 'no-such', price }, { price }, 'words', 7,
        { id: 'oath', name: 'A secret oath', price, special: true }, { id: 'stamp', name: 'A secret stamp', itemId: 'no-such', price, special: true },
      ],
    }),
  ]).select('id'));
  const place = async (values: object) => must(await world.admin.from('places').insert({ campaign_id: campaignId, pack_id: packId, ...values }).select('id').single()).id as string;
  townId = await place({ name: 'Moth Market', pack_entry_id: 'market', safety: 'safe', town: { [HALL]: { name: 'hall', kind: 'other', shown: true, open: true } } });
  hallId = await place({ name: 'hall', pack_entry_id: 'hall', pack_parent_id: 'market' });
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: townId }).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
  for (const [person, who] of [[world.playerA, 'wren'], [world.playerB, 'ash']] as const) {
    must(await tagged(person, 'town.moveTo', crypto.randomUUID()).rpc('move_in_town', { campaign: campaignId, who: [actors[who]], spot: HALL }));
  }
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

describe('5. the pack’s shapes', () => {
  it('a price written wrong is an Ask, the first of two lines with one id is read, a line with no name is left out, and an item’s unit is not told where its name is not', async () => {
    const { rows } = await read(world.playerA, 'wren');
    expect(rows.map((r) => [r.name, r.price, r.item, r.per, r.thing])).toEqual([
      ['A letter', { heron: 3 }, null, '', false], ['A seal', { heron: 3 }, 'seal', 'seal', true], ['A disc', { heron: 3 }, null, '', true], ['A fraction', null, null, '', false],
      ['A strange coin', null, null, '', false], ['A list', null, null, '', false], ['Two ends', null, null, '', false], ['A lost thing', { heron: 3 }, null, '', false],
    ]);
    expect(rows.map((r) => r.ask).slice(3, 7)).toEqual([{ heron: 1.5 }, { shell: 2 }, null, { from: { heron: 1 } }]);
    expect(JSON.stringify(rows)).not.toMatch(/true seal|odd-seal|Dull disc|secret/);
  });
});

describe('1. at the same moment', () => {
  /** Runs both while another session holds these purses until both wait. */
  const together = async <T>(held: string, both: (() => Promise<T>)[]) => {
    const { ended } = await holdWhile(`perform 1 from public.purses where id in (${held}) for update;`, `count(*) filter (where s.wait_event_type = 'Lock' and (s.query ilike '%pay_town_service%' or s.query ilike '%buy_service_thing%')) >= 2`);
    const answers = await Promise.all(both.map((one) => one()));
    await ended;
    return answers;
  };
  const wrens = () => `'${purses.wren}'`;

  it('a service and a thing for one character, coins for one: one is paid, the other is told what is missing', async () => {
    const answers = await together(wrens(), [() => pay(world.playerA, ask('wren', 'letter')), () => buy(world.playerA, ask('wren', 'seal'))]);
    expect(answers.filter((a) => a.data !== null)).toHaveLength(1);
    expect(answers.find((a) => a.data === null)!.error?.code).toBe('GR425');
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 1 }, answers[1]!.data ? ['seal ×1'] : []]);
  }, 60_000);

  it('two characters at one line: each has the thing, each paid once', async () => {
    const answers = await together(`'${purses.wren}', '${purses.ash}'`, [() => buy(world.playerA, ask('wren', 'seal')), () => buy(world.playerB, ask('ash', 'seal'))]);
    expect(answers.map((a) => a.error)).toEqual([null, null]);
    for (const who of ['wren', 'ash'] as const) expect([await coins(who), await pack(who)], who).toEqual([{ heron: 1 }, ['seal ×1']]);
  }, 60_000);

  it.each([['a service', pay, 'letter', []], ['a thing', buy, 'seal', ['seal ×1']]] as const)('%s: the same request twice pays once, and once more later', async (_what, run, ref, carried) => {
    const requestId = crypto.randomUUID();
    const both = await together(wrens(), [0, 1].map(() => () => run(world.playerA, ask('wren', ref), requestId)));
    expect(both.map((a) => a.error)).toEqual([null, null]);
    expect(both[0]!.data).toBe(both[1]!.data);
    expect((await run(world.playerA, ask('wren', ref), requestId)).data, 'and again later').toBe(both[0]!.data);
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 1 }, carried]);
  }, 60_000);
});

describe('2. what others learn', () => {
  const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId)) as { user_id: string | null; tick: number; place_at: number; rest_at: number }[];
  const whole = (rows: Awaited<ReturnType<typeof ticks>>) => rows.filter((r) => r.user_id === null).map((r) => [r.place_at, r.rest_at]);
  const own = (rows: Awaited<ReturnType<typeof ticks>>, person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;

  it.each([
    ['a service', 'the player', () => pay(world.playerA, ask('wren', 'letter')), () => world.playerA],
    ['a thing', 'the player', () => buy(world.playerA, ask('wren', 'seal')), () => world.playerA],
    ['a service', 'the GM', () => pay(world.gm, ask('wren', 'letter')), () => world.gm],
    ['a thing', 'the GM', () => buy(world.gm, ask('wren', 'seal')), () => world.gm],
  ] as const)('%s by %s, and its Undo: the campaign hears of the clock alone, and every line is the character’s own', async (_what, _by, act, person) => {
    const known = (await lines()).length;
    const before = await ticks();
    expect((await act()).error).toBeNull();
    const done = await ticks();
    const made = (await lines()).slice(known);
    expect((await tagged(person(), 'event.undo', crypto.randomUUID()).rpc('undo_request', { event_id: String(made.find((l) => l.target_table === 'purses')!.id) })).error).toBeNull();
    const undone = await ticks();
    for (const after of [done, undone]) {
      expect(whole(after)).toEqual(whole(before));
      expect(own(after, world.playerB)).toBe(own(before, world.playerB));
    }
    expect(own(done, world.playerA)).toBeGreaterThan(own(before, world.playerA));
    expect(own(undone, world.playerA)).toBeGreaterThan(own(done, world.playerA));
    const wrote = (await lines()).slice(known);
    expect(wrote.length).toBeGreaterThanOrEqual(2);
    expect(wrote.filter((l) => l.audience !== 'owner' || l.owner_user_id !== world.playerA.id)).toEqual([]);
    const reads = async (reader: Person) => (must(await reader.db.from('events').select('id').in('id', wrote.map((l) => String(l.id)))) as Row[]).length;
    expect([await reads(world.playerA), await reads(world.gm), await reads(world.playerB)]).toEqual([wrote.length, wrote.length, 0]);
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 4 }, []]);
  });
});

describe('3. a stored eye that is wrong', () => {
  it('a hidden line with no item, or with one that the campaign has not, is read by no player and sold by nobody', async () => {
    const before = await read(world.playerA, 'wren');
    const mark = (ref: string) => ({ campaign_id: campaignId, place_id: hallId, group_number: 0, row_id: `service:clerk:${ref}`, shown: true, words: { blocks: [] }, book_order: 0 });
    must(await world.admin.from('place_row_shows').insert([mark('oath'), mark('stamp')]).select('id'));
    expect(await read(world.playerA, 'wren')).toEqual(before);
    const whole = must(await world.gm.db.rpc('town_services_for_gm', { campaign: campaignId, town: townId, entry_key: HALL })) as { rows: Row[] };
    expect(whole.rows.filter((r) => r.special).map((r) => [r.name, r.shown, r.item])).toEqual([['A secret oath', true, null], ['A secret stamp', true, null]]);
    for (const person of [world.playerA, world.gm]) for (const ref of ['oath', 'stamp']) for (const run of [pay, buy]) expect((await run(person, ask('wren', ref))).error?.code, ref).toBe('GR427');
    expect(await coins('wren')).toEqual({ heron: 4 });
  });
});

describe('4. rights', () => {
  it('only the signed in ask for services, pay or buy, and a request without its own mark does nothing', async () => {
    const may = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
         where p.proname in ('line_item', 'special_line', 'line_may_open', 'inn_row_open', 'inn_row_for', 'land_bought', 'buy_in_town_shop', 'price_as_written', 'town_service_rows', 'town_services_for_players',
           'town_services_for_gm', 'service_row_for', 'pay_town_service', 'buy_service_thing') and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
      ),
    ) as Row[];
    expect(may).toEqual(['buy_in_town_shop', 'buy_service_thing', 'pay_town_service', 'town_services_for_gm', 'town_services_for_players'].map((name) => ({ name, role: 'authenticated' })));
    expect((await world.playerA.db.rpc('pay_town_service', ask('wren', 'letter'))).error).not.toBeNull();
    expect((await world.playerA.db.rpc('buy_service_thing', ask('wren', 'seal'))).error).not.toBeNull();
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 4 }, []]);
    for (const person of [world.playerA, world.outsider]) expect((await person.db.rpc('town_services_for_gm', { campaign: campaignId, town: townId, entry_key: HALL })).data).toBeNull();
    expect((await world.outsider.db.rpc('town_services_for_players', { campaign: campaignId, who: actors.wren, entry_key: HALL })).data).toBeNull();
  });
});
