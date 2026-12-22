// Treasure given from a place to someone outside the party (#1732; migration
// 20261223100000_give_1732_outside_the_party.sql). The rules the GM meets through the app are the shared scenarios'
// (src/testing/scenarios/giveOutside.scenario.ts, run on this database by scenarios.test.ts). Here: what only the real
// database can answer. A local stack or the TEST project; invented names.
//   Purpose:
//   1. The leak, every table: after a gift, and after its Undo, no player reads the person's name or the thing's words in
//      any table of the campaign, and the database's own refusal of a player's call names neither. Nobody writes the
//      record directly.
//   2. Two GM devices at once: of two gifts, a gift and a send, or a gift and a destroy that want the same units, one goes
//      through and the other is refused with how many are left. A request sent twice at once gives once and answers the
//      same row.
//   3. A gift's shape is checked by the database: a count that is not a true one, a row named without a count, a coin the
//      setting lacks, too many rows, no name, no words, or another campaign's place is refused, and nothing is written.
//   4. A row an older device sent by its key alone has nothing left to give; a held thing counts wherever she appears.
//   5. A gift of two rows is undone whole by the toast's door and by the log's, to the same state, and its units can be
//      given again; a player's Undo of it is refused, in words that name neither the person nor the thing.
//   6. The table itself keeps coin for gifts alone: a coin row with no person is refused.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COPY_TABLES, HAND_TABLES, SKIP_TABLES } from '../../scripts/sandbox-copy-lib.mjs';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange, undoLatest } from '../../src/core/undo.ts';
import { giveFind } from '../../src/modules/expedition/findSend.ts';
import { destroyTreasure, giveOutside, type RowUnits, type SentRow } from '../../src/modules/expedition/hoardUnits.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
const MARROW = 'Old Marrow the ferryman';
let world: World;
let places = 0; // a campaign holds one place of a name
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
const run = async <I, T, O>(person: Person, command: Command<I, T, O>, input: I) => runCommand(registry, asDb(person), await userOf(person), command, input);
async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await run(person, command, input);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
  return done.value;
}
const goneAt = async (place: string) => must(await world.admin.from('place_units_gone').select('*').eq('place_id', place)) as Row[];
const freshPlace = async (campaign = world.campaignId) => must(await world.admin.from('places').insert({ campaign_id: campaign, name: `The Drowned Mill ${(places += 1)}` }).select('id').single()).id as string;
const arrows = (qty: number, key = '0:thing'): RowUnits => ({ key, qty, of: 12 });
const gift = (placeId: string, units: RowUnits[]) => ({ campaignId: world.campaignId, placeId, to: MARROW, units, name: 'Reed arrows' });
const sent = (placeId: string, rows: SentRow[], qty: number) => ({ campaignId: world.campaignId, to: world.wrenId, placeId, things: [{ name: 'Oat cakes', qty }], coins: {}, rows });
/** The function as a device calls it, with a request id of its own or one said (a retry). */
const rpc = (person: Person, args: Row, requestId: string = crypto.randomUUID()) =>
  (taggedDb(asDb(person), { type: 'find.giveOutside', level: 'simple', requestId }) as unknown as Person['db']).rpc('give_treasure_outside', { campaign: world.campaignId, to_whom: MARROW, units: [arrows(1)], thing_name: 'Reed arrows', ...args });

