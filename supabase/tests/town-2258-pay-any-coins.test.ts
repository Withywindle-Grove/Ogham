// #2258 (docs/specs/town.md, TWN8; twn-34; supabase/migrations/20270102001700_town_2258_pay_any_coins.sql): a price is
// paid with any coins, with change, and its Undo puts back coins and the other rows of the action together. A local
// database only; invented names and coins. No command pays yet, so the tests call private.pay_price as a later command's
// function will (`pay` below), under a built command's name, character.setHp, put on the closed list for this file only.
//   Purpose:
//   1. The price's own coins go first, then smaller ones, then larger ones, and the change comes back in the fewest
//      coins; the purse's worth falls by the price exactly. A price of 0 changes nothing.
//   2. Too little coin is refused with the sum that is missing, and nothing changes.
//   3. A coin the setting doesn't name is never taken for another coin and stays; a price in it is paid in it alone.
//   4. A coin's worth comes from the top rules set that names one; a key listed twice is read the first time; change
//      that no coin makes is refused, and nothing changes; change never passes the most a purse holds of a coin.
//   5. Two payments at once on the last coins: one pays, one is refused. The same request twice pays once.
//   6. Undo puts back the same coins and the other row, from either line, for the player and for the GM, once.
//   7. It is refused whole when the other row changed since, when it can't be put back, when the purse changed, when the
//      character is no longer the player's, and when a line was added to the action from outside the payment.
//   8. A command off the list is refused as before; another player and an outsider can't undo a payment; an Undo of a
//      payment can't be undone.
//   9. No one signed in may call the payment or read the list.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { encodeEventTag } from '../../src/core/eventTags.ts';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSqlLater } from './sqlHold.mjs';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Coins = Record<string, number>;
const LISTED = 'character.setHp';
const UNLISTED = 'purse.spend';
const CHANGED = "That's changed since. Undo the later change first.";
const NOT_ALLOWED = "You don't have permission to do that.";

let world: World;
let purse: string;
let upperPack: string;
const packs: string[] = [];

const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Record<string, unknown>[];
const setCoins = async (coins: Coins) => must(await world.admin.from('purses').update({ coins }).eq('id', purse).select('id'));
const coinsNow = async () => must(await world.admin.from('purses').select('coins').eq('id', purse).single()).coins as Coins;
const wren = async () => must(await world.admin.from('actors').select('hp_current, owner_user_id').eq('id', world.wrenId).single()) as { hp_current: number; owner_user_id: string };
const linesOf = async (requestId: string) =>
  must(await world.admin.from('events').select('id, target_table, type').eq('request_id', requestId)) as { id: string; target_table: string; type: string }[];

/** The SQL of one payment, as a command's function makes it: the line's name, the payment, then the command's own rows. */
function paySql(price: unknown, { person = world.playerA, type = LISTED, requestId = crypto.randomUUID() as string, also = '' } = {}) {
  const headers = JSON.stringify({ 'x-grimoire-command': encodeEventTag({ type, level: 'simple', requestId, part: 0 }) });
  return `do $body$ declare paid boolean; begin
    perform set_config('request.headers', '${headers}', true);
    perform set_config('request.jwt.claims', '{"sub":"${person.id}","role":"authenticated"}', true);
    -- The payment and the other rows in one block, so one transaction id writes them all (private.undo_payment).
    begin
      perform private.begin_coin_action('${type}');
      paid := private.pay_price('${purse}', '${JSON.stringify(price)}'::jsonb);
      if paid then ${also || 'null;'} end if;
      perform private.end_coin_action();
    exception when others then
      declare more text; begin
        get stacked diagnostics more = pg_exception_detail;
        raise exception 'REFUSED<%>', encode(convert_to(jsonb_build_object('code', sqlstate, 'message', sqlerrm, 'detail', more)::text, 'UTF8'), 'hex');
      end;
    end;
    if not paid then raise exception 'REPEATED'; end if;
  end $body$`;
}
/** Runs a payment: 'paid', 'repeated', or how it was refused. */
async function outcome(run: () => unknown): Promise<'paid' | 'repeated' | { code: string; message: string; detail: string }> {
  try {
    await run();
    return 'paid';
  } catch (error) {
    const said = String(error);
    const refused = /REFUSED<([0-9a-f]+)>/.exec(said)?.[1];
    if (refused) return JSON.parse(new TextDecoder().decode(Uint8Array.from(refused.match(/../g)!, (h) => parseInt(h, 16))));
    if (said.includes('REPEATED')) return 'repeated';
    throw error;
  }
}
const pay = (price: unknown, options: Parameters<typeof paySql>[1] = {}) => outcome(() => runSql(sqlTarget(), paySql(price, options)));
/** A payment whose command also changes Wren's hit points, from 7 to 6. */
const payAndHurt = async (options: Parameters<typeof paySql>[1] = {}) => {
  const requestId = crypto.randomUUID() as string;
  expect(await pay({ heron: 3 }, { requestId, also: `update public.actors set hp_current = 6 where id = '${world.wrenId}';`, ...options })).toBe('paid');
  const lines = await linesOf(requestId);
  expect(lines.map((l) => l.target_table).sort()).toEqual(['actors', 'purses']);
  return { requestId, purseLine: lines.find((l) => l.target_table === 'purses')!.id, otherLine: lines.find((l) => l.target_table === 'actors')!.id };
};
const undo = async (person: Person, event: string) => (await tagged(person, 'event.undo', crypto.randomUUID()).rpc('undo_request', { event_id: event })).error;

