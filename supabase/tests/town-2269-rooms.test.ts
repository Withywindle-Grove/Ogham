// #2269 (docs/specs/town.md, TWN11, L9; the migration …_town_2269_rooms.sql): what the shared scenarios (townInn,
// townInnHidden, townInnUndo) can't hold: two devices at the same moment, the campaign's signal, the readers of each line,
// and the rights on the table and the functions. A local database only; every name is invented.
//   Purpose:
//   1. Two devices that take a room for one character at the same moment leave one live room; two that pay in advance with
//      coins for one pay once. The same request twice takes, and pays, once. A room taken while another is undone leaves
//      one live room. Two characters take the same room at the same moment, and both have it.
//   2. A room, by the day or in advance, a meal, and the Undo of each tell the campaign that the clock moved and nothing
//      more; the character's own devices read again, and every line is the character's own.
//   3. No person writes the table, nor reads another's row; the inner functions are nobody's to call.
//   4. The pack's shapes of a price, a bed and a way to pay: what is written wrong is an Ask, no beds, or left out; and a
//      list that a choice of the campaign opens is read.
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
const actors = { wren: '', ash: '' };
const purses = { wren: '', ash: '' };
const INN = 'place:rest';

const room = (who: Who, ref: string, seen: Row, pay_way = 'byDay', nights = 0) => ({ campaign: campaignId, actor: actors[who], entry_key: INN, room: `service:host:${ref}`, pay_way, seen_price: seen, nights });
const meal = (who: Who, how_many = 1) => ({ campaign: campaignId, actor: actors[who], entry_key: INN, ref: 'service:host:stew', how_many, seen_price: { heron: 3 } });
const take = async (person: Person, asked: ReturnType<typeof room>, requestId = crypto.randomUUID() as string) => {
  const { data, error } = await tagged(person, 'lodging.takeRoom', requestId).rpc('take_town_room', asked);
  return { data: data as string | null, error };
};
const eat = async (person: Person, asked: ReturnType<typeof meal>, requestId = crypto.randomUUID() as string) => {
  const { data, error } = await tagged(person, 'lodging.buy', requestId).rpc('buy_at_town_inn', asked);
  return { data: data as string | null, error };
};
const coins = async (of: Who) => must(await world.admin.from('purses').select('coins').eq('id', purses[of]).single()).coins as Row;
const rooms = async (of: Who) => must(await world.admin.from('town_rooms').select('id, room, pay, ended_by, undone').eq('actor_id', actors[of]).order('created_at')) as Row[];
const live = async (of: Who) => (await rooms(of)).filter((r) => r.ended_by === null && !r.undone);
const lines = async () => must(await world.admin.from('events').select('id, type, target_table, target_id, before, audience, owner_user_id, request_id').eq('campaign_id', campaignId).order('seq')) as Row[];
const undo = (person: Person, eventId: unknown) => tagged(person, 'event.undo', crypto.randomUUID()).rpc('undo_request', { event_id: String(eventId) });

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
  const coinRoom = (id: string, more: object = {}) => ({ id, name: `The ${id}`, price: { heron: 3 }, innList: 'lodging', ...more });
  must(await world.admin.from('library_entries').insert([
    entry('rulesSet', 'rules', {
      currency: [{ key: 'heron', valueInBase: 10 }, { key: 'bit', valueInBase: 1 }],
      options: [{ id: 'damp', name: 'Damp beds', type: 'toggle' }],
      betweenAdventures: { lodging: { pay: ['afterwards', 'on credit', 7, 'inAdvance', 'byDay', 'byDay'] } },
    }),
    entry('location', 'market', {}),
    entry('location', 'rest', { parentId: 'market', offers: 'lodging', quality: 'common' }),
    entry('item', 'cot', { category: 'lodging', value: { heron: 1 }, establishment: 'common', innList: 'lodging', sleeps: 'many' }),
    entry('item', 'damp-cot', { category: 'lodging', value: { bit: 1 }, byOption: { 'damp=on': { establishment: 'common', innList: 'lodging' } } }),
    entry('shop', 'host', {
      locationId: 'rest',
      services: [
        coinRoom('attic', { sleeps: 2 }), coinRoom('loft', { price: { shell: 1 }, sleeps: 0 }), coinRoom('barn', { price: { heron: 1.5 } }), coinRoom('range', { price: { from: { heron: 1 }, to: { heron: 2 } } }),
        coinRoom('attic', { price: { bit: 1 } }), { innList: 'lodging', price: { heron: 1 } }, 'words', { id: 'stew', name: 'Eel stew', price: { heron: 3 } },
      ],
    }),
  ]).select('id'));
  townId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe', town: { [INN]: { name: 'rest', kind: 'other', shown: true, open: true } } }).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: townId }).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
  for (const [person, who] of [[world.playerA, 'wren'], [world.playerB, 'ash']] as const) {
    must(await tagged(person, 'town.moveTo', crypto.randomUUID()).rpc('move_in_town', { campaign: campaignId, who: [actors[who]], spot: INN }));
  }
}, 120_000);

