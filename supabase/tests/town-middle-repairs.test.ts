// What the middle review of the town found (supabase/migrations/…_town_middle_repairs.sql), and the shared scenarios
// (stayersInGroup, townMiddleRepairs) can't hold: two steps in one transaction, a fault made by hand, rows that a table can
// hold and no tap makes, and the rights. A local database only; every name is invented.
//   Purpose:
//   1. An Undo of a private trade leaves no mark behind: a public change after it in the same transaction is everyone's, and
//      a mark that stood before the Undo still stands after it.
//   2. Nights paid late in one payment, with the time set back between them: only the nights that are taken back are paid back.
//   3. A purse with too little coin, and no purse at all, leave the night due. Any other fault stops the step, and nothing
//      of it stays.
//   4. The new functions are called by those they are for alone, and the GM's list leaves out one who stays for the GM only.
//   5. No constraint waits for the end of a transaction by itself, but those that start that way: private.close_own_trade
//      sets them all back to waiting. It runs every check that waits, not only those of the trade.
//   6. One bad value of an eye does not break the read of the town's common shops.
//   7. The shop where the party is answers an ask at once for one who went, and not for one who stays in a town.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { encodeEventTag } from '../../src/core/eventTags.ts';
import { tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
type Who = 'wren' | 'ash' | 'moss';
let world: World;
let campaignId: string;
let packId: string;
const actors: Record<Who, string> = { wren: '', ash: '', moss: '' };
const INN = 'place:rest';
const HOUR = 3600;
const DAY = 24 * HOUR;
/** Noon of the third day; the next dawn. */
const NOON = 2 * DAY + 12 * HOUR;
const DAWN = 3 * DAY + 6 * HOUR;
const HOST = { id: 'host', name: 'host', locationId: 'rest', services: [{ id: 'attic', name: 'The attic', price: { heron: 3 }, innList: 'lodging', sleeps: 2 }, { id: 'stew', name: 'Eel stew', price: { heron: 1 }, innList: 'food' }] };

const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Row[];
const rpc = async (person: Person, type: string, name: string, args: Row) => {
  const { data, error } = await tagged(person, type, crypto.randomUUID()).rpc(name as 'take_town_room', args as never);
  return { data: data as unknown, error };
};
const done = async (person: Person, type: string, name: string, args: Row): Promise<string> => {
  const { data, error } = await rpc(person, type, name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return String(data);
};
const take = () => done(world.playerA, 'lodging.takeRoom', 'take_town_room', { campaign: campaignId, actor: actors.wren, entry_key: INN, room: 'service:host:attic', pay_way: 'byDay', seen_price: { heron: 3 }, nights: 0 });
const advance = (by: number) => rpc(world.gm, 'time.advanceBy', 'advance_clock', { campaign: campaignId, by_seconds: by });
const herons = async () => ((must(await world.admin.from('purses').select('coins').eq('actor_id', actors.wren).single()).coins as Record<string, number>).heron ?? 0);
const nights = async () =>
  (must(await world.admin.from('town_nights').select('at_seconds, what, undone').eq('campaign_id', campaignId).order('at_seconds')) as Row[]).map((n) => [Number(n.at_seconds), n.what, n.undone]);
const lines = async () => must(await world.admin.from('events').select('id, type, target_table, target_id, audience').eq('campaign_id', campaignId).order('seq')) as Row[];
const newest = async (type: string, table: string) => String((await lines()).filter((l) => l.type === type && l.target_table === table).at(-1)!.id);

beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Moth Road', created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player')]).select('user_id'));
  const pc = (name: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', hp_current: 5 });
  const owners = { wren: world.playerA, ash: world.playerB, moss: world.playerB };
  for (const who of Object.keys(owners) as Who[]) actors[who] = must(await world.admin.from('actors').insert(pc(who, owners[who])).select('id').single()).id as string;
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Moth market', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, created_by: world.gm.id, option_choices: {}, priority: 1 }).select('id'));
  const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  must(await world.admin.from('library_entries').insert([
    entry('rulesSet', 'rules', { currency: [{ key: 'heron', valueInBase: 10 }], betweenAdventures: { lodging: { pay: ['byDay'] } }, settlement: { services: [{ id: 'general', name: 'General goods', kind: 'buy' }] } }),
    entry('item', 'rope', { category: 'gear', stack: 10, value: { heron: 3 }, availability: { chance: 'always' } }),
    entry('location', 'market', {}),
    entry('location', 'rest', { parentId: 'market', offers: 'lodging', quality: 'common' }),
    entry('shop', 'host', HOST),
  ]).select('id'));
  const town = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe', town: { [INN]: { name: 'rest', kind: 'other', shown: true, open: true } } }).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: town }).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
  await done(world.gm, 'shop.setStock', 'set_in_town_shop', { campaign: campaignId, town, shop: 'service:general', what: 'stock', value: false, trade: 'goods', make: '', item: 'rope' });
  await done(world.playerA, 'town.moveTo', 'move_in_town', { campaign: campaignId, who: [actors.wren], spot: INN });
}, 120_000);

