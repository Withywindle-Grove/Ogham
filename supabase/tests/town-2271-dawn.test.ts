// #2271 (docs/specs/town.md, TWN11, TWN1, L9, twn-53; the migration …_town_2271_dawn.sql): what the shared scenarios
// (townDawn, townDawnUndo, townDawnHidden) can't hold: the table of the hours, two devices at the same moment, the
// campaign's signal, a pack that changes under a room, and the rights. A local database only; every name is invented.
//   Purpose:
//   1. The database finds the hours of dawn and dusk, and keeps new ones, as the app does: one table of cases for both.
//   2. The clock passes a dawn while the same purse or room is at work in another request: a room taken, shared, a meal
//      bought, coin spent, the night due paid. Each goes through or is refused in words, nothing waits for ever, and what
//      left the purse is what the lines say, each price once. The same step sent twice passes one dawn.
//   3. The campaign hears of the clock alone. The one who pays and the one who shares read again; a player outside the
//      room is told no more than by any move of the clock.
//   4. The room's own row is the price, whatever a new version of the pack says; a room off the inn's list is counted too.
//   5. No person writes a night, nor reads one that is not theirs; the inner functions are nobody's to call.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { HOURS_CASES, KEEP_CASES } from '../../src/testing/dawnAndDuskCases.ts';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
type Who = 'wren' | 'moss' | 'ash' | 'tern';
type Answer = { data: unknown; error: { message: string; code?: string } | null };
let world: World;
let campaignId: string;
let packId: string;
const actors: Record<Who, string> = { wren: '', moss: '', ash: '', tern: '' };
const INN = 'place:rest';
const HOUR = 3600;
const DAY = 24 * HOUR;
/** Noon of the third day; the next dawn. */
const NOON = 2 * DAY + 12 * HOUR;
const DAWN = 3 * DAY + 6 * HOUR;
const HOST = {
  id: 'host', name: 'host', locationId: 'rest',
  services: [
    { id: 'attic', name: 'The attic', price: { heron: 3 }, innList: 'lodging', sleeps: 2 }, { id: 'barn', name: 'The barn', price: { heron: 1 }, innList: 'lodging', sleeps: 4 },
    { id: 'stew', name: 'Eel stew', price: { heron: 1 }, innList: 'food' },
  ],
};
const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Row[];

const rpc = async (person: Person, type: string, name: string, args: Row, requestId = crypto.randomUUID() as string): Promise<Answer> => {
  const { data, error } = await tagged(person, type, requestId).rpc(name as 'take_town_room', args as never);
  return { data, error };
};
const take = (person: Person, who: Who, ref: string, pay = 'byDay', nights = 0) =>
  rpc(person, 'lodging.takeRoom', 'take_town_room', { campaign: campaignId, actor: actors[who], entry_key: INN, room: `service:host:${ref}`, pay_way: pay, seen_price: { heron: ref === 'attic' ? 3 : 1 }, nights });
const taken = async (person: Person, who: Who, ref: string) => must(await take(person, who, ref)) as string;
const advance = (by: number, requestId?: string) => rpc(world.gm, 'time.advanceBy', 'advance_clock', { campaign: campaignId, by_seconds: by }, requestId);
const pay = (person = world.playerA) => rpc(person, 'lodging.payNight', 'pay_town_night', { campaign: campaignId, actor: actors.wren, seen_price: { heron: 3 } });
const herons = async (who: Who = 'wren') => ((must(await world.admin.from('purses').select('coins').eq('actor_id', actors[who]).single()).coins as Record<string, number>).heron ?? 0);
const nights = async () => must(await world.admin.from('town_nights').select('id, room_id, actor_id, at_seconds, what, price, undone').eq('campaign_id', campaignId).order('at_seconds')) as Row[];
const room = async (id: string) => must(await world.admin.from('town_rooms').select('nights_slept, ended_by').eq('id', id).single()) as Row;
const lines = async () => must(await world.admin.from('events').select('id, type, target_table, reason').eq('campaign_id', campaignId).order('seq')) as Row[];
/** Wren's coins and the clock, past the rules and the log. */
const start = async (coins: number, seconds = NOON) => {
  sql(`with p as (update public.purses set coins = jsonb_build_object('heron', ${coins}) where actor_id = '${actors.wren}' returning 1) select count(*) as n from p`);
  await world.admin.from('town_rooms').delete().eq('campaign_id', campaignId);
  must(await world.admin.from('campaign_clocks').update({ seconds }).eq('campaign_id', campaignId).select('id'));
  await world.admin.from('town_nights').delete().eq('campaign_id', campaignId);
};

beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Moth Road', created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player'), member(world.newcomer, 'player')]).select('user_id'));
  const pc = (name: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active' });
  const owners = { wren: world.playerA, moss: world.playerA, ash: world.playerB, tern: world.newcomer };
  for (const who of Object.keys(owners) as Who[]) actors[who] = must(await world.admin.from('actors').insert(pc(who, owners[who])).select('id').single()).id as string;
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Moth market', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, created_by: world.gm.id, option_choices: {}, priority: 1 }).select('id'));
  const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  must(await world.admin.from('library_entries').insert([
    entry('rulesSet', 'rules', { currency: [{ key: 'heron', valueInBase: 10 }], betweenAdventures: { lodging: { pay: ['byDay', 'inAdvance', 'afterwards'] } } }),
    entry('location', 'market', {}),
    entry('location', 'rest', { parentId: 'market', offers: 'lodging', quality: 'common' }),
    entry('shop', 'host', HOST),
  ]).select('id'));
  const town = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe', town: { [INN]: { name: 'rest', kind: 'other', shown: true, open: true } } }).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: town }).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
  must(await tagged(world.playerA, 'town.moveTo', crypto.randomUUID()).rpc('move_in_town', { campaign: campaignId, who: [actors.wren], spot: INN }));
}, 120_000);

beforeEach(() => start(20));

afterAll(async () => {
  await world.admin.from('campaigns').delete().eq('id', campaignId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('1. the hours', () => {
  type Setting = { time?: readonly unknown[]; choices?: Record<string, string>; settings?: unknown; lengths?: object; turnsPerHour?: number; now?: number };
  const gauges: string[] = [];
  const packs: string[] = [];
  /** A campaign of its own with the rules sets, settings and clock of a case. */
  const setUp = async (c: Setting): Promise<string> => {
    const settings = { ...(c.settings ? { dawnAndDusk: c.settings } : {}), ...(c.lengths ? { time: c.lengths } : {}) } as never;
    const gauge = must(await world.admin.from('campaigns').insert({ name: 'The Moth Gauge', created_by: world.gm.id, settings }).select('id').single()).id as string;
    gauges.push(gauge);
    must(await world.admin.from('members').insert({ campaign_id: gauge, user_id: world.gm.id, base_role: 'gm' }).select('user_id'));
    for (const [at, time] of (c.time ?? (c.turnsPerHour ? [undefined] : [])).entries()) {
      const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: `Gauge ${at}`, version: '0.1', kind: 'setting' }).select('id').single()).id as string;
      packs.push(pack);
      const entry = (kind: string, id: string, data: object) => ({ pack_id: pack, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } as never });
      must(await world.admin.from('library_entries').insert([
        entry('rulesSet', 'rules', { betweenAdventures: time === undefined ? {} : { time }, ...(c.turnsPerHour ? { time: { turnsPerHour: c.turnsPerHour } } : {}) }),
        entry('option', 'fen-days', { choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }], default: 'off' }),
      ]).select('id'));
      must(await world.admin.from('campaign_packs').insert({ campaign_id: gauge, pack_id: pack, created_by: world.gm.id, option_choices: c.choices ?? {}, priority: at + 1 }).select('id'));
    }
    must(await world.admin.from('campaign_clocks').update({ seconds: c.now ?? 0 }).eq('campaign_id', gauge).select('id'));
    return gauge;
  };
  afterAll(async () => {
    await world.admin.from('campaigns').delete().in('id', gauges);
    await world.admin.from('packs').delete().in('id', packs);
  });

  it('are those of the table of cases', async () => {
    const at = await Promise.all(HOURS_CASES.map(setUp));
    const rows = HOURS_CASES.map((c, i) => `(${i}, '${at[i]}'::uuid, ${c.now ?? 0}::bigint)`).join(', ');
    const said = sql(`select h.dawn, h.dusk, private.next_dawn_or_dusk(v.campaign, v.now, 'dawn') as next_dawn, private.next_dawn_or_dusk(v.campaign, v.now, 'dusk') as next_dusk
      from (values ${rows}) v(i, campaign, now) cross join lateral private.dawn_and_dusk(v.campaign) h order by v.i`);
    expect(said.map((s, i) => [HOURS_CASES[i]!.says, Number(s.dawn), Number(s.dusk), Number(s.next_dawn), Number(s.next_dusk)])).toEqual(HOURS_CASES.map((c) => [c.says, c.dawn, c.dusk, ...c.next]));
  }, 60_000);

  it.each(KEEP_CASES)('the settings keep: $says', async (c) => {
    const gauge = await setUp(c);
    must(await tagged(world.gm, 'time.setDawnAndDusk', crypto.randomUUID()).rpc('set_dawn_and_dusk', { campaign: gauge, dawn: (c.own?.dawn ?? null) as never, dusk: (c.own?.dusk ?? null) as never }));
    expect(((must(await world.admin.from('campaigns').select('settings').eq('id', gauge).single()).settings as Row).dawnAndDusk as unknown) ?? null).toEqual(c.kept);
  });
});

