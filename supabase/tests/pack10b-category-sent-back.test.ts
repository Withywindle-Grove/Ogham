// Pack 10b database fixes (supabase/migrations/20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql; spec
// docs/specs/pack-tab-make-give-reveal.md; hard rules 4 and 5). Tests on what the database stores and sends, never on
// what a screen draws. TEST project or a local stack only; invented names (Wenna's party: Wren and Ash; a Tarnished band
// that is truly the Ring of the stilled pond, category "magic-ring"; Grey-fletched arrows that are truly Heron arrows,
// category "magic-arrows"; a Bone whistle Wenna made).
//
// Purposes, each a test below:
//   A. The true category stays hidden until "magic" is told (MG-4 ⚑ 1, #1034). A leak scan per path: no read of a
//      player's holds "magic-ring" (or "magic-arrows") while "magic" is hidden.
//   A1 The line's copy: a hidden magic ring arrives with the face's category ("ring"), column and copy; the player's
//      line_true_categories read is empty; the GM's names "magic-ring".
//   A2 The library: the player's read of the entry (public.campaign_library) carries the face's category.
//   A3 Tell and its Undo: telling "magic" puts "magic-ring" on the line; the Undo puts "ring" back exactly.
//   A4 Hide (untell) and its Undo: with the true name told, hiding "magic" puts "ring" back, and no read of the
//      player's (row or log) holds "magic-ring" while the hide stands; the Undo of the hide puts "magic-ring" back.
//   A5 A give: part of a hidden stack handed to Ash: the part's row and its log lines, read by Ash's player, carry the face.
//   A6 The Party stash's rows: the ring put in the stash, read by both players, carries the face.
//   A7 A divide's moved line: the stash's arrows divided to Ash, read by Ash's player (row and log), carry the face.
//   A8 The hoard hand-out (find.give): the ring sent to Wren from a place arrives with the face's category.
//   A9 Hiding the true name again on a line whose spark is still told keeps its true category, and its face's name is
//      the appearsAs words as before.
//   A10 The hidden arrows added twice to one carrier still join one stack (the face's category on both).
//   A11 A part split off after "magic" was told keeps the true category.
//   A12 No whole answer of a player's reads (scene_for_players, pack_for_players, player_tab_for_players, log_names)
//      holds the true category or name while nothing is told (the setting's category list left out).
//   B. Send back's word, the owner and the GM only (MG-3 #1033, B1).
//   B1 The GM sends back Wenna's Bone whistle with a word: the line is gone, logged as inventory.decline; the owner reads
//      the word (trimmed); the GM reads it; the other player does not, by the function or by the log, and no log line
//      holds the word.
//   B2 The same request sent again changes nothing twice: one word.
//   B3 A player can't send a line back (refused, the line stays); an empty word keeps no word.
//   B4 Undo of the decline brings the line back, with no word, and the word is no longer read.
//   C. A hide also hides earlier log lines that held what was told (review of PR 1060, finding 2): the ring's true name
//      told, the ring removed, the removal undone, the true name hidden: no read of the player's (row or log) holds the
//      true name; the GM still reads every line.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { addItem, moveItem, removeItem, tellItem, untellItem, type CarrierRef, type InventoryLine } from '../../src/modules/inventory/inventory.ts';
import { divideStash } from '../../src/modules/inventory/stashDivide.ts';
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
/** A tagged connection for this person, as the app's runCommand makes, with its request id. */
function tagged(person: Person, type: string, requestId: string = crypto.randomUUID()) {
  return { db: taggedDb(person.db as unknown as Db, { type, level: 'simple', requestId }) as unknown as Person['db'], requestId };
}

let stashId = '';
let packId = '';
let placeId = '';
let entries: Record<string, string> = {};
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const ash = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.ashId, locationId: null, ownerUserId: world.playerB.id, archived: false });
const stash = (): CarrierRef => ({ campaignId: world.campaignId, actorId: null, locationId: stashId, ownerUserId: null, archived: false });
const refOf = (line: { id: string; version?: number }, carrier: CarrierRef) => ({ id: line.id, carrier });

const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0];
type LogLine = { id: string; type: string; request_id: string | null; target_id: string; before: unknown; after: unknown; reverts_event_id: string | null };
const eventsOn = async (person: Person, target: string) =>
  must(await person.db.from('events').select('id, type, request_id, target_id, before, after, reverts_event_id').eq('campaign_id', world.campaignId).eq('target_id', target).order('seq')) as LogLine[];