async function addRules(name: string, currency: unknown[], priority: number): Promise<string> {
  const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name, version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  packs.push(pack);
  must(await world.admin.from('library_entries').insert({ pack_id: pack, kind: 'rulesSet', pack_entry_id: 'rules', name, data: { id: 'rules', name, currency } }).select('id'));
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, created_by: world.gm.id, option_choices: {}, priority }).select('id'));
  return pack;
}
const setCurrency = async (currency: unknown[]) => must(await world.admin.from('library_entries').update({ data: { id: 'rules', name: 'Upper', currency } }).eq('pack_id', upperPack).select('id'));

beforeAll(async () => {
  world = await buildWorld();
  purse = must(await world.admin.from('purses').select('id').eq('actor_id', world.wrenId).single()).id as string;
  // Under the upper pack's rules once it names coins (4); until then these are the setting's.
  await addRules('Reed coins', [
    { key: 'bit', valueInBase: 1 },
    { key: 'crown', valueInBase: 1000 },
    { key: 'heron', valueInBase: 100 },
    { key: 'wing', valueInBase: 10 },
  ], 1);
  upperPack = await addRules('Upper', [], 2);
  sql(`insert into private.payment_commands (name) values ('${LISTED}') returning name`);
}, 300_000);
afterAll(async () => {
  sql(`delete from private.payment_commands where name = '${LISTED}' returning name`);
  await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId);
  await world.admin.from('packs').delete().in('id', packs);
  await tearDownWorld(world);
}, 60_000);
beforeEach(async () => {
  await setCoins({ heron: 10 });
  must(await world.admin.from('actors').update({ hp_current: 7, owner_user_id: world.playerA.id }).eq('id', world.wrenId).select('id'));
});

