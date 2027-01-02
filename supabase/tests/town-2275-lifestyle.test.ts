// #2275 (docs/specs/town.md, TWN12, L8, L9; the migration …_town_2275_lifestyle.sql): what the shared scenarios
// (townLifestyle, townLifestyleUndo, townLifestyleHidden) can't hold: the table of the ways, two devices at the same moment,
// the campaign's signal, and the rights. A local database only; every name is invented.
//   Purpose:
//   1. The database reads the ways of a setting, their prices and their qualities as the app does: one table of cases for both.
//   2. The clock passes a dawn or a dusk while the same character picks, takes a room or pays in another request: each goes
//      through or is refused in words, nothing waits for ever, a character has one pick, and each price leaves the purse once.
//   3. The campaign hears of the clock alone: a pick, a day paid, one that is due and a room lost tell one player and the GM.
//   4. No person writes a pick or a day, nor reads one that is not theirs; the inner functions are nobody's to call.
//   5. A payment covers one day of living, never two (unlike nights): set back in two steps, each day gives its own price.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { bare, LIFESTYLE_CASES, LIVING_OPTION } from '../../src/testing/lifestyleCases.ts';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
type Answer = { data: unknown; error: { message: string; code?: string } | null };
let world: World;
let campaignId: string;
const packs: string[] = [];
const actors = { wren: '', ash: '' };
const INN = 'place:rest';
const DAY = 24 * 3600;
/** Noon of the third day; the next dawn. */
const NOON = 2 * DAY + 12 * 3600;
const DAWN = 3 * DAY + 6 * 3600;
const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Row[];

const rpc = async (person: Person, type: string, name: string, args: Row, requestId = crypto.randomUUID() as string): Promise<Answer> => {
  const { data, error } = await tagged(person, type, requestId).rpc(name as 'take_town_room', args as never);
  return { data, error };
};
const pick = (way: string, person = world.playerA, requestId?: string) => rpc(person, 'lifestyle.pick', 'pick_lifestyle', { campaign: campaignId, actor: actors.wren, way }, requestId);
const pay = (person = world.playerA) => rpc(person, 'lifestyle.payDay', 'pay_lifestyle_day', { campaign: campaignId, actor: actors.wren, seen_price: { heron: 2 } });
const take = (payWay = 'byDay', nights = 0) =>
  rpc(world.playerA, 'lodging.takeRoom', 'take_town_room', { campaign: campaignId, actor: actors.wren, entry_key: INN, room: 'service:host:attic', pay_way: payWay, seen_price: { heron: 3 }, nights });
const advance = (by: number, requestId?: string) => rpc(world.gm, 'time.advanceBy', 'advance_clock', { campaign: campaignId, by_seconds: by }, requestId);
const herons = async () => ((must(await world.admin.from('purses').select('coins').eq('actor_id', actors.wren).single()).coins as Record<string, number>).heron ?? 0);
const days = async () => must(await world.admin.from('lifestyle_days').select('id, way, what, room_id, undone').eq('campaign_id', campaignId).order('at_seconds')) as Row[];
const picks = async () => (must(await world.admin.from('lifestyle_picks').select('id, way, ended_seconds, undone').eq('campaign_id', campaignId).order('created_at')) as Row[]).filter((p) => p.ended_seconds === null && !p.undone).map((p) => p.way);
const setCoins = (coins: number) => sql(`with p as (update public.purses set coins = jsonb_build_object('heron', ${coins}) where actor_id = '${actors.wren}' returning 1) select count(*) as n from p`);
/** Wren's coins and the clock, past the rules and the log; no room, no pick, no day. */
const start = async (coins: number) => {
  setCoins(coins);
  for (const table of ['town_rooms', 'lifestyle_picks'] as const) await world.admin.from(table).delete().eq('campaign_id', campaignId);
  must(await world.admin.from('campaign_clocks').update({ seconds: NOON }).eq('campaign_id', campaignId).select('id'));
  for (const table of ['town_nights', 'lifestyle_days'] as const) await world.admin.from(table).delete().eq('campaign_id', campaignId);
};
const setting = async (name: string, entries: (packId: string) => object[], choices: Record<string, string>, campaign = campaignId, priority = 1) => {
  const packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name, version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  packs.push(packId);
  must(await world.admin.from('library_entries').insert(entries(packId) as never).select('id'));
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaign, pack_id: packId, created_by: world.gm.id, option_choices: choices, priority }).select('id'));
  return packId;
};
const entry = (packId: string, kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });

beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Moth Road', created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player'), member(world.newcomer, 'player')]).select('user_id'));
  for (const [who, owner] of [['wren', world.playerA], ['ash', world.playerB]] as const) {
    actors[who] = must(await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name: who, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active' }).select('id').single()).id as string;
  }
  const packId = await setting('Moth market', (id) => [
    entry(id, 'rulesSet', 'rules', {
      currency: [{ key: 'heron', valueInBase: 10 }], betweenAdventures: { lodging: { pay: ['byDay', 'inAdvance', 'afterwards'] } },
      downtime: { lifestyles: [{ name: 'Common', rate: { heron: 2 }, option: 'fen-living=on' }, { name: 'Drifter', rate: { heron: 1 }, option: 'fen-living=on' }] },
    }),
    entry(id, 'option', 'fen-living', LIVING_OPTION),
    entry(id, 'location', 'market', {}),
    entry(id, 'location', 'rest', { parentId: 'market', offers: 'lodging', quality: 'common' }),
    entry(id, 'shop', 'host', { locationId: 'rest', services: [{ id: 'attic', name: 'The attic', price: { heron: 3 }, innList: 'lodging', sleeps: 2 }] }),
  ], { 'fen-living': 'on' });
  const town = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe', town: { [INN]: { name: 'rest', kind: 'other', shown: true, open: true } } }).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: town }).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
  must(await tagged(world.playerA, 'town.moveTo', crypto.randomUUID()).rpc('move_in_town', { campaign: campaignId, who: [actors.wren], spot: INN }));
}, 120_000);

beforeEach(() => start(20));

afterAll(async () => {
  await world.admin.from('campaigns').delete().eq('id', campaignId);
  await world.admin.from('packs').delete().in('id', packs);
  await tearDownWorld(world);
}, 60_000);

describe('1. the ways of the setting', () => {
  it('are those of the table of cases', async () => {
    const gauges = await Promise.all(LIFESTYLE_CASES.map(async (c) => {
      const gauge = must(await world.admin.from('campaigns').insert({ name: 'The Moth Gauge', created_by: world.gm.id }).select('id').single()).id as string;
      for (const [at, set] of c.sets.entries()) {
        await setting(`Gauge ${at}`, (id) => [entry(id, 'rulesSet', String(set.id), set), ...(at === 0 ? [entry(id, 'option', 'fen-living', LIVING_OPTION)] : [])], at === 0 ? (c.choices ?? {}) : {}, gauge, at + 1);
      }
      return gauge;
    }));
    try {
      const read = sql(`select v.i, w.ref, w.name, w.note, w.price, w.printed, w.quality, w.on_good_rest as "onGoodRest"
        from (values ${gauges.map((id, i) => `(${i}, '${id}'::uuid)`).join(', ')}) v(i, campaign) cross join lateral private.ways_of_living(v.campaign) with ordinality w(ref, name, note, price, printed, quality, on_good_rest, at) order by v.i, w.at`);
      const of = (i: number) => read.flatMap(({ i: at, ...way }) => (at === i ? [way] : []));
      expect(LIFESTYLE_CASES.map((c, i) => [c.says, of(i)])).toEqual(LIFESTYLE_CASES.map((c) => [c.says, c.ways.map(bare)]));
    } finally {
      await world.admin.from('campaigns').delete().in('id', gauges);
    }
  }, 60_000);
});

