// #1510 (hard rules 4 and 5; Francis, 22 Dec 2026, "Both rules"): the Undo of a removal gives the item back exactly as it
// was. Migration 20261225010000_fix_1510_undo_removal_told.sql. Until now the line came back as its face with nothing
// told, while the log's lines of the removal and of its Undo still held the truth for both players. Tests on what the
// database stores and sends, never on what a screen draws. TEST project or a local database only; invented names (Wren
// and Ash; a Dull rod that is truly the Rod of the ninth reed, with a power; Grey-fletched arrows that are truly Reedfall
// arrows).
//
// Purposes, one sentence each:
//   B1 The true name told, the rod removed by the GM and the removal undone: the line is as it was before the removal,
//      column by column, and the player reads its true name again.
//   B2 Everything told and its look edited: the power, the copy and the edited look come back too.
//   B3 The player's own Undo of their own removal gives the same line as the GM's.
//   B4 Told, one fact hidden again, removed, undone: the hidden fact stays hidden on the line and in every log line the
//      players read, and the fact still told stays told.
//   B5 Everything hidden again, removed, undone: the line is its face, no player reads its truth, and the GM reads all of it.
//   B6 The GM-only count of hidden charges and the uses counted come back as they were, and no player reads the count.
//   B7 The check stays: once the campaign no longer uses the item's setting rules, the Undo is refused and no line is made.
//   M1 A told line merged into a told stack, then the move undone: the line comes back told, as the stack still is.
//   M2 The same, the stack's truth hidden again before the Undo: the Undo is refused, and no player reads the truth.
//   M3 The same, the stack's tell undone before the GM undoes the move: the line comes back as the stack now stands, with
//      nothing told, and no player reads the truth on either line.
//   M4 The same as M3 with the item gone from the setting rules by then: the line still comes back with nothing told.
//   M5 The GM tells more of the stack after the merge: the Undo is refused, so no line comes back told less than the stack.
//   M6 A removal that shares its request with an add to another stack, of the same item with nothing told: the Undo brings
//      the removed line back as it was, not as that stack stands.
//   M7 The same filed as a move, with a stack of another item: the line comes back as it was, never as the other item.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { setCharges, useCharge } from '../../src/modules/inventory/charges.ts';
import { addItem, editItemLook, moveItem, removeItem, tellItem, untellItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

type Row = Record<string, unknown>;
type LogLine = { id: string; type: string; target_table: string; before: Row | null; after: Row | null };

let packId = '';
let entries: Record<string, string> = {};
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const ash = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.ashId, locationId: null, ownerUserId: world.playerB.id, archived: false });
const refOf = (id: string, carrier: CarrierRef = wren()) => ({ id, carrier });

const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0] as Row | undefined;
/** What the database stamps itself on each insert or write, whoever makes it (private.stamp_row, the version). */
const STAMPS = ['created_at', 'created_by', 'updated_at', 'version'];
/** The line as stored, without its stamps. */
const stored = async (id: string) => {
  const row = await lineRow(world.gm, id);
  return row && Object.fromEntries(Object.entries(row).filter(([key]) => !STAMPS.includes(key)));
};
const eventsOn = async (person: Person, target: string) =>
  must(await person.db.from('events').select('id, type, target_table, before, after').eq('campaign_id', world.campaignId).eq('target_id', target).order('seq')) as LogLine[];
/** What a reader can read of a line: the row, and every log line on it. */
const sees = async (person: Person, id: string) =>
  JSON.stringify({ line: (await lineRow(person, id)) ?? null, log: await eventsOn(person, id) });
const leaksIn = (text: string, secrets: readonly string[]) => secrets.filter((word) => text.includes(word));
const noPlayerReads = async (id: string, secrets: readonly string[]) => {
  for (const person of [world.playerA, world.playerB]) expect(leaksIn(await sees(person, id), secrets), person === world.playerA ? 'Player A' : 'Player B').toEqual([]);
};
/** The newest log line of one type on the line itself (its GM-only charges have their own log line, under the same id). */
const lastOfType = async (id: string, type: string) => (await eventsOn(world.gm, id)).filter((e) => e.type === type && e.target_table === 'inventory_lines').pop()!;
const undoAs = (person: Person, eventId: string, author: Person = person) => as(person, undoChange, { campaignId: world.campaignId, eventId, authorUserId: author.id });

