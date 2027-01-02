// Ticket #2121 (hard rule 4; follow-up of #1995 and #2047): after the Undo of a removal the GM reads of an item what they
// read before, also when its rules entry has gone since. Migration …_fix_2121_kept_for_removed_items.sql. Tests on what the
// database stores and sends. A local database only; invented names (the Ring of the Low Ebb, a Plain ring).
//
// Purposes, each a test below:
//   The entry of a removed, unidentified ring goes, and the removal is undone, by the GM or by the player who removed it: the
//     GM reads its charges, how it recharges and its other parts; the players read its face alone.
//   The same where the GM had set its hidden count: the count comes back beside the parts.
//   The same when the whole pack goes, for two rings at once.
//   The same a second time: removed again after the Undo, and that removal undone too.
//   An entry that stays but loses its charges in an Update leaves the charges of a removed ring to the GM, and nothing else.
//   A ring told by name with its curse hidden keeps for the GM only the parts its line does not hold.
//   Where the entry still stands at the Undo, or the item never had a thing to hide, nothing is written for the GM.
//   Nobody signed in reads the table that holds the parts meanwhile.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { loadRecharging } from '../../src/modules/expedition/recharging.ts';
import { setCharges } from '../../src/modules/inventory/charges.ts';
import { addItem, removeItem, tellItem, untellItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const RECHARGE = { amount: '5d11', every: 'day' };
const LATE = { blurb: 'Calls the ebb early.', ebbLore: { kin: 'ebb-kin' } };
const PARTS = { ...LATE, recharge: RECHARGE };
const CHARGES = { initial: '2d7' };
const FACE = { category: 'ring', looks: 'Thin as a reed.', weightCoin: 2 };
const RING = { name: 'Ring of the Low Ebb', appearsAs: 'Plain ring', startsUnidentified: true, cursed: true, charges: CHARGES, ...FACE, ...PARTS };
/** What no player may read while the ring is hidden. */
const SECRET = /Low Ebb|5d11|2d7|ebb early|ebb-kin/;

let world: World;
const packs: string[] = [];
beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  if (packs.length > 0) await world.admin.from('packs').delete().in('id', packs);
  await tearDownWorld(world);
}, 60_000);