describe('2. at the same moment', () => {
  /** Runs all while another session holds Wren's purse, until all of them wait. */
  const together = async (all: (() => Promise<Answer>)[]): Promise<Answer[]> => {
    const { ended } = await holdWhile(`perform 1 from public.purses where actor_id = '${actors.wren}' for update;`, `count(*) filter (where s.wait_event_type = 'Lock' and s.usename = 'authenticator') >= ${all.length}`);
    const answers = await Promise.all(all.map((one) => one()));
    await ended;
    return answers;
  };
  const errorsOf = (answers: Answer[]) => answers.map((a) => a.error);

  it('two picks from two devices: both go through, one after the other, and one is live', async () => {
    expect(errorsOf(await together([() => pick('common'), () => pick('drifter', world.gm)]))).toEqual([null, null]);
    expect((await picks()).length).toBe(1);
    expect(await herons()).toBe(20);
  }, 60_000);

  it('the same pick sent twice is one pick', async () => {
    const id = crypto.randomUUID();
    const [one, two] = await Promise.all([pick('common', undefined, id), pick('common', undefined, id)]);
    expect([one.error, two.error, one.data === two.data]).toEqual([null, null, true]);
    expect(await picks()).toEqual(['common']);
  }, 60_000);

  it('the dawn, and a first pick: the dawn takes that pick, or none', async () => {
    must(await take());
    const answers = await together([() => advance(DAWN - NOON), () => pick('common')]);
    expect(errorsOf(answers)).toEqual([null, null]);
    const asked = (await days()).length;
    // The way alone, as it makes the attic free; or the attic alone.
    expect(await herons()).toBe(20 - (asked === 1 ? 2 : 3));
  }, 60_000);

  it('the dawn, and a free room taken in advance: no coin goes for the room', async () => {
    must(await pick('common'));
    const answers = await together([() => advance(DAWN - NOON), () => take('inAdvance', 5)]);
    expect(errorsOf(answers)).toEqual([null, null]);
    expect([await herons(), (await days()).length]).toEqual([18, 1]);
  }, 60_000);

  it('the dusk, and the day due paid by two devices: paid once and the room stays, or lost and nothing taken', async () => {
    must(await pick('common'));
    const attic = must(await take()) as string;
    setCoins(0);
    must(await advance(DAWN - NOON));
    expect((await days()).map((d) => [d.what, d.room_id])).toEqual([['due', attic]]);
    setCoins(9);
    const [dusk, ...paid] = await together([() => advance(12 * 3600), () => pay(), () => pay(world.gm)]);
    expect(dusk!.error).toBeNull();
    const through = paid.filter((a) => a.error === null).length;
    for (const { error } of paid) if (error) expect(error).toMatchObject({ code: 'GR427', message: 'No day is due now. You paid nothing.' });
    expect(through).toBeLessThanOrEqual(1);
    const { ended_by } = must(await world.admin.from('town_rooms').select('ended_by').eq('id', attic).single());
    expect([await herons(), ended_by, (await days())[0]!.what]).toEqual(through === 1 ? [7, null, 'paidLate'] : [9, 'unpaid', 'due']);
  }, 60_000);

  it('the same step sent twice takes one day; so does its Undo sent twice', async () => {
    must(await pick('common'));
    const id = crypto.randomUUID();
    expect(errorsOf(await together([0, 1].map(() => () => advance(DAWN - NOON, id))))).toEqual([null, null]);
    expect([await herons(), (await days()).length]).toEqual([18, 1]);
    const line = must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('target_table', 'campaign_clocks').order('seq', { ascending: false }).limit(1).single()).id;
    const undo = () => rpc(world.gm, 'event.undo', 'undo_request', { event_id: line });
    expect((await together([undo, undo])).filter((a) => a.error === null).length).toBe(1);
    expect([await herons(), (await days()).map((d) => d.undone)]).toEqual([20, [true]]);
  }, 60_000);
});

