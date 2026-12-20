// Pack 10b fix round 5 (supabase/migrations/20261220100000_pack10b_fix5_1034_split_stack_changed.sql; the fourth delta
// review of PR 1060, finding 1 and nit 1; hard rule 5). Tests on what the database stores and refuses, never on what a
// screen draws. TEST project or a local stack only; invented names (Wren and Ash of the Ember Hollow; six Ember-moth
// arrows in "magic-arrows", whose word is "Arrow of power"; no "appears as").
//
// Purposes, each a test below:
//   G3c Split, hide, then Undo: "the true name" told on six arrows, two given to Ash (a part is made), then the true name
//       and the spark hidden on the stack while the part is out. The giver's Undo of the give is refused, and so is the
//       GM's, with "It's changed since, so it can't go back.": the stack's face changed since the split. Nothing moves
//       (four on the stack, two on the part), and once the GM hides the part too, no read of a player's holds the truth.
//   G3d The control: told, hidden, then split (the hide before the split): the face is as the split left it, so the
//       GM's Undo of the give runs (the part goes, six on the stack).
//   G3e The second control: told, split, hidden, then the hide undone by the GM: the hide no longer stands, and its Undo
//       undoes a change made after the split, so neither counts; the face is as the split left it, and the giver's Undo
//       of the give runs (the part goes, six on the stack).
//   N1  The order of the checks: a player who is not the give's author, tapping Undo on it once a line of it is the
//       GM's, is refused as any non-author is ("You don't have permission to do that."), not with the words that say a
//       line changed since.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { addItem, moveItem, tellItem, untellItem, type CarrierRef, type InventoryLine } from '../../src/modules/inventory/inventory.ts';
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

let packId = '';
let entries: Record<string, string> = {};
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const ash = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.ashId, locationId: null, ownerUserId: world.playerB.id, archived: false });
const refOf = (line: { id: string; version?: number }, carrier: CarrierRef = wren()) => ({ id: line.id, carrier });

const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0];
type LogLine = { id: string; type: string; target_id: string; actor_user_id: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null };
const eventsOn = async (person: Person, target: string) =>
  must(await person.db.from('events').select('id, type, target_id, actor_user_id, before, after').eq('campaign_id', world.campaignId).eq('target_id', target).order('seq')) as LogLine[];
/** What a reader can read of a line: the row, and every log line on it. */
const sees = async (person: Person, lineId: string) => JSON.stringify({ line: (await lineRow(person, lineId)) ?? null, log: await eventsOn(person, lineId) });
const leaksIn = (value: string, secrets: readonly string[]) => secrets.filter((word) => value.includes(word));
const ARROWS = ['magic-arrows', 'Arrow of power', 'Arrows of power', 'Ember-moth'];
const forPlayers = async (lineId: string, secrets: readonly string[]) => {
  for (const person of [world.playerA, world.playerB]) expect(leaksIn(await sees(person, lineId), secrets)).toEqual([]);
};