describe('2. at the same moment', () => {
  /** Runs all while another session holds Wren's purse, or the rows given, until all of them wait. */
  const together = async (all: (() => Promise<Answer>)[], held = `perform 1 from public.purses where actor_id = '${actors.wren}' for update;`): Promise<Answer[]> => {
    const { ended } = await holdWhile(held, `count(*) filter (where s.wait_event_type = 'Lock' and s.usename = 'authenticator') >= ${all.length}`);
    const answers = await Promise.all(all.map((one) => one()));
    await ended;
    return answers;
  };
  /** What the nights that stand took, by the lines of the purse and by the rows: the same, each once. */
  const paidNights = async () => (await nights()).filter((n) => !n.undone && ['paid', 'paidLate'].includes(String(n.what))).length;

  it('the dawn, and another room taken: both are done, and the purse pays the one price of the room that was there', async () => {
    const attic = await taken(world.playerA, 'wren', 'attic');
    const answers = await together([() => advance(DAWN - NOON), () => take(world.playerA, 'wren', 'barn', 'inAdvance', 5)]);
    expect(answers.map((a) => a.error)).toEqual([null, null]);
    const dawns = (await nights()).map((n) => [n.room_id === attic, n.what]);
    // The clock first: the attic's night. The new room first: the night is its first, paid already, or it was taken in the same moment.
    expect([[[true, 'paid']], [[false, 'counted']], []]).toContainEqual(dawns);
    expect(await herons()).toBe(20 - 5 - (dawns[0]?.[1] === 'paid' ? 3 : 0));
  }, 60_000);

  it('the dawn, a meal and coin spent: all are done and each is paid once', async () => {
    await taken(world.playerA, 'wren', 'attic');
    const answers = await together([
      () => advance(DAWN - NOON),
      () => rpc(world.playerA, 'lodging.buy', 'buy_at_town_inn', { campaign: campaignId, actor: actors.wren, entry_key: INN, ref: 'service:host:stew', how_many: 2, seen_price: { heron: 1 } }),
      () => rpc(world.playerA, 'lodging.buy', 'buy_at_town_inn', { campaign: campaignId, actor: actors.wren, entry_key: INN, ref: 'service:host:stew', how_many: 4, seen_price: { heron: 1 } }),
    ]);
    expect(answers.map((a) => a.error)).toEqual([null, null, null]);
    expect([await herons(), await paidNights()]).toEqual([20 - 3 - 2 - 4, 1]);
  }, 60_000);

  it('the last dawn of a room, and its share: the one who joins reads that it is over, or never joined', async () => {
    const attic = must(await take(world.playerA, 'wren', 'attic', 'inAdvance', 1)) as string;
    const answers = await together([() => advance(DAWN - NOON), () => rpc(world.playerA, 'lodging.shareRoom', 'share_town_room', { campaign: campaignId, room: attic, sharers: [actors.ash] })], `perform 1 from public.town_rooms where id = '${attic}' for update;`);
    expect(answers[0]!.error).toBeNull();
    if (answers[1]!.error) expect(answers[1]!.error.message).toBe("That room isn't taken now. Nothing changed.");
    expect((await room(attic)).ended_by).toBe('over');
    const { data: shares } = await world.admin.from('town_room_shares').select('id').eq('room_id', attic);
    expect((await nights()).filter((n) => n.what === 'ended').length).toBeLessThanOrEqual(shares!.length);
  }, 60_000);

  it('the dusk, and the night due paid by two devices: paid once and the room stays, or lost and nothing taken', async () => {
    const attic = await taken(world.playerA, 'wren', 'attic');
    sql(`with p as (update public.purses set coins = '{}' where actor_id = '${actors.wren}' returning 1) select count(*) as n from p`);
    must(await advance(DAWN - NOON));
    expect((await nights()).map((n) => n.what)).toEqual(['due']);
    sql(`with p as (update public.purses set coins = '{"heron": 9}' where actor_id = '${actors.wren}' returning 1) select count(*) as n from p`);
    const [dusk, ...paid] = await together([() => advance(12 * HOUR), () => pay(), () => pay(world.gm)]);
    expect(dusk!.error).toBeNull();
    const through = paid.filter((a) => a.error === null).length;
    for (const { error } of paid) if (error) expect(error).toMatchObject({ code: 'GR427', message: 'No night is due now. You paid nothing.' });
    expect(through).toBeLessThanOrEqual(1);
    expect([await herons(), (await room(attic)).ended_by, (await nights()).map((n) => n.what)]).toEqual(through === 1 ? [6, null, ['paidLate']] : [9, 'unpaid', ['due', 'lost']]);
  }, 60_000);

  it('the same step sent twice passes one dawn; so does its Undo sent twice', async () => {
    await taken(world.playerA, 'wren', 'attic');
    const id = crypto.randomUUID();
    const twice = await together([0, 1].map(() => () => advance(DAWN - NOON, id)));
    expect(twice.map((a) => a.error)).toEqual([null, null]);
    must(await advance(DAWN - NOON, id));
    expect([await herons(), await paidNights()]).toEqual([17, 1]);
    const line = (await lines()).reverse().find((l) => l.target_table === 'campaign_clocks')!;
    const undo = () => rpc(world.gm, 'event.undo', 'undo_request', { event_id: line.id });
    const undone = await together([undo, undo]);
    expect(undone.filter((a) => a.error === null).length).toBe(1);
    expect([await herons(), await paidNights(), (await nights()).map((n) => n.undone)]).toEqual([20, 0, [true]]);
  }, 60_000);

  it('the Undo of the clock, and coin spent: one of the two waits; the coins are whole either way', async () => {
    await taken(world.playerA, 'wren', 'attic');
    must(await advance(DAWN - NOON));
    const line = (await lines()).reverse().find((l) => l.target_table === 'campaign_clocks')!;
    const stew = () => rpc(world.playerA, 'lodging.buy', 'buy_at_town_inn', { campaign: campaignId, actor: actors.wren, entry_key: INN, ref: 'service:host:stew', how_many: 1, seen_price: { heron: 1 } });
    const [undone, bought] = await together([() => rpc(world.gm, 'event.undo', 'undo_request', { event_id: line.id }), stew]);
    expect(bought!.error).toBeNull();
    if (undone!.error) expect(undone!.error.message).toContain("That's changed since. Undo the later change first.");
    expect([await herons(), await paidNights()]).toEqual(undone!.error ? [16, 1] : [19, 0]);
  }, 60_000);
});