describe('1. which coins pay, and the change', () => {
  it.each<[string, Coins, Coins, Coins]>([
    ['an exact purse is emptied', { heron: 3 }, { heron: 3 }, {}],
    ["the price's own coin goes before smaller and larger ones", { crown: 1, heron: 5, wing: 90 }, { heron: 5 }, { crown: 1, wing: 90 }],
    ['then smaller coins, before a larger one', { crown: 1, heron: 5, wing: 90 }, { heron: 13 }, { crown: 1, wing: 10 }],
    ['the dearest of the smaller coins first', { wing: 5, bit: 200 }, { heron: 1 }, { bit: 150 }],
    ['then a larger coin, with change', { crown: 2, heron: 1 }, { heron: 3 }, { crown: 1, heron: 8 }],
    ['the change in the fewest coins, in every size', { crown: 1 }, { bit: 1 }, { heron: 9, wing: 9, bit: 9 }],
    ['smaller coins that fall short are topped up by a larger one', { crown: 1, wing: 4 }, { heron: 1 }, { heron: 9, wing: 4 }],
    ['a price in two coins', { crown: 1, bit: 5 }, { heron: 2, bit: 5 }, { heron: 8 }],
    ['a price in two coins, its small part from a larger coin', { heron: 2 }, { heron: 1, wing: 4 }, { wing: 6 }],
    ['a price of 0', { heron: 10 }, { heron: 0 }, { heron: 10 }],
    ['a price of no coins', { heron: 10 }, {}, { heron: 10 }],
  ])('%s', async (_, held, price, after) => {
    await setCoins(held);
    expect(await pay(price)).toBe('paid');
    expect(await coinsNow()).toEqual(after);
  });

  it('writes one line for the purse, and none for a price of 0', async () => {
    const [some, none] = [crypto.randomUUID(), crypto.randomUUID()];
    await pay({ wing: 5 }, { requestId: some });
    await pay({ heron: 0 }, { requestId: none });
    expect(await linesOf(some)).toMatchObject([{ target_table: 'purses', type: LISTED }]);
    expect(await linesOf(none)).toEqual([]);
  });

  it('a price that is not whole numbers of coins is refused', async () => {
    for (const price of [null, 3, { heron: -1 }, { heron: 1.5 }, { heron: '2' }]) {
      expect(await pay(price), JSON.stringify(price)).toMatchObject({ code: '22023' });
    }
    expect(await coinsNow()).toEqual({ heron: 10 });
  });
});

describe('2. too little coin', () => {
  it.each<[string, Coins, Coins, Coins, string]>([
    ['an empty purse', {}, { heron: 3 }, { heron: 3 }, '3 heron'],
    ['every coin counted', { heron: 2, wing: 5 }, { heron: 13 }, { heron: 10, wing: 5 }, '10 heron, 5 wing'],
    ["never named in a coin larger than the price's", {}, { heron: 25 }, { heron: 25 }, '25 heron'],
  ])('is refused with what is missing: %s', async (_, held, price, missing, words) => {
    await setCoins(held);
    const refused = (await pay(price)) as { code: string; message: string; detail: string };
    expect([refused.code, refused.message]).toEqual(['GR425', `Wren of the Lantern Wardens needs ${words} more.`]);
    expect(JSON.parse(refused.detail)).toEqual({ name: 'Wren of the Lantern Wardens', missing });
    expect(await coinsNow()).toEqual(held);
  });
});

describe('3. a coin the setting does not name', () => {
  it('stays in the purse, and is not counted', async () => {
    await setCoins({ shell: 50, crown: 1 });
    expect(await pay({ heron: 1 })).toBe('paid');
    expect(await coinsNow()).toEqual({ shell: 50, heron: 9 });
    await setCoins({ shell: 50 });
    expect(await pay({ heron: 1 })).toMatchObject({ code: 'GR425' });
    expect(await coinsNow()).toEqual({ shell: 50 });
  });

  it('pays a price in that coin, and nothing else does', async () => {
    await setCoins({ shell: 5, crown: 1 });
    expect(await pay({ shell: 3 })).toBe('paid');
    expect(await coinsNow()).toEqual({ shell: 2, crown: 1 });
    const refused = (await pay({ shell: 3 })) as { detail: string };
    expect(JSON.parse(refused.detail)).toMatchObject({ missing: { shell: 1 } });
    expect(await coinsNow()).toEqual({ shell: 2, crown: 1 });
  });
});