beforeAll(async () => {
  world = await buildWorld();
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('treasure given from a place to someone outside the party, in the database', () => {
  it('shows a player nothing of it in any table, and takes no direct write', async () => {
    const place = await freshPlace();
    const { id } = await ok(world.gm, giveOutside, gift(place, [arrows(5)]));
    /** Each table of the campaign where this person reads one of the words. */
    const found = async (person: Person) => {
      const hits: string[] = [];
      for (const table of [...COPY_TABLES, ...HAND_TABLES, ...SKIP_TABLES]) {
        const { data } = await person.db.from(table).select('*').limit(1000);
        if ([MARROW, 'Reed arrows', 'find.giveOutside'].some((word) => JSON.stringify(data ?? []).includes(word))) hits.push(table);
      }
      return hits.sort();
    };
    const check = async () => {
      // The sweep sweeps: the GM's finds the record and its line.
      expect(await found(world.gm)).toEqual(['events', 'place_units_gone']);
      for (const player of [world.playerA, world.playerB, world.outsider]) expect(await found(player)).toEqual([]);
    };
    await check();
    for (const person of [world.playerA, world.outsider]) {
      const refused = (await rpc(person, { the_place: place })).error;
      expect([refused?.code, refused?.message]).toEqual(['42501', "You don't have permission to do that."]);
    }
    for (const person of [world.gm, world.playerA, world.outsider]) {
      const row = { campaign_id: world.campaignId, place_id: place, row_key: '0:thing', qty: 1, name: 'Forged', given_to: 'Nobody' };
      expect((await person.db.from('place_units_gone').insert(row).select('id')).error?.code).toBe('42501');
      expect((await person.db.from('place_units_gone').update({ given_to: 'Nobody' }).eq('id', id).select('id')).error?.code).toBe('42501');
    }
    // Who has it never changes, not even for the app's own server.
    expect((await world.admin.from('place_units_gone').update({ given_to: 'Nobody' }).eq('id', id).select('id')).error?.message).toBe("That can't be changed.");
    expect(await undoLatest(registry, asDb(world.gm), await userOf(world.gm), world.campaignId, 'find.giveOutside', { table: 'place_units_gone', id })).toMatchObject({ kind: 'undone', result: { ok: true } });
    expect(await goneAt(place)).toMatchObject([{ id, given_to: MARROW, qty: 5, undone: true }]);
    await check();
  }, 60_000);

  it('gives the same units to one of two devices, and tells the other how many are left', async () => {
    const place = await freshPlace();
    const both = await Promise.all([run(world.gm, giveOutside, gift(place, [arrows(8)])), run(world.gm, giveOutside, gift(place, [arrows(8)]))]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(both.find((r) => !r.ok)).toMatchObject({ message: 'Only 4 left.' });

    const orSent = await Promise.all([run(world.gm, giveOutside, gift(place, [arrows(3)])), run(world.gm, giveFind, sent(place, [arrows(3)], 3))]);
    expect(orSent.filter((r) => r.ok)).toHaveLength(1);
    expect(orSent.find((r) => !r.ok)).toMatchObject({ message: 'Only 1 left.' });

    const orBurnt = await Promise.all([run(world.gm, giveOutside, gift(place, [arrows(1)])), run(world.gm, destroyTreasure, { campaignId: world.campaignId, placeId: place, units: arrows(1), name: 'Reed arrows' })]);
    expect(orBurnt.filter((r) => r.ok)).toHaveLength(1);
    expect(orBurnt.find((r) => !r.ok)).toMatchObject({ message: 'None left. It was given or destroyed already.' });

    const other = await freshPlace();
    const request = crypto.randomUUID();
    const args = { the_place: other, units: [arrows(12), arrows(12, '3:thing')] };
    const twice = await Promise.all([rpc(world.gm, args, request), rpc(world.gm, args, request)]);
    expect(twice.map((r) => r.error)).toEqual([null, null]);
    expect((twice[0]!.data as Row).id).toBe((twice[1]!.data as Row).id);
    expect((twice[0]!.data as Row).row_key).toBe('0:thing');
    expect((await goneAt(other)).map((g) => g.row_key).sort()).toEqual(['0:thing', '3:thing']);
  });

  it('refuses a gift that is not a true one, and writes nothing', async () => {
    const place = await freshPlace();
    const elsewhere = await freshPlace(world.otherCampaignId);
    const bad: Row[] = [
      ...[[arrows(0)], [arrows(13)], [arrows(1), arrows(2)], [{ ...arrows(1), qty: '1' }], [{ ...arrows(1), qty: 1.5 }], ['0:thing'], [null], [{ key: '0:coin', qty: 1, of: 2 }], [{ key: '0:coin', coin: 'moon', qty: 1, of: 2 }], [arrows(1), arrows(1, 'the arrows')]].map((units) => ({ units })),
      { units: [] }, { units: null }, { units: {} }, { units: Array.from({ length: 101 }, (_, i) => arrows(1, `${i}:thing`)) },
      { to_whom: null }, { to_whom: ' \t ' }, { to_whom: 'M'.repeat(101) }, { thing_name: '  ' }, { thing_name: 'R'.repeat(201) }, { the_place: elsewhere }, { the_place: null },
    ];
    for (const args of bad) expect((await rpc(world.gm, { the_place: place, ...args })).error?.code, JSON.stringify(args).slice(0, 120)).toBe('22023');
    expect([await goneAt(place), await goneAt(elsewhere)]).toEqual([[], []]);
    // Letters outside the plain alphabet count as one each.
    const name = 'é'.repeat(100);
    expect((await rpc(world.gm, { the_place: place, to_whom: ` ${name} ` })).error).toBeNull();
    expect(await goneAt(place)).toMatchObject([{ given_to: name }]);
  });

  it('has nothing to give of a row sent by its key alone, and counts a held thing wherever she appears', async () => {
    const [here, there] = [await freshPlace(), await freshPlace()];
    await ok(world.gm, giveFind, sent(here, ['0:thing'], 12));
    expect(await run(world.gm, giveOutside, gift(here, [arrows(1)]))).toMatchObject({ ok: false, message: 'None left. It was given or destroyed already.' });
    await ok(world.gm, giveOutside, gift(there, [arrows(1)]));
    expect(await run(world.gm, giveFind, sent(there, ['0:thing'], 12))).toMatchObject({ ok: false, message: 'None left. It was given or destroyed already.' });
    const oil = 'held:mother-sedge:oil-flask';
    await ok(world.gm, giveOutside, gift(here, [arrows(5, oil)]));
    expect(await run(world.gm, giveOutside, gift(there, [arrows(8, oil)]))).toMatchObject({ ok: false, message: 'Only 7 left.' });
  });

  it('undoes a gift by both doors to the same state, for the GM alone', async () => {
    const place = await freshPlace();
    const units = [arrows(12), arrows(4, '3:thing')];
    const lineOf = async (id: string) => must(await world.admin.from('events').select('id').eq('target_table', 'place_units_gone').eq('target_id', id).eq('type', 'find.giveOutside').single()).id as string;
    const state = async () => (await goneAt(place)).map((g) => [g.row_key, g.qty, g.given_to, g.undone]).sort();
    const undone = [['0:thing', 12, MARROW, true], ['3:thing', 4, MARROW, true]];

    const toast = await ok(world.gm, giveOutside, gift(place, units));
    const line = { campaignId: world.campaignId, eventId: await lineOf(toast.id), authorUserId: world.gm.id };
    const refused = await run(world.playerA, undoChange, line);
    expect(refused.ok).toBe(false);
    expect(JSON.stringify(refused)).not.toMatch(/Marrow|Reed arrows/);
    expect((await state()).map((g) => g[3])).toEqual([false, false]);
    expect(await undoLatest(registry, asDb(world.gm), await userOf(world.gm), world.campaignId, 'find.giveOutside', { table: 'place_units_gone', id: toast.id })).toMatchObject({ kind: 'undone', result: { ok: true } });
    expect(await state()).toEqual(undone);

    const log = await ok(world.gm, giveOutside, gift(place, units));
    await ok(world.gm, undoChange, { campaignId: world.campaignId, eventId: await lineOf(log.id), authorUserId: world.gm.id });
    expect(await state()).toEqual([undone[0], undone[0], undone[1], undone[1]]);
    // Every unit is there to give again.
    await ok(world.gm, giveFind, sent(place, [arrows(12)], 12));
  });

  it('keeps coin for gifts alone', async () => {
    const place = await freshPlace();
    const row = { campaign_id: world.campaignId, place_id: place, qty: 1, name: '34 herons' };
    for (const coin of [{ row_key: '0:coin' }, { row_key: '0:coin', coin: 'heron' }, { row_key: 'held:sedge:purse', coin: 'heron' }]) {
      expect((await world.admin.from('place_units_gone').insert({ ...row, ...coin }).select('id')).error?.code, JSON.stringify(coin)).toBe('23514');
    }
    must(await world.admin.from('place_units_gone').insert({ ...row, row_key: '0:coin', coin: 'heron', given_to: MARROW }).select('id'));
  });
});