const arrows = async (key: string) =>
  ok(as(world.gm, addItem, { carrier: wren(), item: { libraryEntryId: entries[`arrows-${key}`]!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty: 6, howGot: 'found' }));
/** The newest move line on a stack that a reader can read and that changed its count: what that reader taps Undo on. */
const countLine = async (person: Person, stackId: string) =>
  (await eventsOn(person, stackId)).filter((e) => e.type === 'inventory.move' && typeof e.before?.qty === 'number' && typeof e.after?.qty === 'number').pop()!;
const undoAs = (person: Person, eventId: string, author: Person) =>
  as(person, undoChange, { campaignId: world.campaignId, eventId, authorUserId: author.id });
/** Gives two of the six to Ash, as Wren's player: the part made. */
const split = async (stackId: string) => {
  const part = (await ok(as(world.playerA, moveItem, { line: refOf(await lineRow(world.gm, stackId)), to: ash(), qty: 2, of: 6 }))) as InventoryLine;
  expect(part.id).not.toBe(stackId);
  return part;
};
const hide = async (lineId: string, carrier: CarrierRef = wren()) =>
  ok(as(world.gm, untellItem, { line: refOf(await lineRow(world.gm, lineId), carrier), fact: ['name', 'magic'] }));
const CHANGED = "It's changed since, so it can't go back.";

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Ember Hollow Rules' },
      rulesSets: [
        { id: 'hollow-rules', name: 'Hollow rules', itemCategories: [{ id: 'magic-arrows', name: 'Arrows of power', singular: 'Arrow of power', unidentified: true }] },
      ],
      // One entry for each test, so no test's arrows join another's stack.
      items: ['g3c', 'g3d', 'g3e', 'n1'].map((key) => ({ id: `arrows-${key}`, name: `Ember-moth arrows ${key}`, category: 'magic-arrows', stack: 20 })),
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

describe("G3c. a split's Undo is refused once the stack's face changed since (finding 1)", () => {
  it("G3c: split, hide, Undo: the giver's Undo and the GM's are refused; nothing moves; the GM can hide the part", async () => {
    const stack = await arrows('g3c');
    await ok(as(world.gm, tellItem, { line: refOf(stack), fact: 'name' }));
    const part = await split(stack.id);
    await hide(stack.id);
    const give = await countLine(world.playerA, stack.id);
    expect(give.after?.qty).toBe(4);
    expect(await undoAs(world.playerA, give.id, world.playerA)).toMatchObject({ ok: false, message: CHANGED });
    // The GM too: the GM reads every line, so this is the stack's face, not a line kept from the caller (fix 4).
    expect(await undoAs(world.gm, (await countLine(world.gm, stack.id)).id, world.playerA)).toMatchObject({ ok: false, message: CHANGED });
    expect(await lineRow(world.gm, stack.id)).toMatchObject({ qty: 4 });
    expect(await lineRow(world.gm, part.id)).toMatchObject({ qty: 2, actor_id: world.ashId });
    // The part stays out, told; the GM hides it too, and then no read of a player's holds the truth.
    await hide(part.id, ash());
    await forPlayers(part.id, ARROWS);
    await forPlayers(stack.id, ARROWS);
  });

  it("G3d: told, hidden, then split: the face is as the split left it, so the GM's Undo of the give runs", async () => {
    const stack = await arrows('g3d');
    await ok(as(world.gm, tellItem, { line: refOf(stack), fact: 'name' }));
    await hide(stack.id);
    const part = await split(stack.id);
    await ok(undoAs(world.gm, (await countLine(world.gm, stack.id)).id, world.playerA));
    expect(await lineRow(world.gm, part.id)).toBeUndefined();
    expect(await lineRow(world.gm, stack.id)).toMatchObject({ qty: 6 });
    await forPlayers(stack.id, ARROWS);
  });

  it("G3e: told, split, hidden, the hide undone: the face is as the split left it, so the giver's Undo of the give runs", async () => {
    const stack = await arrows('g3e');
    await ok(as(world.gm, tellItem, { line: refOf(stack), fact: 'name' }));
    const part = await split(stack.id);
    await hide(stack.id);
    const hidden = (await eventsOn(world.gm, stack.id)).filter((e) => e.type === 'inventory.untell').pop()!;
    await ok(undoAs(world.gm, hidden.id, world.gm));
    expect(await lineRow(world.playerA, stack.id)).toMatchObject({ name: 'Ember-moth arrows g3e', qty: 4 });
    await ok(undoAs(world.playerA, (await countLine(world.playerA, stack.id)).id, world.playerA));
    expect(await lineRow(world.gm, part.id)).toBeUndefined();
    expect(await lineRow(world.gm, stack.id)).toMatchObject({ qty: 6 });
  });
});

describe("N1. the order of the checks: not the author comes first (nit 1)", () => {
  it("N1: another player's Undo of the give, once the part's truth is hidden, is refused as a non-author's", async () => {
    const stack = await arrows('n1');
    await ok(as(world.gm, tellItem, { line: refOf(stack), fact: 'name' }));
    const part = await split(stack.id);
    await hide(part.id, ash());
    // Ash's player reads the give's line on Wren's stack, which Wren's player wrote.
    const give = await countLine(world.playerB, stack.id);
    expect(give).toMatchObject({ actor_user_id: world.playerA.id, after: { qty: 4 } });
    // Straight to the database, past the app's own check of the author, so the order of the database's checks shows.
    const { error } = await world.playerB.db.rpc('undo_request', { event_id: give.id });
    expect(error).toMatchObject({ code: '42501', message: "You don't have permission to do that." });
    expect(await lineRow(world.gm, stack.id)).toMatchObject({ qty: 4 });
    expect(await lineRow(world.gm, part.id)).toMatchObject({ qty: 2 });
  });
});
