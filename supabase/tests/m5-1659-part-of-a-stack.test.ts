// M5 of the Scene build (#1659; migration 20261226021544_m5_1659_part_of_a_stack.sql): part of a stack found, and Destroy
// at a place. The rules the GM meets through the app are the shared scenarios'
// (src/testing/scenarios/partOfAStack.scenario.ts, run on this database by scenarios.test.ts). Here: what only the real
// database can answer. A local stack or the TEST project; invented names.
//   Purpose:
//   1. Nobody writes the record of units destroyed directly, a player reads none of it, and the functions' inner parts
//      can't be called by a signed-in person.
//   2. Two GM devices giving the same units at once: one goes through, the other is refused with how many are left. The
//      same for a give and a destroy at once. A request sent twice at once gives once and answers the same line.
//   3. A row's shape is checked by the database: a count of 0, more than the row has, the same row twice, a coin the
//      setting lacks, or a text where a number goes is refused, and nothing is written.
//   4. Send all of a large hoard (60 rows) is one change: its record names every row and its units, past the 500
//      characters a reason may hold; the GM's Undo takes all of it back.
//   5. A row kept by its key alone (an older device) still sends and still counts as all of it, at that place only; a
//      held thing counts wherever it was sent from.
//   6. The GM undoes a destroy by the toast's door and by the log's; a player's Undo of it is refused, and so is an Undo
//      of the Undo.
//   7. A player gives part of a stack they carry to an animal companion, and the rest stays (built before; kept).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange, undoLatest } from '../../src/core/undo.ts';
import { giveFind, undoFind } from '../../src/modules/expedition/findSend.ts';
import { destroyTreasure, type RowUnits, type SentRow } from '../../src/modules/expedition/hoardUnits.ts';
import { moveItem } from '../../src/modules/inventory/inventory.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let mule = '';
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
const stored = async (table: string, match: Row = {}) => must(await world.admin.from(table).select('*').match({ campaign_id: world.campaignId, ...match })) as Row[];
const freshPlace = async () => must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: `The Drowned Mill ${(places += 1)}` }).select('id').single()).id as string;
const arrows = (qty: number, key = '0:thing'): RowUnits => ({ key, qty, of: 12 });
const give = (placeId: string, rows: SentRow[], qty: number, to = world.wrenId, name = 'Reed arrows') => ({ campaignId: world.campaignId, to, placeId, things: [{ name, qty }], coins: {}, rows });
/** The function as a device calls it, with a request id of its own or one said (a retry). */
const rpc = (person: Person, args: Row, requestId: string = crypto.randomUUID()) =>
  (taggedDb(asDb(person), { type: 'find.give', level: 'simple', requestId }) as unknown as Person['db']).rpc('give_find', { campaign: world.campaignId, to_actor: world.wrenId, things: [{ name: 'Reed arrows', qty: 1 }], coins: {}, ...args });
const gmLines = (placeId: string) => stored('events', { type: 'find.give', target_table: 'places', target_id: placeId });