/** What a player can read of a line: the row, and every log line on it. */
const sees = async (person: Person, lineId: string) => JSON.stringify({ line: (await lineRow(person, lineId)) ?? null, log: await eventsOn(person, lineId) });

const RING_SECRETS = ['magic-ring', 'Ring of the stilled pond', 'The pond stills around it'];
const ARROW_SECRETS = ['magic-arrows', 'Heron arrows'];
const leaksIn = (value: unknown, secrets: readonly string[] = [...RING_SECRETS, ...ARROW_SECRETS]) =>
  secrets.filter((word) => (typeof value === 'string' ? value : JSON.stringify(value)).includes(word));

const pack = async (key: string, carrier: CarrierRef = wren(), qty = 1) =>
  ok(as(world.gm, addItem, { carrier, item: { libraryEntryId: entries[key]!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty, howGot: 'found' }));
const trueCategories = async (person: Person) =>
  must(await person.db.rpc('line_true_categories', { campaign: world.campaignId })) as { line_id: string; category: string }[];
const categoryOf = async (person: Person, id: string) => {
  const row = await lineRow(person, id);
  return { column: row.category as string, copy: (row.item_data as { category?: unknown }).category };
};
const lastOfType = async (lineId: string, type: string) => (await eventsOn(world.gm, lineId)).filter((e) => e.type === type).pop()!;
const undo = (eventId: string) => ok(as(world.gm, undoChange, { campaignId: world.campaignId, eventId, authorUserId: world.gm.id }));

beforeAll(async () => {
  world = await buildWorld();
  stashId = must(await world.admin.from('locations').select('id').eq('campaign_id', world.campaignId).eq('kind', 'stash').single()).id as string;
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Stilled Pond Rules' },
      rulesSets: [
        {
          id: 'pond-rules',
          name: 'Pond rules',
          itemCategories: [
            { id: 'magic-ring', name: 'Rings of power', singular: 'Ring', unidentified: true },
            { id: 'magic-arrows', name: 'Arrows of power', unidentified: true },
          ],
        },
      ],
      items: [
        { id: 'ring-07', name: 'Ring of the stilled pond', category: 'magic-ring', slot: 'worn', appearsAs: 'Tarnished band', description: 'The pond stills around it.' },
        { id: 'arrows-03', name: 'Heron arrows', category: 'magic-arrows', stack: 20, appearsAs: 'Grey-fletched arrows' },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await ok(as(world.gm, importPack, { pack: read.pack }));
  await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId));
  entries = Object.fromEntries(rows.map((r) => [r.pack_entry_id as string, r.id as string]));
  placeId = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: 'The Still Pond', created_by: world.gm.id }).select('id').single()).id as string;
}, 300_000);