beforeEach(async () => {
  await world.admin.from('town_rooms').delete().eq('campaign_id', campaignId);
  for (const who of ['wren', 'ash'] as const) must(await world.admin.from('purses').update({ coins: { heron: 4 } }).eq('id', purses[who]).select('id'));
});

afterAll(async () => {
  await world.admin.from('campaigns').delete().eq('id', campaignId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('4. the pack’s shapes', () => {
  it('a price or a bed written wrong is an Ask or none, and the ways to pay are the known ones, in one order', async () => {
    const inn = must(await world.playerA.db.rpc('town_inn_for_players', { campaign: campaignId, who: actors.wren, entry_key: INN })) as { rooms: Row[]; food: Row[]; pay: string[] };
    expect(inn.rooms.map((r) => [r.name, r.price, r.sleeps])).toEqual([['The attic', { heron: 3 }, 2], ['The loft', null, null], ['The barn', null, null], ['The range', null, null], ['cot', { heron: 1 }, null]]);
    expect(inn.food.map((r) => r.name)).toEqual(['Eel stew']);
    expect(inn.pay).toEqual(['byDay', 'inAdvance', 'afterwards']);
  });
  it('an item that a choice puts on the list is there once the choice is on', async () => {
    const names = async () => (must(await world.playerA.db.rpc('town_inn_for_players', { campaign: campaignId, who: actors.wren, entry_key: INN })) as { rooms: Row[] }).rooms.map((r) => r.name);
    const choose = async (option_choices: object) => must(await world.admin.from('campaign_packs').update({ option_choices }).eq('campaign_id', campaignId).select('id'));
    expect(await names()).not.toContain('damp-cot');
    await choose({ damp: 'on' });
    expect(await names()).toContain('damp-cot');
    await choose({});
  });
});

describe('1. at the same moment', () => {
  /** Runs both while another session holds this purse until both wait. */
  const together = async <T>(held: string, both: (() => Promise<T>)[]) => {
    const { ended } = await holdWhile(`perform 1 from public.purses where id in (${held}) for update;`, `count(*) filter (where s.wait_event_type = 'Lock' and (s.query ilike '%take_town_room%' or s.query ilike '%undo_request%' or s.query ilike '%buy_at_town_inn%')) >= 2`);
    const answers = await Promise.all(both.map((one) => one()));
    await ended;
    return answers;
  };
  const wrens = () => `'${purses.wren}'`;

  it('two rooms by the day for one character: one is live, the other ended by it', async () => {
    const answers = await together(wrens(), [() => take(world.playerA, room('wren', 'attic', { heron: 3 })), () => take(world.playerA, { ...room('wren', 'attic', { heron: 1 }), room: 'item:cot' })]);
    expect(answers.map((a) => a.error)).toEqual([null, null]);
    expect((await rooms('wren')).map((r) => r.ended_by).sort()).toEqual(['another', null]);
    expect(await coins('wren')).toEqual({ heron: 4 });
  }, 60_000);

  it('two that pay in advance with coins for one: one has the room, the other is told what is missing', async () => {
    const answers = await together(wrens(), [0, 1].map(() => () => take(world.playerA, room('wren', 'attic', { heron: 3 }, 'inAdvance', 1))));
    expect(answers.filter((a) => a.data !== null)).toHaveLength(1);
    expect(answers.find((a) => a.data === null)!.error?.code).toBe('GR425');
    expect([await coins('wren'), (await live('wren')).length]).toEqual([{ heron: 1 }, 1]);
  }, 60_000);

  it('the same request twice takes the room, and pays for the meal, once', async () => {
    const [r, m] = [crypto.randomUUID(), crypto.randomUUID()];
    const both = await together(wrens(), [0, 1].map(() => () => take(world.playerA, room('wren', 'attic', { heron: 3 }, 'inAdvance', 1), r)));
    expect(both.map((a) => a.error)).toEqual([null, null]);
    expect(both[0]!.data).toBe(both[1]!.data);
    expect((await take(world.playerA, room('wren', 'attic', { heron: 3 }, 'inAdvance', 1), r)).data, 'and again later').toBe(both[0]!.data);
    expect([await coins('wren'), (await rooms('wren')).length]).toEqual([{ heron: 1 }, 1]);
    must(await world.admin.from('purses').update({ coins: { heron: 7 } }).eq('id', purses.wren).select('id'));
    const meals = await together(wrens(), [0, 1].map(() => () => eat(world.playerA, meal('wren'), m)));
    expect(meals.map((a) => [a.data, a.error])).toEqual([[purses.wren, null], [purses.wren, null]]);
    expect(await coins('wren')).toEqual({ heron: 4 });
  }, 60_000);

  it('a room taken while the one before is undone: one is live, or none, never two', async () => {
    const first = await take(world.playerA, room('wren', 'attic', { heron: 3 }, 'inAdvance', 1));
    must(await world.admin.from('purses').select('id').eq('id', purses.wren));
    const made = (await lines()).find((l) => l.target_id === first.data && l.before === null)!;
    const [undone, second] = await together<{ error: { message: string } | null }>(wrens(), [async () => await undo(world.playerA, made.id), () => take(world.playerA, { ...room('wren', 'attic', { heron: 1 }), room: 'item:cot' })]);
    expect(second!.error).toBeNull();
    expect((await live('wren')).map((r) => r.room)).toEqual(['item:cot']);
    // Whichever went first: the coins are back, or the Undo was refused whole.
    expect(await coins('wren')).toEqual(undone!.error ? { heron: 1 } : { heron: 4 });
  }, 60_000);

  it('two characters take the same room, and both have it', async () => {
    const answers = await together(`'${purses.wren}', '${purses.ash}'`, [() => take(world.playerA, room('wren', 'attic', { heron: 3 })), () => take(world.playerB, room('ash', 'attic', { heron: 3 }))]);
    expect(answers.map((a) => a.error)).toEqual([null, null]);
    expect([(await live('wren')).length, (await live('ash')).length]).toEqual([1, 1]);
  }, 60_000);
});

describe('2. what others learn', () => {
  const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId)) as { user_id: string | null; tick: number; place_at: number; rest_at: number }[];
  const whole = (rows: Awaited<ReturnType<typeof ticks>>) => rows.filter((r) => r.user_id === null).map((r) => [r.place_at, r.rest_at]);
  const own = (rows: Awaited<ReturnType<typeof ticks>>, person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;

  it.each([
    ['a room by the day', () => take(world.playerA, room('wren', 'attic', { heron: 3 }))],
    ['a room in advance', () => take(world.playerA, room('wren', 'attic', { heron: 3 }, 'inAdvance', 1))],
    ['a meal', () => eat(world.playerA, meal('wren'))],
  ] as const)('%s and its Undo: the campaign hears of the clock alone, and every line is the character’s own', async (_what, act) => {
    // A room that the new one ends, so its line is among those read here.
    expect((await take(world.playerA, { ...room('wren', 'attic', { heron: 1 }), room: 'item:cot' })).error).toBeNull();
    const known = (await lines()).length;
    const before = await ticks();
    expect((await act()).error).toBeNull();
    const done = await ticks();
    const made = (await lines()).slice(known);
    expect((await undo(world.playerA, (made.find((l) => l.before === null) ?? made[0])!.id)).error).toBeNull();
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
    const read = async (person: Person) => (must(await person.db.from('events').select('id').in('id', wrote.map((l) => String(l.id)))) as Row[]).length;
    expect([await read(world.playerA), await read(world.gm), await read(world.playerB)]).toEqual([wrote.length, wrote.length, 0]);
  });
});

describe('3. rights', () => {
  it('a player reads their own characters’ rooms, the GM all, and nobody writes one', async () => {
    const { data: mine } = await take(world.playerA, room('wren', 'attic', { heron: 3 }));
    await take(world.playerB, room('ash', 'attic', { heron: 3 }));
    const read = async (person: Person) => (must(await person.db.from('town_rooms').select('actor_id').eq('campaign_id', campaignId)) as Row[]).map((r) => r.actor_id);
    expect(await read(world.playerA)).toEqual([actors.wren]);
    expect(await read(world.playerB)).toEqual([actors.ash]);
    expect((await read(world.gm)).sort()).toEqual([actors.wren, actors.ash].sort());
    for (const outside of [world.outsider, world.newcomer]) expect(await read(outside)).toEqual([]);
    for (const person of [world.playerA, world.gm]) {
      for (const change of [{ ended_by: 'left', ended_seconds: 0 }, { undone: true }, { nights_slept: 3 }]) expect((await person.db.from('town_rooms').update(change).eq('id', mine!)).error, JSON.stringify(change)).not.toBeNull();
      expect((await person.db.from('town_rooms').delete().eq('id', mine!)).error).not.toBeNull();
    }
    expect((await world.playerB.db.from('town_rooms').update({ undone: true }).eq('id', mine!).select('id')).data ?? []).toEqual([]);
    expect(await live('wren')).toHaveLength(1);
  });

  it('only the signed in ask for an inn, take a room or pay there, and a request without its own mark does nothing', async () => {
    const may = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
         where p.proname in ('lodging_pay', 'town_inn', 'inn_row_open', 'town_inn_for_players', 'town_inn_for_gm', 'pay_service', 'inn_guest', 'inn_row_for', 'take_town_room', 'buy_at_town_inn',
           'town_room_rules', 'own_room_undone', 'own_room_told', 'log_audience_town_rooms') and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
      ),
    ) as Row[];
    expect(may).toEqual(['buy_at_town_inn', 'take_town_room', 'town_inn_for_gm', 'town_inn_for_players'].map((name) => ({ name, role: 'authenticated' })));
    expect((await world.playerA.db.rpc('take_town_room', room('wren', 'attic', { heron: 3 }))).error).not.toBeNull();
    expect((await world.playerA.db.rpc('buy_at_town_inn', meal('wren'))).error).not.toBeNull();
    expect([await coins('wren'), await rooms('wren')]).toEqual([{ heron: 4 }, []]);
    expect((await world.gm.db.rpc('town_inn_for_gm', { campaign: campaignId, town: townId, entry_key: INN })).data).not.toBeNull();
    for (const person of [world.playerA, world.outsider]) expect((await person.db.rpc('town_inn_for_gm', { campaign: campaignId, town: townId, entry_key: INN })).data).toBeNull();
  });
});