const give = async (entry: string, qty = 1, carrier: CarrierRef = wren(), chargesHidden = false) =>
  (
    await ok(
      as(world.gm, addItem, {
        carrier,
        item: { libraryEntryId: entries[entry]!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 },
        qty,
        howGot: 'found',
        chargesHidden,
      }),
    )
  ).id;
const tell = (id: string, fact: Parameters<typeof tellItem.run>[2]['fact'], carrier: CarrierRef = wren()) => ok(as(world.gm, tellItem, { line: refOf(id, carrier), fact }));
const hide = (id: string, fact: Parameters<typeof untellItem.run>[2]['fact']) => ok(as(world.gm, untellItem, { line: refOf(id), fact }));
/** Removes the whole line and undoes the removal, both as this person. */
const removeAndUndo = async (person: Person, id: string) => {
  await ok(as(person, removeItem, { line: refOf(id), qty: 1, of: 1 }));
  expect(await lineRow(world.gm, id)).toBeUndefined();
  await ok(undoAs(person, (await lastOfType(id, 'inventory.remove')).id));
};

const NAME = 'Rod of the ninth reed';
const POWER = 'Bends the ninth reed';
const COPY = 'The reeds lean toward it';
const ROD_TRUTH = [NAME, POWER, COPY, 'magic-rod'];
const ARROW_TRUTH = ['Reedfall', 'magic-arrows'];

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Ninth Reed Rules' },
      rulesSets: [
        {
          id: 'reed-rules',
          name: 'Reed rules',
          itemCategories: [
            { id: 'magic-rod', name: 'Rods of power', singular: 'Rod of power', unidentified: true },
            { id: 'magic-arrows', name: 'Arrows of power', unidentified: true },
          ],
        },
      ],
      items: [
        { id: 'rod-09', name: NAME, category: 'magic-rod', appearsAs: 'Dull rod', noticed: 'Damp to the touch.', description: `${COPY}.`, properties: [{ name: POWER }] },
        { id: 'rod-10', name: NAME, category: 'magic-rod', appearsAs: 'Dull rod', charges: { initial: '2d10' } },
        // One entry for each merge test, so no test's arrows join another's stack.
        ...['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'].map((key) => ({ id: `arrows-${key}`, name: `Reedfall arrows ${key}`, category: 'magic-arrows', stack: 20, appearsAs: 'Grey-fletched arrows', properties: [{ name: POWER }] })),
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await ok(as(world.gm, importPack, { pack: read.pack }));
  await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId));
  entries = Object.fromEntries(rows.map((r) => [r.pack_entry_id as string, r.id as string]));
}, 300_000);