describe('4. the worth, and change that can not be given', () => {
  it('comes from the top rules set that names a coin, a key listed twice read the first time', async () => {
    await setCurrency([{ key: 'heron', valueInBase: 20 }, { key: 'heron', valueInBase: 7 }, { key: 'wing', valueInBase: 1 }, { key: 'odd', valueInBase: 0 }]);
    try {
      expect(await pay({ wing: 5 })).toBe('paid');
      expect(await coinsNow()).toEqual({ heron: 9, wing: 15 });
    } finally {
      await setCurrency([]);
    }
  });

  it('refuses when no coins make the change', async () => {
    await setCurrency([{ key: 'heron', valueInBase: 5 }, { key: 'wing', valueInBase: 3 }]);
    try {
      expect(await pay({ wing: 1 })).toMatchObject({ message: 'No coins make the change for that. Pay with other coins.' });
      expect(await coinsNow()).toEqual({ heron: 10 });
    } finally {
      await setCurrency([]);
    }
  });

  it('takes a coin the purse is full of before a dearer one, so change never passes the most it holds', async () => {
    await setCoins({ crown: 1, heron: 999_999_999 });
    expect(await pay({ bit: 1 })).toBe('paid');
    expect(await coinsNow()).toEqual({ crown: 1, heron: 999_999_998, wing: 9, bit: 9 });
  });
});

describe('5. at once, and twice', () => {
  it('two payments on the last coins: one pays, one is refused', async () => {
    await setCoins({ heron: 3 });
    const { ended } = await holdWhile(`perform 1 from public.purses where id = '${purse}' for update;`);
    const both = [0, 1].map(() => outcome(() => runSqlLater(sqlTarget(), paySql({ heron: 3 }))));
    const answers = await Promise.all(both);
    await ended;
    expect(answers.filter((a) => a === 'paid')).toHaveLength(1);
    expect(answers.find((a) => a !== 'paid')).toMatchObject({ code: 'GR425' });
    expect(await coinsNow()).toEqual({});
  }, 60_000);

  it('the same request pays once, again later or at the same moment', async () => {
    const later = crypto.randomUUID();
    expect([await pay({ heron: 3 }, { requestId: later }), await pay({ heron: 3 }, { requestId: later })]).toEqual(['paid', 'repeated']);
    expect(await coinsNow()).toEqual({ heron: 7 });
    const same = crypto.randomUUID();
    const { ended } = await holdWhile(`perform 1 from public.purses where id = '${purse}' for update;`);
    const answers = await Promise.all([0, 1].map(() => outcome(() => runSqlLater(sqlTarget(), paySql({ heron: 3 }, { requestId: same })))));
    await ended;
    expect(answers.sort()).toEqual(['paid', 'repeated']);
    expect(await coinsNow()).toEqual({ heron: 4 });
  }, 60_000);
});

describe('6. Undo', () => {
  it.each(['purseLine', 'otherLine'] as const)('by the player, from the %s, puts back the same coins and the other row, once', async (picked) => {
    await setCoins({ crown: 1, wing: 4 });
    const paid = await payAndHurt();
    expect(await coinsNow()).toEqual({ heron: 7, wing: 4 });
    expect(await undo(world.playerA, paid[picked])).toBeNull();
    expect([await coinsNow(), (await wren()).hp_current]).toEqual([{ crown: 1, wing: 4 }, 7]);
    expect((await undo(world.playerA, paid[picked]))?.message).toBe('That was already undone.');
    expect(await coinsNow()).toEqual({ crown: 1, wing: 4 });
  });

  it("by the GM, of a player's payment", async () => {
    const paid = await payAndHurt();
    expect(await undo(world.gm, paid.otherLine)).toBeNull();
    expect([await coinsNow(), (await wren()).hp_current]).toEqual([{ heron: 10 }, 7]);
  });
});