describe('3. what others learn', () => {
  type Tick = { user_id: string | null; tick: number; place_at: number; rest_at: number };
  const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId)) as Tick[];
  const told = async (act: () => Promise<Answer>) => {
    const [known, before] = [(await lines()).length, await ticks()];
    expect((await act()).error).toBeNull();
    const after = await ticks();
    const whole = (rows: Tick[]) => rows.filter((r) => r.user_id === null).map((r) => [r.tick, r.place_at, r.rest_at])[0]!;
    const own = (rows: Tick[], person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;
    const wrote = (await lines()).slice(known).map((l) => String(l.id));
    const read = async (person: Person) => (must(await person.db.from('events').select('type').in('id', wrote)) as Row[]).map((r) => r.type).sort();
    return {
      campaign: whole(after).map((n, at) => n - whole(before)[at]!), heard: [world.playerA, world.playerB, world.newcomer].map((p) => own(after, p) > own(before, p)),
      read: { playerA: await read(world.playerA), playerB: await read(world.playerB), newcomer: await read(world.newcomer) },
    };
  };

  it('a dawn that takes a price, one that cannot, and the dusk: for one outside the room the same as a move of the clock with no room', async () => {
    const plain = await told(() => advance(DAWN - NOON));
    await start(3);
    const attic = await taken(world.playerA, 'wren', 'attic');
    must(await rpc(world.playerA, 'lodging.shareRoom', 'share_town_room', { campaign: campaignId, room: attic, sharers: [actors.ash] }));
    const night = ['lodging.night', 'lodging.night'];
    const steps: [number, string[], string[], boolean[]][] = [
      [DAWN - NOON, [...night, 'lodging.night'], [], [true, false, false]],
      [DAY, night, [], [true, false, false]],
      [12 * HOUR, night, ['lodging.night'], [true, true, false]],
    ];
    for (const [by, a, b, heard] of steps) {
      const step = await told(() => advance(by));
      expect(step.campaign, `at ${by}`).toEqual(plain.campaign);
      expect(step.heard, `at ${by}`).toEqual(heard);
      expect(step.read).toEqual({ playerA: [...a, 'time.advanceBy'].sort(), playerB: [...b, 'time.advanceBy'].sort(), newcomer: ['time.advanceBy'] });
    }
    expect((await room(attic)).ended_by).toBe('unpaid');
    // Back over all three, by "Set the time".
    const back = await told(() => rpc(world.gm, 'time.set', 'set_clock', { campaign: campaignId, to_seconds: NOON }));
    expect([back.heard, back.read.newcomer]).toEqual([[true, true, false], ['time.set']]);
    expect(await herons()).toBe(3);
  }, 60_000);
});

