// #1992 (hard rule 5): the log lines of a line that was merged into a stack follow what the GM takes back of that stack.
// Migration *_fix_1992_merged_line_log.sql. Tests on what the database sends to a signed-in player, never on what a screen
// draws. TEST project or a local database only; invented names (Wren and Ash; a Dented horn that is truly a Horn of the
// Fen Warden, with a power).
//
// Purposes, one sentence each:
//   L1 The stack's tell undone: no player reads the truth in any log line about the stack or the line merged into it, and
//      the GM reads every line.
//   L2 The move undone after that, by the GM: the two lines show their face, and still no player reads the truth.
//   L3 The stack's tell given back (the Undo undone): the players read those log lines again.
//   L4 A line merged into a stack that was itself merged on: the last stack's tell undone covers the first line's too.
//   L5 The same as L1 whichever of the two was told first.
//   L6 More told of the stack after the merge, and that alone undone: the lines about the name stay the players'.
//   L7 A tell undone and made again before the merge takes nothing from the players: they read the merged line's own tell.
//   L8 Two lines with not the same told of them do not join, and each keeps its own log lines.
//   L9 A meal, a counted find and a used power of the merged line: their log lines hold the truth for no player either,
//      and the Undo of the take-back gives them back.
//   L10 The same for a part that was split off, which also comes back, by an Undo, as the stack stands.
//   L11 The same for a part split off a told stack.
//   L12 A take-back that stands again after two more Undos counts as one that was never undone.
//   L13 The same for a part that joined its stack when its condition ended, by "Hide it again" and by the Undo.
//   L14 The same for a part put back by the Undo of its split.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { addToPartyXp } from '../../src/modules/characters/partyXp.ts';
import { useAbility } from '../../src/modules/characters/playState.ts';
import { eatAtCamp, openCamp } from '../../src/modules/expedition/campPlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { addItem, moveItem, tellItem, untellItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { endCondition, markCondition } from '../../src/modules/inventory/markCondition.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function ok<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), await userOf(person), command, input);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
  return done.value;
}

type Row = Record<string, unknown>;
type Line = { id: string; type: string; target_id: string; before: Row | null; after: Row | null };
type Fact = Parameters<typeof tellItem.run>[2]['fact'];

const HORNS = 15;
const nameOf = (n: number) => `Horn of the Fen Warden ${n}x`;
const powerOf = (n: number) => `Call the mist ${n}x`;
const faceOf = (n: number) => `Dented horn ${n}x`;

let packId = '';
let entries: Record<string, string> = {};
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const ash = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.ashId, locationId: null, ownerUserId: world.playerB.id, archived: false });
const ashPlays = () => ({ campaignId: world.campaignId, id: world.ashId, ownerUserId: world.playerB.id, approval: 'approved' as const });

