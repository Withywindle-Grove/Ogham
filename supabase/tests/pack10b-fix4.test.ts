// Pack 10b fix round 4 (supabase/migrations/20261220090000_pack10b_fix4_1034_undone_split_and_partial_undo.sql; the
// third delta review of PR 1060, findings 1 and 2; hard rule 5). Tests on what the database stores and refuses, never on
// what a screen draws. TEST project or a local stack only; invented names (Wren and Ash of the Ember Hollow; six
// Ember-moth arrows in "magic-arrows", whose word is "Arrow of power"; no "appears as").
//
// Purposes, each a test below:
//   G3  A part put back by the Undo of its split: "the true name" told on six arrows, two given to Ash (a part is made),
//       the giver's Undo (the part goes, the stack is six again), then the true name and the spark hidden on the stack:
//       the part's own log lines (its making and its removal) are the GM's; no read of a player's holds the truth; the
//       GM reads them.
//   G3b The same, then the GM taps Undo on the tell: refused (a split since the tell, even one put back since, blocks
//       it: private.check_face), so the tell stands and no told line outlives an Undo of it.
//   U1  Lost: "the true name" told on six arrows on Wren and on two of the same on Ash; Ash's player hands the two to
//       Wren (they join the stack and the line goes); the GM undoes the stack's tell; Ash's player taps Undo on the
//       hand-back: refused ("It's changed since"), and nothing moves (eight on the stack, the line stays gone).
//   U2  Doubled: "the true name" told on six arrows, two given to Ash (a part is made), the part's true name hidden by
//       the GM; the giver taps Undo on the give: refused, and nothing moves (four on the stack, two on the part).
//   U3  The GM's own Undo still runs where a player's is refused: the hand-back of U1, undone by the GM, takes the two
//       off the stack and makes the line again on Ash.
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
type LogLine = { id: string; type: string; target_id: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null };
const eventsOn = async (person: Person, target: string) =>
  must(await person.db.from('events').select('id, type, target_id, before, after').eq('campaign_id', world.campaignId).eq('target_id', target).order('seq')) as LogLine[];
/** What a reader can read of a line: the row, and every log line on it. */
const sees = async (person: Person, lineId: string) => JSON.stringify({ line: (await lineRow(person, lineId)) ?? null, log: await eventsOn(person, lineId) });
const leaksIn = (value: string, secrets: readonly string[]) => secrets.filter((word) => value.includes(word));
const ARROWS = ['magic-arrows', 'Arrow of power', 'Arrows of power', 'Ember-moth'];
const forPlayers = async (lineId: string, secrets: readonly string[]) => {
  for (const person of [world.playerA, world.playerB]) expect(leaksIn(await sees(person, lineId), secrets)).toEqual([]);
};

