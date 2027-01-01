// #2266 (docs/specs/town.md, L8 and L9; supabase/migrations/20270102001790_town_2266_own_trades.sql): the Undo of a payment is
// the character's own when its command is marked so on the closed list, and everyone's as before when it is not. A local
// database only; every name is invented. The payment is made as a command's function makes it, under a built command's
// name, character.setHp, put on the list for this file only.
//   Purpose:
//   1. The Undo of an own trade tells the campaign that the clock moved and nothing more, and the player's own devices to
//      read their page again, once; no line it writes is everyone's, whoever undoes it.
//   2. The Undo of a payment that is no own trade still tells every device.
//   3. The mark goes with the Undo that fails: what comes after it in the same transaction is everyone's again.
//   4. A command is no own trade unless the list says so, and a purchase is one.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { encodeEventTag } from '../../src/core/eventTags.ts';
import { tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
const LISTED = 'character.setHp';
let world: World;
let purse: string;
let packId: string;

const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Row[];
const markOwn = (own: boolean) => sql(`update private.payment_commands set own_trade = ${own} where name = '${LISTED}' returning own_trade`);

/** Wren pays 3 herons and loses a hit point, in one action: the id of the payment's line. */
async function pay(): Promise<string> {
  const requestId = crypto.randomUUID();
  const headers = JSON.stringify({ 'x-grimoire-command': encodeEventTag({ type: LISTED, level: 'simple', requestId, part: 0 }) });
  runSql(sqlTarget(), `do $body$ begin
    perform set_config('request.headers', '${headers}', true);
    perform set_config('request.jwt.claims', '{"sub":"${world.playerA.id}","role":"authenticated"}', true);
    perform private.begin_coin_action('${LISTED}');
    perform private.pay_price('${purse}', '{"heron": 3}'::jsonb);
    update public.actors set hp_current = 6 where id = '${world.wrenId}';
    perform private.end_coin_action();
  end $body$`);
  return (must(await world.admin.from('events').select('id').eq('request_id', requestId).eq('target_table', 'purses').single()) as { id: string }).id;
}
const undo = async (person: Person, event: string) => (await tagged(person, 'event.undo', crypto.randomUUID()).rpc('undo_request', { event_id: event })).error;
type Tick = { user_id: string | null; tick: number; place_at: number; rest_at: number };
const ticks = async () => {
  const rows = must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', world.campaignId)) as Tick[];
  const all = rows.find((r) => r.user_id === null);
  const own = (person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;
  return { whole: [all?.place_at, all?.rest_at], playerA: own(world.playerA), playerB: own(world.playerB) };
};
const reversals = async (event: string) => {
  const [{ request_id }] = must(await world.admin.from('events').select('request_id').eq('reverts_event_id', event)) as [{ request_id: string }];
  return must(await world.admin.from('events').select('id, target_table, audience, owner_user_id').eq('request_id', request_id)) as Row[];
};

beforeAll(async () => {
  world = await buildWorld();
  purse = must(await world.admin.from('purses').select('id').eq('actor_id', world.wrenId).single()).id as string;
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Reed coins', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'rulesSet', pack_entry_id: 'rules', name: 'Reed coins', data: { id: 'rules', name: 'Reed coins', currency: [{ key: 'heron', valueInBase: 1 }] } }).select('id'));
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, created_by: world.gm.id, option_choices: {}, priority: 1 }).select('id'));
  sql(`insert into private.payment_commands (name) values ('${LISTED}') returning name`);
}, 300_000);
afterAll(async () => {
  sql(`delete from private.payment_commands where name = '${LISTED}' returning name`);
  await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);
beforeEach(async () => {
  must(await world.admin.from('purses').update({ coins: { heron: 10 } }).eq('id', purse).select('id'));
  must(await world.admin.from('actors').update({ hp_current: 7 }).eq('id', world.wrenId).select('id'));
});

describe('1. the Undo of an own trade', () => {
  it.each(['playerA', 'gm'] as const)('by %s, tells the clock and the player alone, and no line of it is everyone’s', async (who) => {
    markOwn(true);
    const event = await pay();
    const before = await ticks();
    expect(await undo(world[who], event)).toBeNull();
    const after = await ticks();
    expect(after.whole).toEqual(before.whole);
    expect([after.playerA, after.playerB]).toEqual([before.playerA + 1, before.playerB]);
    const lines = await reversals(event);
    // A row with no `actor_id` has no player to name, so its line is the GM's: no trade writes one (private.log_audience).
    expect(lines.map((l) => [l.target_table, l.audience, l.owner_user_id]).sort()).toEqual([['actors', 'gm', null], ['purses', 'owner', world.playerA.id]]);
    expect(must(await world.playerB.db.from('events').select('id').in('id', lines.map((l) => String(l.id))))).toEqual([]);
  });
});

describe('2. the Undo of another payment', () => {
  it('tells every device, and the line on the character is everyone’s', async () => {
    markOwn(false);
    const event = await pay();
    const before = await ticks();
    expect(await undo(world.playerA, event)).toBeNull();
    expect((await ticks()).whole[1]).toBeGreaterThan(Number(before.whole[1]));
    expect((await reversals(event)).map((l) => [l.target_table, l.audience]).sort()).toEqual([['actors', 'all'], ['purses', 'owner']]);
  });
});

describe('3. an Undo that is refused', () => {
  it('leaves no mark: a change after it in the same transaction tells every device', async () => {
    markOwn(true);
    const event = await pay();
    must(await world.admin.from('actors').update({ hp_current: 2 }).eq('id', world.wrenId).select('id'));
    const before = await ticks();
    runSql(sqlTarget(), `do $body$ begin
      perform set_config('request.jwt.claims', '{"sub":"${world.gm.id}","role":"authenticated"}', true);
      begin
        perform private.undo_payment('${event}', true);
        raise exception 'IT WENT THROUGH';
      exception when others then
        if sqlerrm not like 'That''s changed since.%' then raise; end if;
      end;
      if coalesce(current_setting('grimoire.own_trade', true), '') <> '' then raise exception 'THE MARK STAYED'; end if;
      update public.actors set hp_current = 3 where id = '${world.wrenId}';
    end $body$`);
    expect((await ticks()).whole[1]).toBeGreaterThan(Number(before.whole[1]));
  });
});

describe('4. the list', () => {
  it('marks a purchase, and no command that does not ask for it', () => {
    sql(`delete from private.payment_commands where name = '${LISTED}' returning name`);
    expect(sql(`insert into private.payment_commands (name) values ('${LISTED}') returning own_trade`)).toEqual([{ own_trade: false }]);
    expect(sql(`select own_trade from private.payment_commands where name = 'shop.buy'`)).toEqual([{ own_trade: true }]);
  });
});