const give = async (n: number, carrier: CarrierRef, qty: number) =>
  (await ok(world.gm, addItem, { carrier, item: { libraryEntryId: entries[`horn-${n}`]!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty, howGot: 'found' })).id;
const tell = (id: string, carrier: CarrierRef, fact: Fact = 'name') => ok(world.gm, tellItem, { line: { id, carrier }, fact });
const hand = (person: Person, id: string, from: CarrierRef, to: CarrierRef, qty: number) => ok(person, moveItem, { line: { id, carrier: from }, to, qty, of: qty });
const stored = async (id: string) => must(await world.admin.from('inventory_lines').select('*').eq('id', id))[0] as Row | undefined;

/** The log lines a person reads that hold one of the words. */
const linesWith = async (person: Person, ...words: string[]) =>
  (must(await person.db.from('events').select('id, type, target_id, before, after').eq('campaign_id', world.campaignId).order('seq').limit(1000)) as Line[]).filter((e) =>
    words.some((word) => JSON.stringify([e.before, e.after]).includes(word)),
  );
const idsWith = async (person: Person, ...words: string[]) => (await linesWith(person, ...words)).map((e) => e.id);
const newest = async (type: string, target: string) =>
  must(await world.admin.from('events').select('id').eq('target_id', target).eq('type', type).order('seq', { ascending: false }).limit(1))[0]!.id as string;
/** The GM's Undo of the newest log line of a type on a line; the id of the Undo's own log line on it. */
const undo = async (type: string, target: string, author: Person = world.gm) => undoEvent(await newest(type, target), author);
const undoOfEvent = async (eventId: string) => must(await world.admin.from('events').select('id').eq('reverts_event_id', eventId).order('seq', { ascending: false }).limit(1))[0]!.id as string;
/** The Undo that was made of the newest log line of a type on a line. */
const undoOf = async (type: string, target: string) => undoOfEvent(await newest(type, target));
async function undoEvent(eventId: string, author: Person = world.gm): Promise<string> {
  await ok(world.gm, undoChange, { campaignId: world.campaignId, eventId, authorUserId: author.id });
  return undoOfEvent(eventId);
}
/** Two of a stack of Wren's handed to Ash, who has none: the new line. */
const split = async (n: number, stack: string) => {
  await ok(world.playerA, moveItem, { line: { id: stack, carrier: wren() }, to: ash(), qty: 2, of: 6 });
  return must(await world.admin.from('inventory_lines').select('id').eq('actor_id', world.ashId).eq('source_entry_id', `horn-${n}`).single()).id as string;
};
const hideAll = (id: string) => ok(world.gm, untellItem, { line: { id, carrier: wren() }, fact: 'everything' });
/** The GM's Undo of a log line where the database may refuse it. */
const tryUndo = async (eventId: string, author: Person) => runCommand(registry, asDb(world.gm), await userOf(world.gm), undoChange, { campaignId: world.campaignId, eventId, authorUserId: author.id });
/** Six horns on Wren with nothing told, two of them split off to Ash. */
async function splitOff(n: number) {
  const stack = await give(n, wren(), 6);
  return { stack, part: await split(n, stack) };
}
/** Ash eats one of the line, the GM counts XP for it, and Ash uses its power: what each wrote. */
async function usedByAsh(n: number, part: string, day: number) {
  const camp = await ok(world.gm, openCamp, { target: { campaignId: world.campaignId, group: 1, mine: true }, day });
  const meal = (await ok(world.playerB, eatAtCamp, { campId: camp.id, actor: { campaignId: world.campaignId, id: world.ashId, ownerUserId: world.playerB.id }, fromPot: false, lineId: part })).id;
  const xp = (await ok(world.gm, addToPartyXp, { campaignId: world.campaignId, source: 'treasure', amount: 10, what: nameOf(n), from: { kind: 'inventory_line', ref: part } })).id;
  await ok(world.playerB, useAbility, { character: ashPlays(), ability: `${nameOf(n)}: ${powerOf(n)}`, spent: 1, of: 3 });
  return { meal, xp };
}
async function noPlayerReads(...words: string[]) {
  for (const person of [world.playerA, world.playerB]) expect(await linesWith(person, ...words), person === world.playerA ? 'Player A' : 'Player B').toEqual([]);
}
/** Two horns on Ash and six on Wren, told their name in this order, the two then handed to Wren: one stack of eight. */
async function merged(n: number, first: 'part' | 'stack' = 'part') {
  const part = await give(n, ash(), 2);
  const stack = await give(n, wren(), 6);
  if (first === 'part') await tell(part, ash());
  await tell(stack, wren());
  if (first === 'stack') await tell(part, ash());
  await hand(world.playerB, part, ash(), wren(), 2);
  expect(await stored(part)).toBeUndefined();
  expect(await stored(stack)).toMatchObject({ qty: 8, name: nameOf(n) });
  return { part, stack };
}

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Fen Warden horns' },
      rulesSets: [{ id: 'fen-horn-rules', name: 'Fen horn rules', itemCategories: [{ id: 'horn', name: 'Horns', singular: 'Horn', unidentified: true }] }],
      items: Array.from({ length: HORNS }, (_, i) => i + 1).map((n) => ({
        id: `horn-${n}`,
        name: nameOf(n),
        category: 'horn',
        stack: 20,
        appearsAs: faceOf(n),
        abilities: [{ name: powerOf(n), note: 'A fog bank rolls out.', uses: { count: 3, per: 'day' } }],
      })),
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await ok(world.gm, importPack, { pack: read.pack });
  await ok(world.gm, attachPack, { campaignId: world.campaignId, packId });
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId));
  entries = Object.fromEntries(rows.map((r) => [r.pack_entry_id as string, r.id as string]));
  await ok(world.gm, startExpedition, { campaignId: world.campaignId, mode: 'wilderness', place: 'The Reed Jetty' });
}, 300_000);