const arrows = async (key: string) =>
  ok(as(world.gm, addItem, { carrier: wren(), item: { libraryEntryId: entries[`arrows-${key}`]!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty: 6, howGot: 'found' }));
const lastOfType = async (lineId: string, type: string) => (await eventsOn(world.gm, lineId)).filter((e) => e.type === type).pop()!;
/** The newest move line on a stack that a reader can read and that changed its count: what that reader taps Undo on. */
const countLine = async (person: Person, stackId: string) =>
  (await eventsOn(person, stackId)).filter((e) => e.type === 'inventory.move' && typeof e.before?.qty === 'number' && typeof e.after?.qty === 'number').pop()!;
const undoAs = (person: Person, eventId: string, author: Person) =>
  as(person, undoChange, { campaignId: world.campaignId, eventId, authorUserId: author.id });
/** Tells the stack's true name, then gives two of the six to Ash: the part made. */
const toldThenSplit = async (key: string) => {
  const stack = await arrows(key);
  await ok(as(world.gm, tellItem, { line: refOf(stack), fact: 'name' }));
  const part = (await ok(as(world.playerA, moveItem, { line: refOf(await lineRow(world.gm, stack.id)), to: ash(), qty: 2, of: 6 }))) as InventoryLine;
  expect(part.id).not.toBe(stack.id);
  return { stack, part };
};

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
      items: ['g3', 'g3b', 'u1', 'u2', 'u3'].map((key) => ({ id: `arrows-${key}`, name: `Ember-moth arrows ${key}`, category: 'magic-arrows', stack: 20 })),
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

describe('G3. a part put back by the Undo of its split keeps what was told the GM\'s (finding 1)', () => {
  /** Gives two away, then the giver's Undo puts them back: the part's making and removal lines, both told. */
  const splitThenUndo = async (key: string) => {
    const { stack, part } = await toldThenSplit(key);
    await ok(undoAs(world.playerA, (await countLine(world.playerA, stack.id)).id, world.playerA));
    expect(await lineRow(world.gm, part.id)).toBeUndefined();
    expect(await lineRow(world.gm, stack.id)).toMatchObject({ qty: 6 });
    // Before the hide, the part's lines hold the true name for the players (it was told then).
    expect(leaksIn(await sees(world.playerA, part.id), ['Ember-moth'])).toEqual(['Ember-moth']);
    return { stack, part };
  };
  const gmReadsBoth = async (partId: string) => {
    const gmLog = await eventsOn(world.gm, partId);
    expect(gmLog.some((e) => e.before === null) && gmLog.some((e) => e.after === null)).toBe(true);
    expect(leaksIn(JSON.stringify(gmLog), ['Ember-moth'])).toEqual(['Ember-moth']);
  };

  it("G3: split, Undo, hide: once the stack's truth is hidden, the part's lines are the GM's", async () => {
    const { stack, part } = await splitThenUndo('g3');
    await ok(as(world.gm, untellItem, { line: refOf(await lineRow(world.gm, stack.id)), fact: ['name', 'magic'] }));
    await forPlayers(part.id, ARROWS);
    await forPlayers(stack.id, ARROWS);
    await gmReadsBoth(part.id);
  });

  it("G3b: split, Undo, then the tell's Undo is refused, so what was told stays told (nothing outlives an Undo)", async () => {
    const { stack } = await splitThenUndo('g3b');
    // A split since the tell blocks the tell's Undo, even one put back since (private.check_face, K22b): the tell stands.
    const done = await undoAs(world.gm, (await lastOfType(stack.id, 'inventory.tell')).id, world.gm);
    expect(done).toMatchObject({ ok: false, message: "Some of it was split off and handed on since, so what was told can't be hidden again." });
    expect(await lineRow(world.playerA, stack.id)).toMatchObject({ name: 'Ember-moth arrows g3b', revealed_fields: ['magic', 'name'] });
  });
});

describe("U. a player's Undo of a request it can no longer wholly read is refused (finding 2)", () => {
  /**
   * Six told arrows on Wren, and two of the same told arrows on Ash (added on their own, so no split blocks the tell's
   * Undo); Ash's player hands the two to Wren (they join the stack and the line goes); then the stack's tell undone.
   */
  const handedBackThenUntold = async (key: string) => {
    const stack = await arrows(key);
    await ok(as(world.gm, tellItem, { line: refOf(stack), fact: 'name' }));
    const part = await ok(as(world.gm, addItem, { carrier: ash(), item: { libraryEntryId: entries[`arrows-${key}`]!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty: 2, howGot: 'found' }));
    await ok(as(world.gm, tellItem, { line: refOf(part, ash()), fact: 'name' }));
    await ok(as(world.playerB, moveItem, { line: refOf(await lineRow(world.gm, part.id), ash()), to: wren(), qty: 2, of: 2 }));
    expect(await lineRow(world.gm, part.id)).toBeUndefined();
    expect(await lineRow(world.gm, stack.id)).toMatchObject({ qty: 8 });
    await ok(undoAs(world.gm, (await lastOfType(stack.id, 'inventory.tell')).id, world.gm));
    return { stack, part };
  };

  it("U1: lost: the hand-back's Undo by the player is refused once the tell is undone, and nothing moves", async () => {
    const { stack, part } = await handedBackThenUntold('u1');
    const handBack = await countLine(world.playerB, stack.id);
    expect(handBack.after?.qty).toBe(8);
    const done = await undoAs(world.playerB, handBack.id, world.playerB);
    expect(done).toMatchObject({ ok: false, message: "It's changed since, so it can't go back." });
    expect(await lineRow(world.gm, stack.id)).toMatchObject({ qty: 8 });
    expect(await lineRow(world.gm, part.id)).toBeUndefined();
  });

  it("U2: doubled: the give's Undo by the player is refused once the part's true name is hidden, and nothing moves", async () => {
    const { stack, part } = await toldThenSplit('u2');
    await ok(as(world.gm, untellItem, { line: refOf(await lineRow(world.gm, part.id), ash()), fact: 'name' }));
    const give = await countLine(world.playerA, stack.id);
    expect(give.after?.qty).toBe(4);
    // Refused before this fix too, by the part's carrier line the player still reads ("… renamed it since"); now the
    // unreadable making line refuses it first, with the general words.
    const done = await undoAs(world.playerA, give.id, world.playerA);
    expect(done).toMatchObject({ ok: false, message: "It's changed since, so it can't go back." });
    expect(await lineRow(world.gm, stack.id)).toMatchObject({ qty: 4 });
    expect(await lineRow(world.gm, part.id)).toMatchObject({ qty: 2 });
  });

  it("U3: the GM's own Undo of the same hand-back still runs: two off the stack, the line made again on Ash", async () => {
    const { stack, part } = await handedBackThenUntold('u3');
    const handBack = await countLine(world.gm, stack.id);
    expect(handBack.after?.qty).toBe(8);
    await ok(undoAs(world.gm, handBack.id, world.playerB));
    expect(await lineRow(world.gm, stack.id)).toMatchObject({ qty: 6 });
    expect(await lineRow(world.gm, part.id)).toMatchObject({ qty: 2, actor_id: world.ashId });
  });
});