describe('7. refused whole', () => {
  it('once the other row changed since, for the player and the GM', async () => {
    const paid = await payAndHurt();
    must(await world.admin.from('actors').update({ hp_current: 2 }).eq('id', world.wrenId).select('id'));
    for (const person of [world.playerA, world.gm]) expect((await undo(person, paid.purseLine))?.message).toBe(CHANGED);
    expect([await coinsNow(), (await wren()).hp_current]).toEqual([{ heron: 7 }, 2]);
  });

  it('once the purse changed since', async () => {
    const paid = await payAndHurt();
    expect(await pay({ heron: 1 })).toBe('paid');
    expect((await undo(world.playerA, paid.otherLine))?.message).toBe(CHANGED);
    expect([await coinsNow(), (await wren()).hp_current]).toEqual([{ heron: 6 }, 6]);
  });

  it('when the action made a row that no Undo takes back', async () => {
    const requestId = crypto.randomUUID();
    const also = `insert into public.inventory_lines (campaign_id, actor_id, name, category, how_got) values ('${world.campaignId}', '${world.wrenId}', 'Fen rope', 'gear', 'found');`;
    expect(await pay({ heron: 3 }, { requestId, also })).toBe('paid');
    const line = (await linesOf(requestId)).find((l) => l.target_table === 'purses')!.id;
    for (const person of [world.playerA, world.gm]) expect((await undo(person, line))?.message).toBe("Making or deleting things can't be undone.");
    expect(await coinsNow()).toEqual({ heron: 7 });
  });

  it("for a player whose character is another player's since; the GM still can", async () => {
    const paid = await payAndHurt();
    must(await world.admin.from('actors').update({ owner_user_id: world.playerB.id }).eq('id', world.wrenId).select('id'));
    expect(await undo(world.playerA, paid.purseLine)).not.toBeNull();
    expect(await coinsNow()).toEqual({ heron: 7 });
    expect(await undo(world.gm, paid.purseLine)).toBeNull();
    expect(await coinsNow()).toEqual({ heron: 10 });
  });

  it("for a player, when a change was added to the action under the payment's request id", async () => {
    const paid = await payAndHurt();
    const added = await tagged(world.playerA, LISTED, paid.requestId).from('actors').update({ hp_current: 5 }).eq('id', world.wrenId).select('id');
    expect(added.error).toBeNull();
    expect(await linesOf(paid.requestId)).toHaveLength(3);
    expect((await undo(world.playerA, paid.purseLine))?.message).toBe("That can't be undone.");
    expect([await coinsNow(), (await wren()).hp_current]).toEqual([{ heron: 7 }, 5]);
  });
});

describe('8. who, and which commands', () => {
  it('a command off the list is refused as before, whole', async () => {
    const paid = await payAndHurt({ type: UNLISTED });
    expect(await undo(world.gm, paid.purseLine)).toMatchObject({ code: '42501', message: NOT_ALLOWED });
    expect(await undo(world.gm, paid.otherLine)).toMatchObject({ code: '42501', message: NOT_ALLOWED });
    expect(await undo(world.playerA, paid.purseLine)).toMatchObject({ code: '42501' });
    expect([await coinsNow(), (await wren()).hp_current]).toEqual([{ heron: 7 }, 6]);
  });

  it("another player and an outsider can't undo a payment", async () => {
    const paid = await payAndHurt();
    for (const person of [world.playerB, world.outsider]) {
      for (const line of [paid.purseLine, paid.otherLine]) expect(await undo(person, line)).toMatchObject({ code: '42501', message: NOT_ALLOWED });
    }
    expect([await coinsNow(), (await wren()).hp_current]).toEqual([{ heron: 7 }, 6]);
  });

  it("an Undo of a payment can't be undone, by the player or the GM", async () => {
    const paid = await payAndHurt();
    expect(await undo(world.playerA, paid.purseLine)).toBeNull();
    const back = must(await world.admin.from('events').select('id').in('reverts_event_id', [paid.purseLine, paid.otherLine])) as { id: string }[];
    expect(back).toHaveLength(2);
    for (const { id } of back) {
      for (const person of [world.playerA, world.gm]) expect((await undo(person, id))?.message).toBe("An Undo of a payment can't be undone. Pay again instead.");
    }
    expect([await coinsNow(), (await wren()).hp_current]).toEqual([{ heron: 10 }, 7]);
  });
});

describe('9. the doors', () => {
  it('no one signed in may call the payment, call its Undo past the check, or read the list', () => {
    const [row] = sql(`select count(*)::int as open from unnest(array['anon', 'authenticated']) r
      where has_function_privilege(r, 'private.pay_price(uuid, jsonb)', 'execute')
        or has_function_privilege(r, 'private.campaign_coin_worths(uuid)', 'execute')
        or has_function_privilege(r, 'private.undo_payment(uuid, boolean)', 'execute')
        or has_table_privilege(r, 'private.payment_commands', 'select, insert, update, delete')`);
    expect(row).toEqual({ open: 0 });
  });
});