/** Noon, no room, 20 herons, past the rules and the log. */
beforeEach(async () => {
  await world.admin.from('town_nights').delete().eq('campaign_id', campaignId);
  await world.admin.from('town_rooms').delete().eq('campaign_id', campaignId);
  must(await world.admin.from('campaign_clocks').update({ seconds: NOON }).eq('campaign_id', campaignId).select('id'));
  must(await world.admin.from('purses').upsert({ campaign_id: campaignId, actor_id: actors.wren, coins: { heron: 20 } }, { onConflict: 'actor_id' }).select('id'));
});

afterAll(async () => {
  await world.admin.from('campaigns').delete().eq('id', campaignId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('1. the mark of a private trade', () => {
  /** The Undo of that line by Wren's player, then a change of Moss that everyone reads, in one transaction: who reads its line. */
  const thenPublic = async (event: string, before = ''): Promise<unknown> => {
    const headers = JSON.stringify({ 'x-grimoire-command': encodeEventTag({ type: 'event.undo', level: 'simple', requestId: crypto.randomUUID(), part: 0 }) });
    const at = (await lines()).length;
    runSql(sqlTarget(), `do $body$ begin
      perform set_config('request.headers', '${headers}', true);
      perform set_config('request.jwt.claims', '{"sub":"${world.playerA.id}","role":"authenticated"}', true);
      perform set_config('grimoire.own_trade', '${before}', true);
      perform public.undo_request('${event}');
      if coalesce(current_setting('grimoire.own_trade', true), '') <> '${before}' then raise exception 'THE MARK CHANGED'; end if;
      perform set_config('request.headers', '', true);
      update public.actors set hp_current = hp_current + 1 where id = '${actors.moss}';
    end $body$`);
    const moss = (await lines()).slice(at).filter((l) => l.target_id === actors.moss);
    expect(moss).toHaveLength(1);
    return moss[0]!.audience;
  };

  it.each(['a room taken', 'a dish bought', 'a room shared', 'a shop asked'])('goes with the Undo of %s: the next line is everyone’s', async (what) => {
    let event: string;
    if (what === 'a room taken') {
      await take();
      event = await newest('lodging.takeRoom', 'town_rooms');
    } else if (what === 'a dish bought') {
      await done(world.playerA, 'lodging.buy', 'buy_at_town_inn', { campaign: campaignId, actor: actors.wren, entry_key: INN, ref:'service:host:stew', how_many: 1, seen_price: { heron: 1 } });
      event = await newest('lodging.buy', 'purses');
    } else if (what === 'a room shared') {
      await done(world.playerA, 'lodging.shareRoom', 'share_town_room', { campaign: campaignId, room: await take(), sharers: [actors.ash] });
      event = await newest('lodging.shareRoom', 'town_room_shares');
    } else {
      await done(world.playerA, 'shop.ask', 'ask_in_town_shop', { campaign: campaignId, actor: actors.wren, entry_key: 'service:general', trade: 'goods', make: '', ref: 'rope', how_many: 2 });
      event = await newest('shop.ask', 'requests');
    }
    expect(await thenPublic(event)).toBe('all');
  });

  it('that stood before the Undo still stands after it', async () => {
    await take();
    expect(await thenPublic(await newest('lodging.takeRoom', 'town_rooms'), 'on')).toBe('gm');
  });
});

describe('2. nights paid late together', () => {
  it('are paid back one by one when the time goes back between them, and as the purse was when it goes back before them all', async () => {
    const start = async () => {
      must(await world.admin.from('purses').update({ coins: { heron: 2 } }).eq('actor_id', actors.wren).select('id'));
      const room = await take();
      expect((await advance(DAWN - NOON)).error).toBeNull();
      // A second night that is due in the same room, as after a move of the dusk, written as the clock writes it.
      runSql(sqlTarget(), `do $body$ begin perform private.write_town_night(r, ${DAWN + 2 * HOUR}, 'paid') from public.town_rooms r where r.id = '${room}'; end $body$`);
      must(await world.admin.from('campaign_clocks').update({ seconds: DAWN + 3 * HOUR }).eq('campaign_id', campaignId).select('id'));
      must(await world.admin.from('purses').update({ coins: { heron: 20 } }).eq('actor_id', actors.wren).select('id'));
      await done(world.playerA, 'lodging.payNight', 'pay_town_night', { campaign: campaignId, actor: actors.wren, seen_price: { heron: 6 } });
      expect(await herons()).toBe(14);
    };
    const back = (to: number) => done(world.gm, 'time.set', 'set_clock', { campaign: campaignId, to_seconds: to });
    await start();
    await back(DAWN + HOUR);
    expect([await herons(), await nights()]).toEqual([17, [[DAWN, 'paidLate', false], [DAWN + 2 * HOUR, 'paidLate', true]]]);
    await back(NOON);
    expect([await herons(), (await nights()).map((n) => n[2])]).toEqual([20, [true, true]]);

    await world.admin.from('town_nights').delete().eq('campaign_id', campaignId);
    await world.admin.from('town_rooms').delete().eq('campaign_id', campaignId);
    await start();
    await back(NOON);
    expect(await herons()).toBe(20);

    // …_town_last_repairs.sql: set back in two steps, with a coin spent between that makes the purse what it was after the
    // payment. The second night still gives its own price, not the price of both.
    await world.admin.from('town_nights').delete().eq('campaign_id', campaignId);
    await world.admin.from('town_rooms').delete().eq('campaign_id', campaignId);
    await start();
    await back(DAWN + HOUR);
    must(await world.admin.from('purses').update({ coins: { heron: 14 } }).eq('actor_id', actors.wren).select('id'));
    await back(NOON);
    expect(await herons()).toBe(17);
  });
});

describe('3. a price that is not taken', () => {
  it('leaves the night due with too little coin, and with no purse at all', async () => {
    must(await world.admin.from('purses').update({ coins: { heron: 1 } }).eq('actor_id', actors.wren).select('id'));
    await take();
    expect((await advance(DAWN - NOON)).error).toBeNull();
    expect([await herons(), await nights()]).toEqual([1, [[DAWN, 'due', false]]]);

    await world.admin.from('town_nights').delete().eq('campaign_id', campaignId);
    must(await world.admin.from('campaign_clocks').update({ seconds: NOON }).eq('campaign_id', campaignId).select('id'));
    must(await world.admin.from('purses').delete().eq('actor_id', actors.wren).select('id'));
    expect((await advance(DAWN - NOON)).error).toBeNull();
    expect(await nights()).toEqual([[DAWN, 'due', false]]);
  });

  it('for another reason stops the step, and says the reason', async () => {
    const paid = (words: string) => () => runSql(sqlTarget(), `do $body$ declare took boolean; begin
      create function pg_temp.broken() returns trigger language plpgsql as $f$ begin raise exception '${words}'; end $f$;
      create trigger broken before update on public.purses for each row execute function pg_temp.broken();
      took := private.took_price('${actors.wren}', '{"heron": 1}'::jsonb);
      raise exception 'TOOK: %', took;
    end $body$`);
    expect(paid('The purse is broken.')).toThrow('The purse is broken.');
    expect(paid('No coins make the change for that. Pay with other coins.')).toThrow('TOOK: f');
    expect(await herons()).toBe(20);
  });
});

describe('6. an eye with a bad value', () => {
  it('counts as not set, and every common shop of the town is read', () => {
    // No write lets such a value in now, so the town is put together here.
    const read = (shown: unknown) =>
      sql(`select s.name, s.is_open from public.places p cross join lateral private.town_services(jsonb_populate_record(p, '${JSON.stringify({ town: { 'service:general': { shown } } })}'::jsonb)) s
        where p.campaign_id = '${campaignId}' and p.pack_entry_id = 'market'`);
    expect([read('perhaps'), read(false), read({ a: 1 })]).toEqual([true, false, true].map((is_open) => [{ name: 'General goods', is_open }]));
  });
});

/** The last of the file: the party has left after it. */
const partyShop = () =>
  describe("7. the party's shop", () => {
    it('answers one who went at once, and leaves the ask of one who stays to the GM', async () => {
      const market = must(await world.admin.from('places').select('id, town').eq('campaign_id', campaignId).eq('pack_entry_id', 'market').single()) as { id: string; town: Row };
      must(await world.admin.from('places').update({ town: { ...market.town, 'service:general': { name: 'General goods', kind: 'shop', shown: true, open: true } } as never }).eq('id', market.id).select('id'));
      const offered = () => sql(`select private.shop_offered_to('${campaignId}', '${actors.wren}', 'general') as wren, private.shop_offered_to('${campaignId}', '${actors.ash}', 'general') as ash`)[0];
      expect(offered()).toEqual({ wren: true, ash: true });
      const started = await tagged(world.gm, 'expedition.start', crypto.randomUUID()).rpc('start_expedition_at', { campaign: campaignId, mode_id: 'wilderness', place: market.id, who: [actors.ash, actors.moss] });
      expect(started.error).toBeNull();
      expect(offered()).toEqual({ wren: false, ash: true });
    });
  });

describe('4. the rights', () => {
  it('are for the functions that the GM’s device or an invoker calls, and none for the inner ones or a visitor', () => {
    const may = (role: string) =>
      Object.fromEntries(sql(`select p.proname as name, has_function_privilege('${role}', p.oid, 'execute') as may from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where (n.nspname, p.proname) in (('private', 'leave_out_stayers'), ('public', 'end_group_night'), ('private', 'together'), ('private', 'close_own_trade'), ('private', 'tick_own_row'), ('private', 'took_price')) order by 1`).map((r) => [r.name, r.may]));
    const none = { close_own_trade: false, end_group_night: false, leave_out_stayers: false, tick_own_row: false, together: false, took_price: false };
    expect(may('anon')).toEqual(none);
    expect(may('authenticated')).toEqual({ ...none, close_own_trade: true, end_group_night: true, leave_out_stayers: true });
  });

  it('refuse a player who ends a group’s night', async () => {
    const { error } = await rpc(world.playerA, 'night.end', 'end_group_night', { campaign: campaignId, night: crypto.randomUUID(), seen_version: 1, results: [{ actor: actors.wren }] });
    expect(error?.message).toBe("You don't have permission to do that.");
  });
});

describe('5. what waits for the end of a transaction', () => {
  it('waits from its start: nothing else can be set to wait', () => {
    expect(sql(`select conname as name from pg_constraint where condeferrable and not condeferred
      union all select tgname from pg_trigger where tgdeferrable and not tginitdeferred`)).toEqual([]);
  });

  it('runs at once, every check of it, when a private trade ends, and what is written after that waits again', () => {
    const pending = (steps: string) => () => runSql(sqlTarget(), `do $body$ begin
      create function pg_temp.at_end() returns trigger language plpgsql as $f$ begin raise exception 'RAN %', new.hp_current; end $f$;
      create constraint trigger at_end after update on public.actors deferrable initially deferred for each row execute function pg_temp.at_end();
      ${steps}
    end $body$`);
    const change = (hp: number) => `update public.actors set hp_current = ${hp} where id = '${actors.moss}';`;
    // A check that waits, of a change that is no part of the trade, runs inside the call.
    expect(pending(`perform set_config('grimoire.own_trade', 'on', true); ${change(3)} perform private.close_own_trade(''); raise exception 'NOT YET';`)).toThrow('RAN 3');
    expect(pending(`perform set_config('grimoire.own_trade', 'on', true); perform private.close_own_trade(''); ${change(2)} raise exception 'STILL WAITS';`)).toThrow('STILL WAITS');
  });
});

partyShop();