describe('5. days paid late', () => {
  it('each day has a payment of its own, so the clock set back in two steps gives each its own price, with nights paid late in one payment beside them', async () => {
    // The purse between the two steps: as the nights' payment left it, and as the first day's payment left it once the night is back.
    for (const between of [12, 15]) {
      await start(0);
      expect((await pick('drifter')).error).toBeNull();
      const room = await take();
      expect(room.error).toBeNull();
      expect((await advance(DAWN - NOON)).error).toBeNull();
      // A second day and night that are due, as after a move of the dusk, written as the clock writes them.
      runSql(sqlTarget(), `do $body$ begin
        perform private.write_lifestyle_day(d.campaign_id, d.actor_id, d.town_id, to_jsonb(w), null, ${DAWN + 2 * 3600})
        from public.lifestyle_days d, private.ways_of_living(d.campaign_id) w where d.campaign_id = '${campaignId}' and w.ref = d.way;
        perform private.write_town_night(r, ${DAWN + 2 * 3600}, 'paid') from public.town_rooms r where r.id = '${String(room.data)}';
      end $body$`);
      must(await world.admin.from('campaign_clocks').update({ seconds: DAWN + 3 * 3600 }).eq('campaign_id', campaignId).select('id'));
      setCoins(20);
      const payDay = () => rpc(world.playerA, 'lifestyle.payDay', 'pay_lifestyle_day', { campaign: campaignId, actor: actors.wren, seen_price: { heron: 1 } });
      expect([(await payDay()).error, await herons(), (await payDay()).error, await herons()]).toEqual([null, 19, null, 18]);
      expect((await rpc(world.playerA, 'lodging.payNight', 'pay_town_night', { campaign: campaignId, actor: actors.wren, seen_price: { heron: 6 } })).error).toBeNull();
      expect([await herons(), (await days()).map((d) => d.what)]).toEqual([12, ['paidLate', 'paidLate']]);
      const back = (to: number) => rpc(world.gm, 'time.set', 'set_clock', { campaign: campaignId, to_seconds: to });
      expect((await back(DAWN + 3600)).error).toBeNull();
      expect([await herons(), (await days()).map((d) => d.undone)]).toEqual([16, [false, true]]);
      setCoins(between);
      expect((await back(NOON)).error).toBeNull();
      expect([await herons(), (await days()).map((d) => d.undone)], `${between}`).toEqual([between + 4, [true, true]]);
    }
  }, 60_000);
});

describe('3. what others learn', () => {
  type Tick = { user_id: string | null; tick: number; place_at: number; rest_at: number };
  const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId)) as Tick[];
  const lines = async () => (must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).order('seq')) as Row[]).map((e) => String(e.id));
  /** What the campaign hears, who reads again, and the kinds of the new lines that each player reads. */
  const told = async (act: () => Promise<Answer>) => {
    const [known, before] = [(await lines()).length, await ticks()];
    expect((await act()).error).toBeNull();
    const after = await ticks();
    const whole = (rows: Tick[]) => rows.filter((r) => r.user_id === null).map((r) => [r.tick, r.place_at, r.rest_at])[0]!;
    const own = (rows: Tick[], person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;
    const wrote = (await lines()).slice(known);
    const read = async (person: Person) => [...new Set((must(await person.db.from('events').select('type').in('id', wrote)) as Row[]).map((r) => r.type))].sort();
    return { campaign: whole(after).map((n, at) => n - whole(before)[at]!), heard: [world.playerA, world.playerB].map((p) => own(after, p) > own(before, p)), read: [await read(world.playerA), await read(world.playerB)] };
  };

  it('a pick tells no one else what happened, and writes no line of theirs; a day paid, a day due, the room lost and the way back are for others a move of the clock', async () => {
    const plain = await told(() => advance(DAWN - NOON));
    await start(3);
    const picked = await told(() => pick('common'));
    // As any private trade (#2266): the signal goes up by one, and names neither a place nor anything else to read again.
    expect(picked).toEqual({ campaign: [1, 0, 0], heard: [true, false], read: [['lifestyle.pick'], []] });
    must(await take());
    for (const [by, kinds] of [[DAWN - NOON, ['lifestyle.day', 'lodging.night']], [DAY, ['lifestyle.day', 'lodging.night']], [12 * 3600, ['lodging.night']]] as const) {
      expect(await told(() => advance(by)), `after ${by}`).toEqual({ campaign: plain.campaign, heard: [true, false], read: [[...kinds, 'time.advanceBy'], ['time.advanceBy']] });
    }
    expect((await days()).map((d) => d.what)).toEqual(['paid', 'due']);
    const back = await told(() => rpc(world.gm, 'time.set', 'set_clock', { campaign: campaignId, to_seconds: NOON }));
    expect([back.heard, back.read[1], await herons()]).toEqual([[true, false], ['time.set'], 3]);
  }, 60_000);
});