/** A pack of the GM's own, in the campaign. */
async function pack() {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: `Low Ebb Rules ${packs.length}` }).select('id').single()).id as string;
  packs.push(id);
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: id, option_choices: {}, priority: 10 + packs.length }).select());
  return id;
}
const entry = async (packId: string, id: string, data: Record<string, unknown> = RING) =>
  must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'item', pack_entry_id: id, name: RING.name, data: { id, ...data } }).select('id').single()).id as string;
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const refOf = (id: string) => ({ id, carrier: wren() });
const give = async (entryId: string) =>
  (await as(world.gm, addItem, { carrier: wren(), item: { libraryEntryId: entryId, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' })).id;
const remove = (person: Person, id: string) => as(person, removeItem, { line: refOf(id), qty: 1, of: 1 });
/** The Undo of this item's newest removal, by the person who removed it. */
async function undoRemoval(person: Person, id: string) {
  const gone = must(await world.gm.db.from('events').select('id').eq('target_id', id).eq('target_table', 'inventory_lines').eq('type', 'inventory.remove').order('seq', { ascending: false }).limit(1));
  await as(person, undoChange, { campaignId: world.campaignId, eventId: gone[0]!.id as string, authorUserId: person.id });
}
const entryGoes = async (id: string) => must(await world.admin.from('library_entries').delete().eq('id', id).select('id'));
const lineOf = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('name, identified, item_data').eq('id', id))[0];
/** What the GM alone keeps of a line. */
const keptOf = async (id: string) => must(await world.gm.db.from('inventory_line_secrets').select('charges, kept, charges_total').eq('id', id))[0] ?? null;
async function playersReadTheFaceAlone(id: string) {
  for (const person of [world.playerA, world.playerB]) {
    expect(await lineOf(person, id)).toMatchObject({ name: 'Plain ring', identified: false, item_data: { ...FACE, charges: {} } });
    const log = must(await person.db.from('events').select('target_table, before, after').eq('target_id', id));
    expect(JSON.stringify([await lineOf(person, id), log])).not.toMatch(SECRET);
    expect(log.filter((e) => e.target_table === 'inventory_line_secrets')).toEqual([]);
    expect(must(await person.db.from('inventory_line_secrets').select('id').eq('id', id))).toEqual([]);
  }
}

describe('#2121: an item removed before its rules entry went comes back with what the GM kept of it', () => {
  it.each(['gm', 'playerA'] as const)('the entry goes, then the removal by %s is undone: the GM reads every part, the players the face', async (who) => {
    const made = await entry(await pack(), 'ring');
    const ring = await give(made);
    await remove(world[who], ring);
    await entryGoes(made);
    await undoRemoval(world[who], ring);
    expect(await keptOf(ring)).toEqual({ charges: CHARGES, kept: PARTS, charges_total: null });
    expect((await loadRecharging(asDb(world.gm), world.campaignId)).find((r) => r.lineId === ring)).toMatchObject({ recharge: RECHARGE });
    await playersReadTheFaceAlone(ring);
  });

  it('the hidden count the GM had set comes back beside the parts', async () => {
    const made = await entry(await pack(), 'ring');
    const ring = await give(made);
    await as(world.gm, setCharges, { line: refOf(ring), value: 5, hidden: true });
    await remove(world.playerA, ring);
    await entryGoes(made);
    await undoRemoval(world.playerA, ring);
    expect(await keptOf(ring)).toEqual({ charges: CHARGES, kept: PARTS, charges_total: 5 });
    await playersReadTheFaceAlone(ring);
    // A tell of the charges finds them, as on an item that somebody held when the entry went.
    await as(world.gm, tellItem, { line: refOf(ring), fact: 'charges' });
    expect((await lineOf(world.playerA, ring))!.item_data).toMatchObject({ charges: CHARGES, recharge: RECHARGE });
  });

  it('the same when the whole pack goes', async () => {
    const packId = await pack();
    const rings = [await give(await entry(packId, 'ring-a')), await give(await entry(packId, 'ring-b'))];
    for (const ring of rings) await remove(world.gm, ring);
    must(await world.admin.from('packs').delete().eq('id', packId).select('id'));
    for (const ring of rings) {
      await undoRemoval(world.gm, ring);
      expect(await keptOf(ring)).toEqual({ charges: CHARGES, kept: PARTS, charges_total: null });
      await playersReadTheFaceAlone(ring);
    }
  });

  it('removed again after the Undo, and undone again: the parts are still there', async () => {
    const made = await entry(await pack(), 'ring');
    const ring = await give(made);
    await remove(world.gm, ring);
    await entryGoes(made);
    for (let time = 0; time < 2; time += 1) {
      await undoRemoval(world.gm, ring);
      expect(await keptOf(ring)).toEqual({ charges: CHARGES, kept: PARTS, charges_total: null });
      await remove(world.gm, ring);
    }
  });

  it('an Update that takes the charges off the entry leaves them, and nothing else, to the GM', async () => {
    const made = await entry(await pack(), 'ring');
    const ring = await give(made);
    await remove(world.gm, ring);
    // JSON leaves an undefined part out.
    must(await world.admin.from('library_entries').update({ data: { id: 'ring', ...RING, charges: undefined } }).eq('id', made).select('id'));
    await undoRemoval(world.gm, ring);
    expect(await keptOf(ring)).toEqual({ charges: CHARGES, kept: null, charges_total: null });
    await playersReadTheFaceAlone(ring);
  });

  it('a ring told by name, its curse hidden, keeps for the GM only what its line does not hold', async () => {
    const made = await entry(await pack(), 'ring');
    const ring = await give(made);
    await as(world.gm, tellItem, { line: refOf(ring), fact: 'everything' });
    await as(world.gm, untellItem, { line: refOf(ring), fact: ['cursed'] });
    await remove(world.gm, ring);
    await entryGoes(made);
    await undoRemoval(world.gm, ring);
    // It recharges as its name says, so the line has that part and the charges.
    expect((await lineOf(world.playerA, ring))!.item_data).toMatchObject({ charges: CHARGES, recharge: RECHARGE });
    expect(await keptOf(ring)).toEqual({ charges: null, kept: LATE, charges_total: null });
  });

  it('nothing is written where the entry still stands, or where nothing was hidden', async () => {
    const packId = await pack();
    const standing = await give(await entry(packId, 'ring'));
    const openEntry = await entry(packId, 'open-rope', { name: 'Reed rope', charges: CHARGES, category: 'gear', blurb: 'Plaited.' });
    const known = await give(openEntry);
    expect(await lineOf(world.gm, known)).toMatchObject({ identified: true });
    for (const line of [standing, known]) await remove(world.gm, line);
    await entryGoes(openEntry);
    for (const line of [standing, known]) {
      await undoRemoval(world.gm, line);
      expect(await keptOf(line)).toBeNull();
    }
  });

  it('nobody signed in may read the table the parts wait in', () => {
    const answer = JSON.parse(
      runSql(
        sqlTarget(),
        `select r.name from (values ('anon'), ('authenticated')) r(name)
         where has_table_privilege(r.name, 'private.gone_item_parts', 'select, insert, update, delete')
           or has_function_privilege(r.name, 'private.parts_of_gone_item(public.inventory_lines)', 'execute')`,
      ),
    ) as unknown[] | { rows: unknown[] };
    expect(Array.isArray(answer) ? answer : answer.rows).toEqual([]);
  });
});
