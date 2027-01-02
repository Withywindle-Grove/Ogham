// #2268 (docs/specs/town.md, TWN10, L8, L9, L15; the migration …_town_2268_stored_coins.sql): what the shared scenarios
// (townStored, townStoredHidden, townStoredUndo) can't hold: the database's sums, two devices at the same moment, a
// request's answer that comes again, the campaign's signal, the readers of each line, and the rights. A local database
// only; every name is invented.
//   Purpose:
//   1. The database's fee, and what comes, are those of the one table of cases, which the app's sums give too.
//   2. At the same moment: two withdrawals with coins for one move coins once; the same request twice moves them once; two
//      devices that ask leave one request; a cancel and a confirm have one winner, and the coins agree with it.
//   3. The same request sent again for another character, or in another campaign, gives nothing of the first (#2487).
//   4. Each command and its Undo tell the campaign that the clock moved and nothing more, and the player and the GM of the
//      rest; every line is the player's own.
//   5. The inner functions are nobody's to call, the tables are nobody's to write, and another player reads no row.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { STORED_FEE_CASES, STORED_GET_CASES } from '../../src/testing/storedCoinsCases.ts';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
type Answer = { data: string | null; error: { code?: string; message: string; details?: string } | null };
const KEY = 'service:scales';
let world: World;
let packId: string;
/** The campaign of the tests, and one more with the same people in it. */
let here: Table;
let there: Table;

interface Table {
  campaignId: string;
  townId: string;
  wren: string;
  moss: string;
  ash: string;
  purse: string;
}

const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Row[];
const quoted = (value: string) => `'${value.replaceAll("'", "''")}'`;
const json = (value: unknown) => `${quoted(JSON.stringify(value))}::jsonb`;

const send = async (person: Person, type: string, name: string, input: Row, requestId: string): Promise<Answer> => {
  const { data, error } = await tagged(person, type, requestId).rpc(name as never, input as never);
  return { data: data as string | null, error };
};
const coinsAt = (at: Table, actor: string, how_many: number) => ({ campaign: at.campaignId, actor, entry_key: KEY, coin: 'bit', how_many });
const store = (count: number, id: string = crypto.randomUUID(), at = here, actor = at.wren, person = world.playerA) => send(person, 'shop.storeCoins', 'store_coins_in_town', coinsAt(at, actor, count), id);
const take = (count: number, id: string = crypto.randomUUID(), at = here, actor = at.wren, person = world.playerA) => send(person, 'shop.takeCoins', 'take_stored_coins', coinsAt(at, actor, count), id);
const ask = (count: number, fee: Row, id: string = crypto.randomUUID(), at = here, actor = at.wren, person = world.playerA) => send(person, 'shop.askCoins', 'ask_stored_coins', { ...coinsAt(at, actor, count), seen_fee: fee }, id);
const cancel = (request: string, person = world.playerA, id: string = crypto.randomUUID()) => send(person, 'shop.cancelCoins', 'cancel_stored_coins', { ask: request }, id);
const give = (request: string, fee: Row, person = world.gm, id: string = crypto.randomUUID()) => send(person, 'shop.giveCoins', 'give_stored_coins', { ask: request, seen_fee: fee, fee }, id);

const inPurse = async (at = here) => must(await world.admin.from('purses').select('coins').eq('id', at.purse).single()).coins as Row;
const stored = async (at = here) => (must(await world.admin.from('town_deposits').select('count_left').eq('campaign_id', at.campaignId).eq('undone', false)) as { count_left: number }[]).reduce((sum, row) => sum + row.count_left, 0);
const asks = async () => must(await world.admin.from('town_coin_asks').select('id, ended_by').eq('campaign_id', here.campaignId)) as { id: string; ended_by: string | null }[];
const lines = async () => must(await world.admin.from('events').select('id, type, audience, owner_user_id, request_id').eq('campaign_id', here.campaignId).order('seq')) as Row[];
/** The setting takes this fee now; none by default. */
const setFee = async (fee: Row | null) => {
  const place = { name: 'The strongbox', kind: 'bank', ...(fee ? { fee } : {}) };
  const rules = {
    id: 'rules', name: 'rules', currency: [{ key: 'heron', valueInBase: 10 }, { key: 'bit', valueInBase: 1 }], betweenAdventures: { coinChanging: true },
    settlement: { services: [{ id: 'scales', name: 'The scales', kind: 'change' }] }, downtime: { storedPlaces: [place] },
  };
  must(await world.admin.from('library_entries').update({ data: rules }).eq('pack_id', packId).eq('kind', 'rulesSet').select('id'));
};
const TENTH = { share: 10, unit: 'percent' };