describe('4. rights', () => {
  it('the GM and the character’s player read a pick and a day, and nobody writes one', async () => {
    must(await pick('common'));
    must(await advance(DAWN - NOON));
    for (const [table, changes] of [['lifestyle_picks', [{ way: 'drifter' }, { undone: true }, { ended_seconds: 5 }]], ['lifestyle_days', [{ what: 'due' }, { undone: true }, { price: { heron: 1 } }]]] as const) {
      const stored = async () => must(await world.admin.from(table).select('*').eq('campaign_id', campaignId)) as Row[];
      const was = await stored();
      const read = async (person: Person) => (must(await person.db.from(table).select('id').eq('campaign_id', campaignId)) as Row[]).length;
      expect([await read(world.playerA), await read(world.gm), await read(world.playerB), await read(world.newcomer), await read(world.outsider)], table).toEqual([1, 1, 0, 0, 0]);
      for (const person of [world.playerA, world.gm]) {
        for (const change of changes) await person.db.from(table).update(change as never).eq('id', String(was[0]!.id));
        await person.db.from(table).delete().eq('id', String(was[0]!.id));
        expect((await person.db.from(table).insert({ ...was[0]!, id: crypto.randomUUID() } as never)).error, table).not.toBeNull();
      }
      expect(await stored(), table).toEqual(was);
    }
  });

  it('only the signed in ask the five functions, each for their own; a request without its own mark does nothing', async () => {
    const may = sql(
      `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
       where (p.proname like '%lifestyle%' or p.proname in ('ways_of_living', 'ways_to_read', 'sum_to_pay')) and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
    );
    expect(may).toEqual(['lifestyle_days_due', 'lifestyles_for_gm', 'lifestyles_for_players', 'pay_lifestyle_day', 'pick_lifestyle'].map((name) => ({ name, role: 'authenticated' })));
    expect((await world.playerA.db.rpc('pick_lifestyle', { campaign: campaignId, actor: actors.wren, way: 'common' })).error).not.toBeNull();
    for (const person of [world.playerB, world.newcomer, world.outsider]) for (const act of [pick('common', person), pay(person)]) expect((await act).error?.code).toBe('42501');
    expect(await picks()).toEqual([]);

    must(await pick('common'));
    setCoins(0);
    must(await advance(DAWN - NOON));
    // The GM reads as one player what that player reads; a player who names another reads nothing.
    const due = async (person: Person, as?: Person) => ((await person.db.rpc('lifestyle_days_due', { campaign: campaignId, ...(as ? { as_player: as.id } : {}) })).data as unknown[]).length;
    expect([await due(world.gm), await due(world.gm, world.playerA), await due(world.gm, world.playerB), await due(world.playerB, world.playerA), await due(world.outsider)]).toEqual([1, 1, 0, 0, 0]);
    const ways = async (person: Person, as?: Person) => (await person.db.rpc('lifestyles_for_players', { campaign: campaignId, who: actors.wren, ...(as ? { as_player: as.id } : {}) })).data !== null;
    expect([await ways(world.playerA), await ways(world.gm, world.playerA), await ways(world.gm), await ways(world.playerB), await ways(world.playerB, world.playerA), await ways(world.outsider)]).toEqual([true, true, false, false, false, false]);
    for (const person of [world.playerA, world.outsider]) expect((await person.db.rpc('lifestyles_for_gm', { campaign: campaignId })).data).toBeNull();
  });
});