beforeAll(async () => {
  world = await buildWorld();
  mule = must(
    await world.admin.from('actors').insert({ campaign_id: world.campaignId, kind: 'animal', name: 'Thistledown the mule', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', created_by: world.gm.id }).select('id').single(),
  ).id as string;
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('part of a stack found, and Destroy at a place, in the database', () => {
  it('takes no direct write from anyone, shows a player nothing, and keeps its inner functions to itself', async () => {
    const place = await freshPlace();
    const { id } = await ok(world.gm, destroyTreasure, { campaignId: world.campaignId, placeId: place, units: arrows(2), name: 'Reed arrows' });
    for (const person of [world.gm, world.playerA, world.outsider]) {
      const row = { campaign_id: world.campaignId, place_id: place, row_key: '0:thing', qty: 1, name: 'Forged' };
      expect((await person.db.from('place_units_gone').insert(row).select('id')).error?.code).toBe('42501');
      expect((await person.db.from('place_units_gone').update({ undone: true }).eq('id', id).select('id')).error?.code).toBe('42501');
      expect((await person.db.from('place_units_gone').delete().eq('id', id).select('id')).error?.code).toBe('42501');
      for (const inner of ['check_units_left', 'lock_treasure', 'is_row_units']) expect((await person.db.rpc(inner, {})).error, inner).not.toBeNull();
    }
    for (const player of [world.playerA, world.playerB, world.outsider]) expect(must(await player.db.from('place_units_gone').select('id, qty, name'))).toEqual([]);
    expect(await stored('place_units_gone', { id })).toMatchObject([{ qty: 2, undone: false }]);
  });

  it('gives the same units to one of two devices, and tells the other how many are left', async () => {
    const place = await freshPlace();
    const both = await Promise.all([run(world.gm, giveFind, give(place, [arrows(8)], 8)), run(world.gm, giveFind, give(place, [arrows(8)], 8, world.ashId))]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(both.find((r) => !r.ok)).toMatchObject({ message: 'Only 4 left.' });

    const burnt = { campaignId: world.campaignId, placeId: place, units: arrows(4), name: 'Reed arrows' };
    const last = await Promise.all([run(world.gm, giveFind, give(place, [arrows(4)], 4)), run(world.gm, destroyTreasure, burnt)]);
    expect(last.filter((r) => r.ok)).toHaveLength(1);
    expect(last.find((r) => !r.ok)).toMatchObject({ message: 'None left. It was given or destroyed already.' });

    const other = await freshPlace();
    const request = crypto.randomUUID();
    const args = { place: other, rows: [arrows(12)], things: [{ name: 'Reed arrows', qty: 12 }] };
    const twice = await Promise.all([rpc(world.gm, args, request), rpc(world.gm, args, request)]);
    expect(twice.map((r) => r.error)).toEqual([null, null]);
    expect(twice[0]!.data).toBe(twice[1]!.data);
    expect(await gmLines(other)).toHaveLength(1);
  });

  it('refuses a row that is not a true count', async () => {
    const place = await freshPlace();
    const rows: unknown[][] = [
      [arrows(0)], [arrows(13)], [arrows(1), arrows(2)], [{ ...arrows(1), qty: '1' }], [{ ...arrows(1), qty: 1.5 }], [{ key: '0:thing', qty: 1 }], [{ key: '0:thing', qty: 1, of: null }],
      [{ key: '0:coin', qty: 1, of: 2 }], [{ key: '0:coin', coin: 'moon', qty: 1, of: 2 }], [{ ...arrows(1), key: 'the arrows' }], [null], [7],
    ];
    for (const bad of rows) expect((await rpc(world.gm, { place, rows: bad })).error?.code, JSON.stringify(bad)).toBe('22023');
    expect(await gmLines(place)).toEqual([]);
    for (const units of [arrows(0), arrows(13), { key: '0:coin', qty: 1, of: 2 }]) {
      expect((await run(world.gm, destroyTreasure, { campaignId: world.campaignId, placeId: place, units, name: 'Reed arrows' })).ok).toBe(false);
    }
    expect(await stored('place_units_gone', { place_id: place })).toEqual([]);
  });

  it('sends all of a large hoard as one change, with one Undo', async () => {
    const place = await freshPlace();
    const all = Array.from({ length: 60 }, (_, i) => arrows(12, `${1000 + i}:thing`));
    const before = (await stored('inventory_lines', { actor_id: world.ashId })).length;
    const { eventId } = await ok(world.gm, giveFind, { ...give(place, all, 12, world.ashId), things: all.map((_, i) => ({ name: `Reed bundle ${i}`, qty: 12 })) });
    const [line] = await gmLines(place);
    expect((line!.after as { units: RowUnits[] }).units).toEqual(all);
    expect((line!.after as { rows: string[] }).rows).toEqual(all.map((u) => u.key));
    expect(String(line!.reason).length).toBeLessThanOrEqual(500);
    expect((await stored('inventory_lines', { actor_id: world.ashId })).length).toBe(before + 60);
    await ok(world.gm, undoFind, { campaignId: world.campaignId, eventId });
    expect((await stored('inventory_lines', { actor_id: world.ashId })).length).toBe(before);
    await ok(world.gm, giveFind, give(place, [all[0]!], 12));
  });

  it('counts a row named by its key alone as all of it, and a held thing wherever it was sent from', async () => {
    const [here, there] = [await freshPlace(), await freshPlace()];
    await ok(world.gm, giveFind, give(here, ['0:thing'], 12));
    expect(await run(world.gm, giveFind, give(here, [arrows(1)], 1))).toMatchObject({ ok: false, message: 'None left. It was given or destroyed already.' });
    await ok(world.gm, giveFind, give(there, [arrows(1)], 1));
    expect(await run(world.gm, giveFind, give(there, ['0:thing'], 12))).toMatchObject({ ok: false, message: 'None left. It was given or destroyed already.' });
    const oil = 'held:mother-sedge:oil-flask';
    await ok(world.gm, giveFind, give(here, [arrows(5, oil)], 5));
    expect(await run(world.gm, giveFind, give(there, [arrows(8, oil)], 8))).toMatchObject({ ok: false, message: 'Only 7 left.' });
  });

  it('undoes a destroy by both doors, and never brings it back', async () => {
    const place = await freshPlace();
    const burn = () => ok(world.gm, destroyTreasure, { campaignId: world.campaignId, placeId: place, units: arrows(12), name: 'Reed arrows' });
    const lineOf = async (id: string) => String((await stored('events', { target_table: 'place_units_gone', target_id: id, type: 'find.destroy' }))[0]!.id);
    const toast = await burn();
    expect((await run(world.playerA, undoChange, { campaignId: world.campaignId, eventId: await lineOf(toast.id), authorUserId: world.gm.id })).ok).toBe(false);
    const gm = await userOf(world.gm);
    expect(await undoLatest(registry, asDb(world.gm), gm, world.campaignId, 'find.destroy', { table: 'place_units_gone', id: toast.id })).toMatchObject({ kind: 'undone', result: { ok: true } });
    expect(await stored('place_units_gone', { id: toast.id })).toMatchObject([{ undone: true }]);
    const log = await burn();
    await ok(world.gm, undoChange, { campaignId: world.campaignId, eventId: await lineOf(log.id), authorUserId: world.gm.id });
    expect(await stored('place_units_gone', { id: log.id })).toMatchObject([{ undone: true }]);
    const undone = (await stored('events', { target_table: 'place_units_gone', target_id: log.id })).find((e) => e.reverts_event_id !== null)!;
    expect((await run(world.gm, undoChange, { campaignId: world.campaignId, eventId: String(undone.id), authorUserId: world.gm.id })).ok).toBe(false);
    await ok(world.gm, giveFind, give(place, [arrows(12)], 12));
  });

  it('lets a player give part of a stack to an animal companion', async () => {
    const line = must(await world.admin.from('inventory_lines').insert({ campaign_id: world.campaignId, actor_id: world.wrenId, name: 'Oat cakes', qty: 6, how_got: 'found' }).select('id, version').single()) as { id: string; version: number };
    const carrier = (actorId: string) => ({ campaignId: world.campaignId, actorId, locationId: null, ownerUserId: world.playerA.id, archived: false });
    await ok(world.playerA, moveItem, { line: { id: line.id, version: line.version, carrier: carrier(world.wrenId) }, to: carrier(mule), qty: 2, of: 6 });
    expect((await stored('inventory_lines', { name: 'Oat cakes' })).map((l) => [l.actor_id, l.qty]).sort((a, b) => Number(a[1]) - Number(b[1]))).toEqual([[mule, 2], [world.wrenId, 4]]);
  });
});