async function openTable(name: string): Promise<Table> {
  const campaignId = must(await world.admin.from('campaigns').insert({ name, created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player')]).select('user_id'));
  const pc = (who: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name: who, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active' });
  const actors = must(await world.admin.from('actors').insert([pc('Wren', world.playerA), pc('Moss', world.playerA), pc('Ash', world.playerB)]).select('id, name')) as { id: string; name: string }[];
  const idOf = (who: string) => actors.find((a) => a.name === who)!.id;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, created_by: world.gm.id, option_choices: {}, priority: 1 }).select('id'));
  const townId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe' }).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: townId }).select('id'));
  const purse = must(await world.admin.from('purses').select('id').eq('actor_id', idOf('Wren')).single()).id as string;
  return { campaignId, townId, wren: idOf('Wren'), moss: idOf('Moss'), ash: idOf('Ash'), purse };
}

beforeAll(async () => {
  world = await buildWorld();
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Moth market', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  const entry = (kind: string, id: string) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id } });
  must(await world.admin.from('library_entries').insert([entry('rulesSet', 'rules'), entry('location', 'market')]).select('id'));
  await setFee(null);
  [here, there] = [await openTable('The Moth Road'), await openTable('The Eel Road')];
}, 120_000);

beforeEach(async () => {
  await setFee(null);
  for (const { campaignId } of [here, there]) {
    must(await world.admin.from('town_coin_asks').delete().eq('campaign_id', campaignId).select('id'));
    must(await world.admin.from('town_deposits').delete().eq('campaign_id', campaignId).select('id'));
    must(await world.admin.from('purses').update({ coins: { bit: 100 } }).eq('campaign_id', campaignId).select('id'));
  }
});

afterAll(async () => {
  for (const at of [here, there]) await world.admin.from('campaigns').delete().eq('id', at.campaignId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('1. the sums', () => {
  const asked = (calls: string[]) => sql(`select v.at, v.said from (values ${calls.map((call, at) => `(${at}, ${call})`).join(', ')}) v(at, said) order by v.at`).map((row) => row.said);
  it('the fee is the one of the table of cases', () => {
    const said = asked(STORED_FEE_CASES.map((c) => `private.stored_fee(${json(c.worths)}, ${quoted(c.coin)}, ${c.owing}, ${json(c.fee)})`));
    expect(said.map((is, at) => [STORED_FEE_CASES[at]!.says, is])).toEqual(STORED_FEE_CASES.map((c) => [c.says, c.is]));
  });
  it('what comes is the one of the table of cases', () => {
    const said = asked(STORED_GET_CASES.map((c) => `private.stored_get(${json(c.worths)}, ${quoted(c.coin)}, ${c.count}, ${json(c.fee)})`));
    expect(said.map((is, at) => [STORED_GET_CASES[at]!.says, is])).toEqual(STORED_GET_CASES.map((c) => [c.says, c.is]));
  });
});

describe('2. at the same moment', () => {
  /** Runs these while another session holds Wren's purse, until all of them wait on a lock. */
  const together = async (all: (() => Promise<Answer>)[]): Promise<Answer[]> => {
    const { ended } = await holdWhile(`perform 1 from public.purses where id = '${here.purse}' for update;`, `count(*) filter (where s.wait_event_type = 'Lock' and s.query ilike '%_stored_coins%') >= ${all.length}`);
    const said = await Promise.all(all.map((one) => one()));
    await ended;
    return said;
  };

  it('two devices of one player take out coins that are there for one: one does, and the other is told what is there', async () => {
    expect((await store(60)).error).toBeNull();
    const answers = await together([() => take(40), () => take(40)]);
    expect(answers.filter((a) => a.data !== null)).toHaveLength(1);
    const { error } = answers.find((a) => a.data === null)!;
    expect([error?.code, JSON.parse(error?.details ?? '{}')]).toEqual(['GR422', { name: 'Wren', coin: 'bit', has: 20 }]);
    expect([await inPurse(), await stored()]).toEqual([{ bit: 80 }, 20]);
  }, 60_000);

  it('the same withdrawal sent twice moves the coins once', async () => {
    expect((await store(60)).error).toBeNull();
    const id = crypto.randomUUID();
    expect(await together([() => take(20, id), () => take(20, id)])).toEqual([0, 1].map(() => ({ data: here.purse, error: null })));
    expect((await take(20, id)).data, 'and again later').toBe(here.purse);
    expect([await inPurse(), await stored()]).toEqual([{ bit: 60 }, 40]);
  }, 60_000);

  it('two devices that ask at once leave one request', async () => {
    await setFee(TENTH);
    expect((await store(60)).error).toBeNull();
    const answers = await together([() => ask(40, { bit: 4 }), () => ask(20, { bit: 2 })]);
    expect(answers.filter((a) => a.error === null)).toHaveLength(1);
    expect(answers.find((a) => a.error)!.error!.message).toBe('Stored coins wait for the GM already. Cancel that first.');
    expect(await asks()).toEqual([{ id: answers.find((a) => a.data)!.data, ended_by: null }]);
    expect(await stored(), 'no coin moved').toBe(60);
  }, 60_000);

  it('a cancel and a confirm have one winner, and the coins agree with it', async () => {
    await setFee(TENTH);
    expect((await store(60)).error).toBeNull();
    const request = (await ask(40, { bit: 4 })).data!;
    const [cancelled, given] = await together([() => cancel(request), () => give(request, { bit: 4 })]);
    expect([cancelled!.error, given!.error].filter((error) => error === null)).toHaveLength(1);
    expect((cancelled!.error ?? given!.error)!.message).toBe("That request doesn't wait any more.");
    const won = given!.error === null;
    expect(await asks()).toEqual([{ id: request, ended_by: won ? 'given' : 'cancelled' }]);
    expect([await inPurse(), await stored()]).toEqual(won ? [{ bit: 76 }, 20] : [{ bit: 40 }, 60]);
  }, 60_000);
});

describe('3. the same request again', () => {
  it('gives the same row to the same character, and nothing of it for another one or in another campaign', async () => {
    await setFee(TENTH);
    const [deposit, request] = [crypto.randomUUID() as string, crypto.randomUUID() as string];
    const first = await store(60, deposit);
    expect(first.error).toBeNull();
    const asked = await ask(40, { bit: 4 }, request);
    expect(asked.error).toBeNull();
    expect([(await store(60, deposit)).data, (await ask(40, { bit: 4 }, request)).data]).toEqual([first.data, asked.data]);
    expect([await inPurse(), await stored()], 'nothing moved twice').toEqual([{ bit: 40 }, 60]);
    for (const [at, actor] of [[here, here.moss], [there, there.wren]] as const) {
      expect((await store(60, deposit, at, actor)).data).not.toBe(first.data);
      expect((await ask(40, { bit: 4 }, request, at, actor)).data).not.toBe(asked.data);
    }
    // Another player with the same mark learns no id either.
    expect((await store(60, deposit, here, here.ash, world.playerB)).data).not.toBe(first.data);
    expect((await ask(40, { bit: 4 }, request, here, here.ash, world.playerB)).data).not.toBe(asked.data);
  });
  it('a withdrawal sent again for another campaign answers that one’s own purse at most', async () => {
    expect((await store(60)).error).toBeNull();
    const id = crypto.randomUUID() as string;
    expect((await take(20, id)).data).toBe(here.purse);
    expect((await take(20, id, there)).data).not.toBe(here.purse);
    expect(await inPurse(there)).toEqual({ bit: 100 });
  });
});

describe('4. what others learn', () => {
  it('the campaign hears of the clock alone, the player and the GM of the rest, and every line is the player’s own', async () => {
    await setFee(TENTH);
    const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', here.campaignId)) as { user_id: string | null; tick: number; place_at: number; rest_at: number }[];
    const whole = (rows: Awaited<ReturnType<typeof ticks>>) => rows.filter((r) => r.user_id === null).map((r) => [r.place_at, r.rest_at]);
    const own = (rows: Awaited<ReturnType<typeof ticks>>, person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;
    const known = (await lines()).length;
    const told = async (says: string, does: (id: string) => Promise<Answer>): Promise<string> => {
      const before = await ticks();
      const id = crypto.randomUUID();
      const { data, error } = await does(id);
      expect(error, says).toBeNull();
      const after = await ticks();
      expect(whole(after), says).toEqual(whole(before));
      expect(own(after, world.playerB), says).toBe(own(before, world.playerB));
      for (const person of [world.playerA, world.gm]) expect(own(after, person), says).toBeGreaterThan(own(before, person));
      return data ?? id;
    };
    const undo = (person: Person, request: string) => async (id: string): Promise<Answer> => {
      const event = (await lines()).find((l) => l.request_id === request)!;
      return { ...(await tagged(person, 'event.undo', id).rpc('undo_request', { event_id: event.id as string })), data: null };
    };
    const [gave, cancelled] = [crypto.randomUUID() as string, crypto.randomUUID() as string];
    await told('storing', (id) => store(60, id));
    const one = await told('asking', (id) => ask(40, { bit: 4 }, id));
    await told('cancelling', () => cancel(one, world.playerA, cancelled));
    await told('the Undo of cancelling', undo(world.playerA, cancelled));
    await told('confirming', () => give(one, { bit: 4 }, world.gm, gave));
    await told('the Undo of confirming', undo(world.gm, gave));
    expect([await inPurse(), await stored()]).toEqual([{ bit: 40 }, 60]);

    const wrote = (await lines()).slice(known);
    expect(wrote.length).toBeGreaterThanOrEqual(6);
    expect(wrote.filter((l) => l.audience !== 'owner' || l.owner_user_id !== world.playerA.id)).toEqual([]);
    const read = async (person: Person) => (must(await person.db.from('events').select('id').in('id', wrote.map((l) => String(l.id)))) as Row[]).length;
    expect([await read(world.playerA), await read(world.gm), await read(world.playerB)]).toEqual([wrote.length, wrote.length, 0]);
  });
});

describe('5. rights', () => {
  it('no inner function is a person’s to call, and only the signed in read or move coins', () => {
    const open = ['ask_stored_coins', 'cancel_stored_coins', 'give_stored_coins', 'store_coins_in_town', 'stored_coins_for_gm', 'stored_coins_for_players', 'take_stored_coins'];
    const names = [
      ...open, 'town_coin_ask_opened', 'stored_coins_told', 'log_audience_town_deposits', 'log_audience_town_coin_asks', 'stored_rule', 'months_on', 'stored_free_at', 'coins_total', 'stored_fee', 'stored_get', 'stored_out',
      'coin_store_town', 'stored_there', 'store_guest', 'store_visit', 'stored_out_now', 'refuse_other_fee', 'begin_stored', 'move_stored', 'stored_ask_for',
    ];
    const list = names.map(quoted).join(', ');
    expect(sql(`select count(distinct p.proname)::int as found from pg_proc p where p.proname in (${list})`)).toEqual([{ found: names.length }]);
    const may = sql(
      `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
       where p.proname in (${list}) and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
    );
    expect(may).toEqual(open.map((name) => ({ name, role: 'authenticated' })));
  });

  it('nobody writes the two tables by hand, and another player and an outsider read no row of them', async () => {
    await setFee(TENTH);
    const deposit = (await store(60)).data!;
    const request = (await ask(40, { bit: 4 })).data!;
    for (const person of [world.playerA, world.gm, world.playerB]) {
      await person.db.from('town_deposits').update({ count_left: 1 }).eq('id', deposit);
      await person.db.from('town_coin_asks').update({ ended_by: 'cancelled', ended_seconds: 0 }).eq('id', request);
      expect((await person.db.from('town_deposits').insert({ campaign_id: here.campaignId, actor_id: here.wren, town_id: here.townId, coin: 'bit', count: 9, count_left: 9, stored_seconds: 0 })).error).not.toBeNull();
      expect((await person.db.from('town_coin_asks').insert({ campaign_id: here.campaignId, actor_id: here.ash, town_id: here.townId, coin: 'bit', count: 9, asked_seconds: 0 })).error).not.toBeNull();
    }
    expect([await stored(), await asks()]).toEqual([60, [{ id: request, ended_by: null }]]);
    for (const [person, count] of [[world.playerA, 1], [world.gm, 1], [world.playerB, 0], [world.outsider, 0]] as const) {
      expect(must(await person.db.from('town_deposits').select('id').eq('campaign_id', here.campaignId))).toHaveLength(count);
      expect(must(await person.db.from('town_coin_asks').select('id').eq('campaign_id', here.campaignId))).toHaveLength(count);
    }
  });

  it('another player and an outsider move nothing of Wren’s, and only the GM confirms', async () => {
    await setFee(TENTH);
    expect((await store(60)).error).toBeNull();
    const request = (await ask(40, { bit: 4 })).data!;
    for (const person of [world.playerB, world.outsider]) {
      const tried = [await store(1, undefined, here, here.wren, person), await take(1, undefined, here, here.wren, person), await ask(1, {}, undefined, here, here.wren, person), await cancel(request, person), await give(request, { bit: 4 }, person)];
      expect(tried.map((a) => a.error?.code)).toEqual(tried.map(() => '42501'));
    }
    expect((await give(request, { bit: 4 }, world.playerA)).error?.code).toBe('42501');
    expect((await world.playerA.db.rpc('store_coins_in_town', coinsAt(here, here.wren, 1))).error, 'a request without its mark').not.toBeNull();
    expect([await inPurse(), await stored()]).toEqual([{ bit: 40 }, 60]);
  });
});