afterAll(async () => {
  await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId).eq('pack_id', packId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('the log lines of a merged line follow what the GM takes back of its stack (#1992)', () => {
  it("L1: the stack's tell undone: no player reads the truth in a line about either, and the GM reads them all", async () => {
    const { part, stack } = await merged(1);
    const told = await linesWith(world.gm, nameOf(1));
    expect(told.map((e) => e.target_id)).toEqual(expect.arrayContaining([part, stack]));
    expect(await idsWith(world.playerB, nameOf(1))).toEqual(told.map((e) => e.id));
    await undo('inventory.tell', stack);
    await noPlayerReads(nameOf(1), powerOf(1));
    expect(await idsWith(world.gm, nameOf(1))).toEqual(expect.arrayContaining(told.map((e) => e.id)));
  });

  it('L2: the move undone after that: both lines show their face, and no player reads the truth', async () => {
    const { part, stack } = await merged(2);
    await undo('inventory.tell', stack);
    await undo('inventory.move', stack, world.playerB);
    expect(await stored(part)).toMatchObject({ qty: 2, name: faceOf(2), revealed_fields: [] });
    expect(await stored(stack)).toMatchObject({ qty: 6, name: faceOf(2), revealed_fields: [] });
    await noPlayerReads(nameOf(2), powerOf(2));
  });

  it("L3: the stack's tell given back: the players read those log lines again", async () => {
    const { part, stack } = await merged(3);
    const before = await idsWith(world.playerB, nameOf(3));
    const undone = await undo('inventory.tell', stack);
    await noPlayerReads(nameOf(3));
    await ok(world.gm, undoChange, { campaignId: world.campaignId, eventId: undone, authorUserId: world.gm.id });
    expect(await stored(stack)).toMatchObject({ name: nameOf(3) });
    for (const person of [world.playerA, world.playerB]) expect(await idsWith(person, nameOf(3))).toEqual(before);
    expect((await linesWith(world.playerB, nameOf(3))).map((e) => e.target_id)).toContain(part);
  });

  it("L4: a stack merged on into another: the last stack's tell undone covers the first line's log lines", async () => {
    const { part, stack } = await merged(4);
    const last = await give(4, ash(), 3);
    await tell(last, ash());
    await hand(world.playerA, stack, wren(), ash(), 8);
    expect(await stored(stack)).toBeUndefined();
    expect(await stored(last)).toMatchObject({ qty: 11 });
    expect((await linesWith(world.playerB, nameOf(4))).map((e) => e.target_id)).toEqual(expect.arrayContaining([part, stack, last]));
    await undo('inventory.tell', last);
    await noPlayerReads(nameOf(4), powerOf(4));
  });

  it("L5: the line's own tell made after the stack's: no player reads the truth either", async () => {
    const { stack } = await merged(5, 'stack');
    await undo('inventory.tell', stack);
    await noPlayerReads(nameOf(5), powerOf(5));
  });

  it('L6: more told of the stack after the merge, and that alone undone: the lines about the name stay the players’', async () => {
    const { stack } = await merged(6);
    const before = await idsWith(world.playerB, nameOf(6));
    await tell(stack, wren(), 'everything');
    expect(await linesWith(world.playerB, powerOf(6))).not.toEqual([]);
    await undo('inventory.tell', stack);
    expect(await stored(stack)).toMatchObject({ name: nameOf(6) });
    await noPlayerReads(powerOf(6));
    for (const person of [world.playerA, world.playerB]) expect(await idsWith(person, nameOf(6))).toEqual(expect.arrayContaining(before));
  });

  it("L7: a tell undone and made again before the merge: the players read the merged line's own tell", async () => {
    const part = await give(7, ash(), 2);
    const stack = await give(7, wren(), 6);
    await tell(part, ash());
    await tell(stack, wren());
    await undo('inventory.tell', stack);
    await tell(stack, wren());
    await hand(world.playerB, part, ash(), wren(), 2);
    expect(await stored(stack)).toMatchObject({ qty: 8, name: nameOf(7) });
    const told = await newest('inventory.tell', part);
    for (const person of [world.playerA, world.playerB]) expect(await idsWith(person, nameOf(7))).toContain(told);
  });

  it('L8: two lines with not the same told of them do not join, and each keeps its own log lines', async () => {
    const part = await give(8, ash(), 2);
    const stack = await give(8, wren(), 6);
    await tell(part, ash());
    await tell(stack, wren());
    await undo('inventory.tell', stack);
    await hand(world.playerB, part, ash(), wren(), 2);
    expect([await stored(part), await stored(stack)]).toMatchObject([{ qty: 2, name: nameOf(8) }, { qty: 6, name: faceOf(8) }]);
    for (const person of [world.playerA, world.playerB]) {
      const read = await linesWith(person, nameOf(8));
      expect(read.map((e) => e.target_id)).toContain(part);
      expect(read.map((e) => e.target_id)).not.toContain(stack);
    }
  });

  it('L9: a meal, a counted find and a used power of the merged line: their log lines hold the truth for no player', async () => {
    const part = await give(9, ash(), 3);
    const stack = await give(9, wren(), 6);
    await tell(part, ash(), 'everything');
    const { meal, xp } = await usedByAsh(9, part, 1);
    expect((await linesWith(world.playerA, nameOf(9))).map((e) => e.target_id)).toEqual(expect.arrayContaining([part, meal, xp, world.ashId]));
    await tell(stack, wren(), 'everything');
    await hand(world.playerB, part, ash(), wren(), 2);
    expect(await stored(stack)).toMatchObject({ qty: 8 });
    await undo('inventory.tell', stack);
    await noPlayerReads(nameOf(9), powerOf(9));
    expect((await linesWith(world.gm, nameOf(9))).map((e) => e.target_id)).toEqual(expect.arrayContaining([part, meal, xp, world.ashId]));
    await undoEvent(await undoOf('inventory.tell', stack));
    expect((await linesWith(world.playerA, nameOf(9))).map((e) => e.target_id)).toEqual(expect.arrayContaining([part, meal, xp, world.ashId]));
  });

  it('L10: the same for a part that was split off the stack, and it comes back as the stack stands', async () => {
    const { stack, part } = await splitOff(10);
    await tell(part, ash(), 'everything');
    const { meal, xp } = await usedByAsh(10, part, 2);
    await tell(stack, wren(), 'everything');
    await hand(world.playerB, part, ash(), wren(), 1);
    expect(await stored(part)).toBeUndefined();
    expect((await linesWith(world.playerA, nameOf(10))).map((e) => e.target_id)).toEqual(expect.arrayContaining([part, meal, xp, world.ashId]));
    await undo('inventory.tell', stack);
    await noPlayerReads(nameOf(10), powerOf(10));
    await undo('inventory.move', stack, world.playerB);
    expect(await stored(part)).toMatchObject({ qty: 1, name: faceOf(10), revealed_fields: [] });
    await noPlayerReads(nameOf(10), powerOf(10));
  });

  it('L11: a part split off and handed back, with the name told of the whole stack once: the same', async () => {
    const stack = await give(11, wren(), 6);
    await tell(stack, wren(), 'everything');
    const part = await split(11, stack);
    expect(await stored(part)).toMatchObject({ name: nameOf(11) });
    await hand(world.playerB, part, ash(), wren(), 2);
    // The Undo of the tell is refused after a split, so the GM hides it.
    await hideAll(stack);
    await noPlayerReads(nameOf(11), powerOf(11));
    // Nor can the hand-over be undone then.
    expect(await tryUndo(await newest('inventory.move', stack), world.playerB)).toMatchObject({ ok: false });
    expect(await stored(part)).toBeUndefined();
  });

  it('L12: the Undo undone and undone again: the lines are the GM’s again', async () => {
    const { stack } = await merged(12);
    await undo('inventory.tell', stack);
    const back = await undoEvent(await undoOf('inventory.tell', stack));
    expect(await linesWith(world.playerB, nameOf(12))).not.toEqual([]);
    await undoEvent(back);
    expect(await stored(stack)).toMatchObject({ name: faceOf(12) });
    await noPlayerReads(nameOf(12), powerOf(12));
    expect(await linesWith(world.gm, nameOf(12))).not.toEqual([]);
  });

  it.each(['hidden', 'undone'] as const)('L13: a part that joined its stack when its condition ended, the tell %s: no player reads the truth', async (how) => {
    const n = how === 'hidden' ? 13 : 14;
    const stack = await give(n, wren(), 6);
    if (how === 'hidden') await tell(stack, wren(), 'everything');
    const part = await ok(world.playerA, markCondition, { line: { id: stack, carrier: wren() }, qty: 1, condition: { name: 'Bent', words: '' } });
    expect(part).not.toBe(stack);
    // The Undo of a tell is refused after a split, so there each is told on its own.
    if (how === 'undone') for (const line of [part, stack]) await tell(line, wren(), 'everything');
    const conditions = (await stored(part))!.conditions as { id: string }[];
    expect(await ok(world.playerA, endCondition, { line: { id: part, carrier: wren() }, conditionId: conditions[0]!.id })).toBe(stack);
    expect(await stored(part)).toBeUndefined();
    if (how === 'hidden') await hideAll(stack);
    else await undo('inventory.tell', stack);
    await noPlayerReads(nameOf(n), powerOf(n));
    const removal = must(await world.admin.from('events').select('id').eq('target_id', part).is('after', null).limit(1))[0]!.id as string;
    const byPlayer = await runCommand(registry, asDb(world.playerA), await userOf(world.playerA), undoChange, { campaignId: world.campaignId, eventId: removal, authorUserId: world.playerA.id });
    expect(byPlayer.ok).toBe(false);
    expect(await tryUndo(removal, world.playerA)).toMatchObject({ ok: true });
    expect(await stored(part)).toMatchObject({ qty: 1, name: faceOf(n), revealed_fields: [] });
    await noPlayerReads(nameOf(n), powerOf(n));
  });

  it('L14: a part put back by the Undo of its split: once the name is taken back, no player reads the truth', async () => {
    const stack = await give(15, wren(), 6);
    await tell(stack, wren(), 'everything');
    const part = await split(15, stack);
    await undo('inventory.move', stack, world.playerA);
    expect(await stored(part)).toBeUndefined();
    const taken = await tryUndo(await newest('inventory.tell', stack), world.gm);
    if (!taken.ok) await hideAll(stack);
    expect(await stored(stack)).toMatchObject({ qty: 6, name: faceOf(15) });
    await noPlayerReads(nameOf(15), powerOf(15));
  });
});