afterAll(async () => {
  await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId).eq('pack_id', packId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('B. the Undo of a removal gives the item back as it was (#1510)', () => {
  it('B1: a told name comes back told, the line the same column by column', async () => {
    const rod = await give('rod-09');
    await tell(rod, 'name');
    const was = await stored(rod);
    await removeAndUndo(world.gm, rod);
    expect(await stored(rod)).toEqual(was);
    expect(await lineRow(world.playerA, rod)).toMatchObject({ name: NAME, identified: true, category: 'magic-rod', revealed_fields: ['magic', 'name'] });
  });

  it('B2: everything told and the look edited: the power, the copy and the edited look come back', async () => {
    const rod = await give('rod-09');
    await ok(as(world.gm, editItemLook, { line: refOf(rod), appearsAs: 'Mossy rod', noticed: 'It drips.' }));
    await tell(rod, 'everything');
    const was = await stored(rod);
    expect(was).toMatchObject({ appears_as: 'Mossy rod', noticed: 'It drips.' });
    await removeAndUndo(world.gm, rod);
    expect(await stored(rod)).toEqual(was);
    expect(leaksIn(JSON.stringify(await lineRow(world.playerA, rod)), ROD_TRUTH)).toEqual(ROD_TRUTH);
  });

  it("B3: a player's own Undo of their own removal gives the same line", async () => {
    const rod = await give('rod-09');
    await tell(rod, 'name');
    const was = await stored(rod);
    await removeAndUndo(world.playerA, rod);
    expect(await stored(rod)).toEqual(was);
  });

  it('B4: the true name hidden again, the power still told: the name stays hidden everywhere, the power stays told', async () => {
    const rod = await give('rod-09');
    await tell(rod, 'everything');
    await hide(rod, 'name');
    const was = await stored(rod);
    expect(was).toMatchObject({ name: 'Dull rod', identified: false });
    await removeAndUndo(world.playerA, rod);
    expect(await stored(rod)).toEqual(was);
    expect(leaksIn(JSON.stringify(await lineRow(world.playerA, rod)), [POWER])).toEqual([POWER]);
    await noPlayerReads(rod, [NAME, COPY]);
  });

  it('B5: everything hidden again: the line is its face, no player reads the truth, the GM reads it all', async () => {
    const rod = await give('rod-09');
    await tell(rod, 'everything');
    await hide(rod, 'everything');
    const was = await stored(rod);
    await removeAndUndo(world.gm, rod);
    expect(await stored(rod)).toEqual(was);
    expect(await lineRow(world.playerA, rod)).toMatchObject({ name: 'Dull rod', identified: false, revealed_fields: [] });
    await noPlayerReads(rod, ROD_TRUTH);
    expect(leaksIn(await sees(world.gm, rod), ROD_TRUTH)).toEqual(ROD_TRUTH);
  });

  it('B6: hidden charges: the count comes back for the GM alone, with the uses counted', async () => {
    const rod = await give('rod-10', 1, wren(), true);
    // The name first: telling it tells the count as well (#1995), so the GM hides the count after it.
    await tell(rod, 'name');
    await ok(as(world.gm, setCharges, { line: refOf(rod), value: 7, hidden: true }));
    await ok(as(world.playerA, useCharge, { line: refOf(rod), hidden: true }));
    const was = await stored(rod);
    expect(was).toMatchObject({ charges_hidden: true, charges_left: null, charges_used: 1 });
    await removeAndUndo(world.playerA, rod);
    expect(await stored(rod)).toEqual(was);
    expect(must(await world.gm.db.from('inventory_line_secrets').select('charges_total').eq('id', rod))).toEqual([{ charges_total: 7 }]);
    for (const person of [world.playerA, world.playerB]) expect(must(await person.db.from('inventory_line_secrets').select('id').eq('id', rod))).toEqual([]);
  });

  it('B7: once the campaign no longer uses its setting rules, the Undo is refused and no line is made', async () => {
    const rod = await give('rod-09');
    await tell(rod, 'name');
    await ok(as(world.gm, removeItem, { line: refOf(rod), qty: 1, of: 1 }));
    const [attached] = must(await world.admin.from('campaign_packs').select('*').eq('campaign_id', world.campaignId).eq('pack_id', packId));
    must(await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId).eq('pack_id', packId).select());
    try {
      expect(await undoAs(world.gm, (await lastOfType(rod, 'inventory.remove')).id)).toMatchObject({ ok: false, message: "That item isn't in this campaign's setting rules." });
      expect(await lineRow(world.gm, rod)).toBeUndefined();
    } finally {
      must(await world.admin.from('campaign_packs').insert(attached!).select());
    }
  });
});

describe('M. a line merged into a stack comes back as the stack stands (#1510)', () => {
  /** Six arrows on Wren and two on Ash, both told their true name; Ash's player hands the two to Wren: one stack of eight. */
  const merged = async (key: string) => {
    const stack = await give(`arrows-${key}`, 6);
    await tell(stack, 'name');
    const part = await give(`arrows-${key}`, 2, ash());
    await tell(part, 'name', ash());
    const was = await stored(part);
    await ok(as(world.playerB, moveItem, { line: refOf(part, ash()), to: wren(), qty: 2, of: 2 }));
    expect(await lineRow(world.gm, part)).toBeUndefined();
    expect(await lineRow(world.gm, stack)).toMatchObject({ qty: 8 });
    const move = (await eventsOn(world.gm, stack)).filter((e) => e.type === 'inventory.move').pop()!;
    return { stack, part, was, moveId: move.id };
  };

  it('M1: the stack still told: the line comes back told', async () => {
    const { stack, part, was, moveId } = await merged('m1');
    await ok(undoAs(world.playerB, moveId));
    expect(await stored(part)).toEqual(was);
    expect(await lineRow(world.gm, stack)).toMatchObject({ qty: 6 });
  });

  it('M2: the stack hidden again: the Undo is refused, and no player reads the truth', async () => {
    const { stack, part, moveId } = await merged('m2');
    await hide(stack, 'everything');
    for (const person of [world.playerB, world.gm]) expect(await undoAs(person, moveId, world.playerB)).toMatchObject({ ok: false });
    expect(await lineRow(world.gm, part)).toBeUndefined();
    await noPlayerReads(stack, ARROW_TRUTH);
    await noPlayerReads(part, ARROW_TRUTH);
  });

  it("M3: the stack's tell undone: the line comes back with nothing told, and no player reads the truth", async () => {
    const { stack, part, moveId } = await merged('m3');
    await ok(undoAs(world.gm, (await lastOfType(stack, 'inventory.tell')).id));
    await ok(undoAs(world.gm, moveId, world.playerB));
    expect(await stored(part)).toMatchObject({ qty: 2, actor_id: world.ashId, name: 'Grey-fletched arrows', identified: false, category: 'arrows', revealed_fields: [] });
    await noPlayerReads(stack, ARROW_TRUTH);
    await noPlayerReads(part, ARROW_TRUTH);
  });

  it("M4: the stack's tell undone and the item gone from the setting rules: the line still comes back with nothing told", async () => {
    const { stack, part, moveId } = await merged('m4');
    await ok(undoAs(world.gm, (await lastOfType(stack, 'inventory.tell')).id));
    must(await world.admin.from('library_entries').delete().eq('id', entries['arrows-m4']!).select('id').single());
    await ok(undoAs(world.gm, moveId, world.playerB));
    expect(await stored(part)).toMatchObject({ qty: 2, actor_id: world.ashId, name: 'Grey-fletched arrows', identified: false, category: 'arrows', revealed_fields: [] });
    await noPlayerReads(part, ARROW_TRUTH);
  });

  it('M5: more told of the stack since: the Undo is refused and no line is made', async () => {
    const { stack, part, was, moveId } = await merged('m5');
    await tell(stack, 'everything');
    expect([was, await stored(stack)].map((line) => leaksIn(JSON.stringify(line), [POWER]))).toEqual([[], [POWER]]);
    expect(await undoAs(world.gm, moveId, world.playerB)).toMatchObject({ ok: false });
    expect(await lineRow(world.gm, part)).toBeUndefined();
    expect(await lineRow(world.gm, stack)).toMatchObject({ qty: 8 });
  });

  /** Player A removes a line and adds one arrow to a stack under one request id, both filed under the types named. */
  const removeAndAdd = async (line: string, arrows: string, removedAs: string) => {
    const user = await userOf(world.playerA);
    const requestId = crypto.randomUUID();
    const tagged = (type: string, part: number) => taggedDb(asDb(world.playerA), { type, level: 'simple', requestId, part });
    // The add first: once a request has written a line, a later add in it joins no stack (private.request_join_done).
    const item = { libraryEntryId: entries[arrows]!, name: 'Grey-fletched arrows', category: 'arrows', weightCoin: null, slots: null, stack: 1 };
    await ok(addItem.run(tagged('inventory.add', 0), user, { carrier: wren(), item, qty: 1, howGot: 'found' }));
    await ok(removeItem.run(tagged(removedAs, 10), user, { line: refOf(line), qty: 1, of: 1 }));
    expect(await lineRow(world.gm, line)).toBeUndefined();
    return (await lastOfType(line, removedAs)).id;
  };

  it('M6: a removal sharing its request with an add to a stack of the same item: the line comes back as it was', async () => {
    const line = await give('arrows-m6');
    await tell(line, 'name');
    const stack = await give('arrows-m6', 6);
    const was = await stored(line);
    const removal = await removeAndAdd(line, 'arrows-m6', 'inventory.remove');
    expect(await lineRow(world.gm, stack)).toMatchObject({ qty: 7, identified: false });
    await ok(undoAs(world.playerA, removal));
    expect(await stored(line)).toEqual(was);
  });

  it('M7: a removal filed as a move, with an add to a stack of another item: the line comes back as it was', async () => {
    const rod = await give('rod-09');
    const stack = await give('arrows-m7', 6);
    const was = await stored(rod);
    const removal = await removeAndAdd(rod, 'arrows-m7', 'inventory.move');
    expect(await lineRow(world.gm, stack)).toMatchObject({ qty: 7 });
    await ok(undoAs(world.playerA, removal));
    expect(await stored(rod)).toEqual(was);
  });
});