afterAll(async () => {
  await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId).eq('pack_id', packId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('A. the true category stays hidden until "magic" is told (MG-4 ⚑ 1)', () => {
  it("A1: the line's copy carries the face's category; only the GM's own read names the true one", async () => {
    const ring = await pack('ring-07');
    expect(await categoryOf(world.playerA, ring.id)).toEqual({ column: 'ring', copy: 'ring' });
    expect(leaksIn(await sees(world.playerA, ring.id))).toEqual([]);
    expect(leaksIn(await sees(world.playerB, ring.id))).toEqual([]);
    expect(await trueCategories(world.playerA)).toEqual([]);
    expect((await trueCategories(world.gm)).find((r) => r.line_id === ring.id)?.category).toBe('magic-ring');
  });

  it("A2: the player's read of the entry carries the face's category", async () => {
    await pack('ring-07');
    const library = must(await world.playerA.db.rpc('campaign_library', { campaign: world.campaignId, packs: [packId] })) as { kind: string; pack_entry_id: string; data: Record<string, unknown> }[];
    const entry = library.find((r) => r.pack_entry_id === 'ring-07');
    expect(entry).toBeDefined();
    expect(entry!.data.category).toBe('ring');
    // The items the player reads; the rules set's category list is the setting's, read by every player.
    expect(leaksIn(library.filter((r) => r.kind === 'item'))).toEqual([]);
  });

  // Runs before any test tells a fact, so every line in the campaign is still its face.
  it("A12: no whole answer of a player's reads (the Scene, the Pack, the Player tab, the log's names) holds the truth", async () => {
    const ring = await pack('ring-07');
    // The rules set's category list is the setting's, read by every player: left out of the scan.
    const withoutCategoryList = (value: unknown) => JSON.stringify(value, (key, v) => (key === 'itemCategories' ? undefined : v));
    for (const [fn, args] of [
      ['scene_for_players', { campaign: world.campaignId }],
      ['pack_for_players', { campaign: world.campaignId }],
      ['player_tab_for_players', { campaign: world.campaignId }],
      ['log_names', { campaign: world.campaignId }],
    ] as const) {
      const answer = must(await world.playerA.db.rpc(fn, args));
      expect(leaksIn(withoutCategoryList(answer)), fn).toEqual([]);
    }
    expect(JSON.stringify(must(await world.playerA.db.rpc('scene_for_players', { campaign: world.campaignId })))).toContain(ring.id);
  });

  it('A3: telling "magic" puts the true category on the line; its Undo puts the face back exactly', async () => {
    const ring = await pack('ring-07');
    const before = await lineRow(world.gm, ring.id);
    await ok(as(world.gm, tellItem, { line: refOf(ring, wren()), fact: 'magic' }));
    expect(await categoryOf(world.playerA, ring.id)).toEqual({ column: 'magic-ring', copy: 'magic-ring' });
    await undo((await lastOfType(ring.id, 'inventory.tell')).id);
    const after = await lineRow(world.gm, ring.id);
    expect({ category: after.category, item_data: after.item_data, revealed_fields: after.revealed_fields }).toEqual({
      category: before.category, item_data: before.item_data, revealed_fields: before.revealed_fields,
    });
  });

  it('A4: with the true name told, hiding "magic" puts the face back and no read of the player\'s holds it; its Undo puts the true one back', async () => {
    const ring = await pack('ring-07');
    await ok(as(world.gm, tellItem, { line: refOf(ring, wren()), fact: 'name' }));
    expect(await categoryOf(world.playerA, ring.id)).toEqual({ column: 'magic-ring', copy: 'magic-ring' });
    await ok(as(world.gm, untellItem, { line: refOf(ring, wren()), fact: 'magic' }));
    expect(await categoryOf(world.playerA, ring.id)).toEqual({ column: 'ring', copy: 'ring' });
    for (const person of [world.playerA, world.playerB]) expect(leaksIn(await sees(person, ring.id), ['magic-ring'])).toEqual([]);
    expect(leaksIn(await sees(world.gm, ring.id), ['magic-ring'])).toEqual(['magic-ring']);
    await undo((await lastOfType(ring.id, 'inventory.untell')).id);
    expect(await categoryOf(world.playerA, ring.id)).toEqual({ column: 'magic-ring', copy: 'magic-ring' });
  });

  it("A5: part of a hidden stack handed to Ash: the part's row and log, read by Ash's player, carry the face", async () => {
    const arrows = await pack('arrows-03', wren(), 6);
    expect(await categoryOf(world.playerA, arrows.id)).toEqual({ column: 'arrows', copy: 'arrows' });
    const part = (await ok(as(world.playerA, moveItem, { line: refOf(arrows, wren()), to: ash(), qty: 2, of: 6 }))) as InventoryLine;
    expect(await categoryOf(world.playerB, part.id)).toEqual({ column: 'arrows', copy: 'arrows' });
    expect(leaksIn(await sees(world.playerB, part.id))).toEqual([]);
    expect(leaksIn(await sees(world.playerA, arrows.id))).toEqual([]);
  });

  it("A6: the ring in the Party stash: both players' reads of its row carry the face", async () => {
    const ring = await pack('ring-07', stash());
    for (const person of [world.playerA, world.playerB]) {
      expect(await categoryOf(person, ring.id)).toEqual({ column: 'ring', copy: 'ring' });
      expect(leaksIn(await sees(person, ring.id))).toEqual([]);
    }
  });

  it("A7: the stash's arrows divided to Ash: the moved line and its log, read by Ash's player, carry the face", async () => {
    const arrows = await pack('arrows-03', stash(), 4);
    const coins = must(await world.admin.from('purses').select('coins').eq('location_id', stashId).single()).coins as Record<string, number>;
    await ok(as(world.playerA, divideStash, { stash: stash(), sharers: [world.wrenId, world.ashId], things: [{ lineId: arrows.id, to: world.ashId }], seenCoins: coins }));
    expect((await lineRow(world.playerB, arrows.id)).actor_id).toBe(world.ashId);
    expect(await categoryOf(world.playerB, arrows.id)).toEqual({ column: 'arrows', copy: 'arrows' });
    expect(leaksIn(await sees(world.playerB, arrows.id))).toEqual([]);
  });

  it('A8: the ring sent to Wren from a place (find.give) arrives with the face\'s category', async () => {
    const { db, requestId } = tagged(world.gm, 'find.give');
    must(await db.rpc('give_find', { campaign: world.campaignId, to_actor: world.wrenId, place: placeId, things: [{ libraryEntryId: entries['ring-07'], qty: 1 }], coins: {}, rows: ['0:thing'] }));
    const made = must(await world.admin.from('events').select('target_id').eq('request_id', requestId).eq('target_table', 'inventory_lines').is('before', null)) as { target_id: string }[];
    expect(made).toHaveLength(1);
    expect(await categoryOf(world.playerA, made[0]!.target_id)).toEqual({ column: 'ring', copy: 'ring' });
    expect(leaksIn(await sees(world.playerA, made[0]!.target_id))).toEqual([]);
  });

  it('A10: the hidden arrows added twice to one carrier join one stack, its face kept', async () => {
    const first = await pack('arrows-03', ash(), 6);
    const had = (await lineRow(world.gm, first.id)).qty as number;
    const second = await pack('arrows-03', ash(), 6);
    expect(second.id).toBe(first.id);
    expect(await lineRow(world.gm, first.id)).toMatchObject({ qty: had + 6, category: 'arrows' });
  });

  it('A11: "magic" told on six arrows, two handed to Ash: the part keeps the true category', async () => {
    const arrows = await pack('arrows-03', wren(), 6);
    await ok(as(world.gm, tellItem, { line: refOf(arrows, wren()), fact: 'magic' }));
    const part = (await ok(as(world.playerA, moveItem, { line: refOf(await lineRow(world.gm, arrows.id), wren()), to: ash(), qty: 2, of: 6 }))) as InventoryLine;
    expect(await categoryOf(world.playerB, part.id)).toEqual({ column: 'magic-arrows', copy: 'magic-arrows' });
  });

  it('A9: hiding the true name again with the spark told keeps the true category and the face\'s words', async () => {
    const ring = await pack('ring-07');
    await ok(as(world.gm, tellItem, { line: refOf(ring, wren()), fact: 'name' }));
    await ok(as(world.gm, untellItem, { line: refOf(ring, wren()), fact: 'name' }));
    expect(await lineRow(world.playerA, ring.id)).toMatchObject({ name: 'Tarnished band', identified: false, revealed_fields: ['magic'], category: 'magic-ring' });
  });
});

describe("B. Send back's word, the owner and the GM only (MG-3 B1)", () => {
  /** A player's one-off that waits for the GM, as one added before #1825 does. */
  const madeThing = async () => {
    const made = await ok(as(world.playerA, addItem, { carrier: wren(), item: { libraryEntryId: null, name: 'Bone whistle', category: 'gear', weightCoin: 1, slots: null, stack: 1 }, qty: 1, howGot: 'found' }));
    must(await world.admin.from('inventory_lines').update({ approval: 'pending' }).eq('id', made.id).select('id'));
    return made;
  };
  const words = async (person: Person) => must(await person.db.rpc('sent_back_words', { campaign: world.campaignId })) as { event_id: string; word: string }[];
  const decline = (person: Person, line: string, word: string, requestId?: string) => {
    const { db } = tagged(person, 'inventory.decline', requestId);
    return db.rpc('decline_item', { line, word });
  };
  /** A call that answers nothing (void) and must not fail. */
  const done = (answer: { error: unknown }) => {
    if (answer.error) throw answer.error;
  };
  const WORD = 'too light for a whistle that loud';

  it('B1: the owner and the GM read the word; the other player does not, by the function or the log', async () => {
    const whistle = await madeThing();
    expect((await lineRow(world.gm, whistle.id)).approval).toBe('pending');
    done(await decline(world.gm, whistle.id, `  ${WORD}\n`));
    expect(await lineRow(world.gm, whistle.id)).toBeUndefined();
    const gone = (await eventsOn(world.gm, whistle.id)).find((e) => e.after === null)!;
    expect(gone.type).toBe('inventory.decline');
    expect(gone.before).toMatchObject({ name: 'Bone whistle' });
    for (const person of [world.playerA, world.playerB, world.gm]) expect(JSON.stringify(await eventsOn(person, whistle.id))).not.toContain(WORD);
    expect((await words(world.playerA)).filter((w) => w.event_id === gone.id)).toEqual([{ event_id: gone.id, word: WORD }]);
    expect((await words(world.gm)).filter((w) => w.event_id === gone.id)).toEqual([{ event_id: gone.id, word: WORD }]);
    expect(JSON.stringify(await words(world.playerB))).not.toContain(WORD);
  });

  it('B2: the same request sent again changes nothing twice', async () => {
    const whistle = await madeThing();
    const requestId = crypto.randomUUID();
    done(await decline(world.gm, whistle.id, 'once', requestId));
    done(await decline(world.gm, whistle.id, 'once', requestId));
    const gone = (await eventsOn(world.gm, whistle.id)).filter((e) => e.after === null);
    expect(gone).toHaveLength(1);
    expect((await words(world.gm)).filter((w) => w.event_id === gone[0]!.id)).toHaveLength(1);
  });

  it("B3: a player can't send a line back; an empty word keeps no word", async () => {
    const whistle = await madeThing();
    const refused = await decline(world.playerA, whistle.id, 'mine');
    expect(refused.error?.code).toBe('42501');
    expect(await lineRow(world.gm, whistle.id)).toBeDefined();
    const before = (await words(world.gm)).length;
    done(await decline(world.gm, whistle.id, '   '));
    expect(await lineRow(world.gm, whistle.id)).toBeUndefined();
    expect(await words(world.gm)).toHaveLength(before);
  });

  it('B4: Undo brings the line back with no word, and the word is no longer read', async () => {
    const whistle = await madeThing();
    done(await decline(world.gm, whistle.id, 'not yet'));
    const gone = (await eventsOn(world.gm, whistle.id)).find((e) => e.after === null)!;
    expect((await words(world.playerA)).some((w) => w.event_id === gone.id)).toBe(true);
    await undo(gone.id);
    const back = await lineRow(world.gm, whistle.id);
    expect(back).toMatchObject({ name: 'Bone whistle', approval: 'pending' });
    expect(JSON.stringify(back)).not.toContain('not yet');
    expect((await words(world.playerA)).some((w) => w.event_id === gone.id)).toBe(false);
    expect((await words(world.gm)).some((w) => w.event_id === gone.id)).toBe(false);
  });
});

describe('C. a hide also hides earlier log lines that held what was told (review of PR 1060, finding 2)', () => {
  it('C1: told, removed, the removal undone, then hidden: no read of the player\'s holds the true name; the GM reads them', async () => {
    const ring = await pack('ring-07');
    await ok(as(world.gm, tellItem, { line: refOf(ring, wren()), fact: 'name' }));
    const told = await lineRow(world.gm, ring.id);
    await ok(as(world.playerA, removeItem, { line: refOf(told, wren()), qty: 1, of: 1 }));
    await undo((await lastOfType(ring.id, 'inventory.remove')).id);
    // The Undo brings the ring back told, as it was before the removal (#1510).
    expect(await lineRow(world.gm, ring.id)).toMatchObject({ identified: true, name: 'Ring of the stilled pond' });
    // Before the hide, the removal's line holds the true name for the player (it was told then).
    expect(leaksIn(await sees(world.playerA, ring.id), ['Ring of the stilled pond'])).toEqual(['Ring of the stilled pond']);
    await ok(as(world.gm, untellItem, { line: refOf(ring, wren()), fact: 'name' }));
    for (const person of [world.playerA, world.playerB]) expect(leaksIn(await sees(person, ring.id), ['Ring of the stilled pond'])).toEqual([]);
    const gmLog = await eventsOn(world.gm, ring.id);
    expect(gmLog.map((e) => e.type)).toEqual(expect.arrayContaining(['inventory.remove', 'inventory.tell', 'inventory.untell']));
    // A line after the hide (a move to Ash) stays the players'.
    await ok(as(world.playerA, moveItem, { line: refOf(await lineRow(world.gm, ring.id), wren()), to: ash(), qty: 1, of: 1 }));
    expect((await eventsOn(world.playerB, ring.id)).some((e) => e.type === 'inventory.move')).toBe(true);
  });
});