describe('4. a pack that changes under a room', () => {
  it('the row of the room has the price, and a room off the list is counted too', async () => {
    const attic = await taken(world.playerA, 'wren', 'attic');
    const write = async (services: object[]) => must(await world.admin.from('library_entries').update({ data: { ...HOST, services } }).eq('pack_id', packId).eq('pack_entry_id', 'host').select('id'));
    try {
      await write([{ ...HOST.services[0]!, price: { heron: 9 } }]);
      must(await advance(DAWN - NOON));
      expect(await herons()).toBe(17);
      await write([HOST.services[1]!]);
      must(await advance(DAY));
      expect([await herons(), await room(attic)]).toEqual([14, { nights_slept: 2, ended_by: null }]);
    } finally {
      await write(HOST.services);
    }
  });
});

describe('5. rights', () => {
  it('the GM and the character’s player read a night, and nobody writes one', async () => {
    const attic = await taken(world.playerA, 'wren', 'attic');
    must(await rpc(world.playerA, 'lodging.shareRoom', 'share_town_room', { campaign: campaignId, room: attic, sharers: [actors.ash] }));
    must(await advance(DAWN - NOON));
    const [night] = await nights();
    const read = async (person: Person) => (must(await person.db.from('town_nights').select('id').eq('campaign_id', campaignId)) as Row[]).length;
    expect([await read(world.playerA), await read(world.gm), await read(world.playerB), await read(world.newcomer), await read(world.outsider)]).toEqual([1, 1, 0, 0, 0]);
    for (const person of [world.playerA, world.gm]) {
      for (const change of [{ what: 'due' }, { undone: true }, { price: { heron: 1 } }]) await person.db.from('town_nights').update(change).eq('id', String(night!.id));
      await person.db.from('town_nights').delete().eq('id', String(night!.id));
      expect((await person.db.from('town_nights').insert({ campaign_id: campaignId, room_id: attic, actor_id: actors.wren, at_seconds: 5, what: 'counted' })).error).not.toBeNull();
    }
    expect(await nights()).toEqual([night]);
  });

  it('only the signed in pay a night, read what is due and set the hours; a request without its own mark pays nothing', async () => {
    const may = sql(
      `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
       where p.proname in ('pay_town_night', 'town_nights_due', 'set_dawn_and_dusk', 'rules_part_in_play', 'dawn_and_dusk', 'hours_of_day', 'next_dawn_or_dusk', 'dawn_and_dusk_set', 'town_night_rules',
         'log_audience_town_nights', 'town_night_told', 'write_town_night', 'take_back_town_nights', 'dawn_lodging', 'dawn_rest', 'dawn_lifestyle', 'town_dawn', 'town_night_sum')
         and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
    );
    // dawn_and_dusk_set asks for the GM itself, and writes nothing.
    expect(may).toEqual(['dawn_and_dusk_set', 'pay_town_night', 'set_dawn_and_dusk', 'town_nights_due'].map((name) => ({ name, role: 'authenticated' })));
    await start(0);
    await taken(world.playerA, 'wren', 'attic');
    must(await advance(DAWN - NOON));
    sql(`with p as (update public.purses set coins = '{"heron": 9}' where actor_id = '${actors.wren}' returning 1) select count(*) as n from p`);
    expect((await world.playerA.db.rpc('pay_town_night', { campaign: campaignId, actor: actors.wren, seen_price: { heron: 3 } })).error).not.toBeNull();
    for (const person of [world.playerB, world.newcomer, world.outsider]) expect((await pay(person)).error?.code).toBe('42501');
    for (const person of [world.playerA, world.outsider]) expect((await person.db.rpc('set_dawn_and_dusk', { campaign: campaignId, dawn: 1, dusk: 2 })).error?.code).toBe('42501');
    expect((await world.gm.db.rpc('set_dawn_and_dusk', { campaign: campaignId, dawn: 2, dusk: 1 })).error?.message).toBe('Dawn must come before dusk, both within one day.');
    expect([await herons(), (await nights()).map((n) => n.what)]).toEqual([9, ['due']]);
    // The GM reads as one player what that player reads; a player who names another reads nothing.
    const due = async (person: Person, as?: Person) => ((await person.db.rpc('town_nights_due', { campaign: campaignId, ...(as ? { as_player: as.id } : {}) })).data as unknown[]).length;
    expect([await due(world.gm), await due(world.gm, world.playerA), await due(world.gm, world.playerB), await due(world.playerB, world.playerA), await due(world.outsider)]).toEqual([1, 1, 0, 0, 0]);
  });
});
