// #1585 (hard rule 5; docs/09-decisions-log.md, Standing rulings, 2026-10-21: a note takes the stricter of its line's
// and its character's visibility): a note on a log line follows that line's visibility when it is READ, not only when it
// is written. Some lines are stored as everyone's and hidden only when read (private.gm_only_event,
// private.status_line_hidden); a note copies the stored audience. Tests on what the database sends, never on what a
// screen draws. A test database only (never the main project); invented names (Wren carries the Ring of the still pool,
// a plain silver ring to players; the Fen lure, "Restless" to players).
//
// Purposes, each a test below:
//   For each of four notes by the GM (on the line of a hidden item's look; on a line that holds a status's hidden name;
//   on a tell that the GM took back after the note was written; on the log line of a hidden note):
//     - the set-up holds: the note is stored as everyone's, and no player reads the line it stands on;
//     - no player reads the note;
//     - no player reads the note's own log lines (its add, and its edit with the old and the new words);
//     - the GM reads the note and its log lines.
//   A player's own note, on a line hidden since, is hidden from the other player and from its writer too.
//   A player can't add a note to a line they may not read, and is told the same as for a line that doesn't exist.
//   Before the tell was taken back, both players read the note on it.
//   The log lines of a note that is gone (the app never deletes one; only the service key can) are read by no player.
//   When a hidden line opens to players again (the Undo of the hide), its note and the note's log lines open with it.
//   A note on an open line, on an owner's line and on a group's line, and a note on no line, read as before.
//   A note's edit is undone from the log: the old words are back, and the Undo's own line has the note's readers.
//   A long chain of notes, each on the last one's log line, still reads: the log is never made unreadable by it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { addNote, editNote, type Note } from '../../src/core/notes.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { toCharacterRef, type CharacterRef } from '../../src/modules/characters/commands.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { addStatus, hideStatusPart, showStatusPart, type CharacterStatus, type Condition } from '../../src/modules/expedition/statusPlay.ts';
import { addItem, editItemLook, tellItem, untellItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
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

/** Longer than a rule that asks itself once per note can follow: that one failed between 500 and 700 (22 Dec 2026). */
const CHAIN = 800;
const FEN_LURE = { id: 'fen-lure', name: 'Fen lure', appearsAs: 'Restless', gmOnly: ['name'] };

let packId = '';
let ringEntry = '';
let wren: CharacterRef;
const wrens = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });

const giveRing = async () =>
  ok(
    as(world.gm, addItem, {
      carrier: wrens(),
      item: { libraryEntryId: ringEntry, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 },
      qty: 1,
      howGot: 'found',
    }),
  );
/** The newest log line of a type on a row, as the database keeps it. */
const lineOf = async (table: string, target: string, type: string) =>
  must(
    await world.admin.from('events').select('id, audience').eq('campaign_id', world.campaignId).eq('target_table', table).eq('target_id', target).eq('type', type).order('seq', { ascending: false }).limit(1).single(),
  ) as { id: string; audience: string };
const noteOn = async (person: Person, line: string, text: string) => ok(as(person, addNote, { campaignId: world.campaignId, text, annotatesEventId: line }));
const reworded = async (note: Note, text: string) => ok(as(world.gm, editNote, { note, text }));

const players = () => [
  { who: 'player A, who plays Wren', person: world.playerA },
  { who: 'player B, who plays Ash', person: world.playerB },
];
const readsLine = async (person: Person, line: string) => must(await person.db.from('events').select('id').eq('id', line)).length === 1;
const readsNote = async (person: Person, note: string) => must(await person.db.from('notes').select('id').eq('id', note)).length === 1;
/** The types of a note's own log lines this person reads, oldest first. */
const noteLines = async (person: Person, note: string) =>
  (must(await person.db.from('events').select('type').eq('target_table', 'notes').eq('target_id', note).order('seq')) as { type: string }[]).map((e) => e.type);

/** A note, and the line it stands on. */
type Noted = { note: string; line: string };
let onLook: Noted;
let onStatus: Noted;
let onTell: Noted;
let onHiddenNote: Noted;
let playersOnTell: Noted;
/** What both players read of the note on the tell while the tell stood. */
let tellNoteWhileOpen: { who: string; note: boolean; lines: string[] }[] = [];
let hideLine = '';
/** A GM's note on the look's line, taken out with the service key. */
let goneNote = '';

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Mill Pond Notes' },
      rulesSets: [{ id: 'mill-rules', name: 'Mill rules', itemCategories: [{ id: 'ring', name: 'Rings', singular: 'Ring', unidentified: true }] }],
      items: [{ id: 'still-ring', name: 'Ring of the still pool', category: 'ring', slot: 'worn', appearsAs: 'Plain silver ring', description: 'Water stills around it.' }],
      conditions: [FEN_LURE],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await ok(as(world.gm, importPack, { pack: read.pack }));
  await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
  ringEntry = must(await world.gm.db.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', 'still-ring').single()).id as string;
  wren = toCharacterRef(must(await world.admin.from('actors').select('*').eq('id', world.wrenId).single()) as Parameters<typeof toCharacterRef>[0]);
  await ok(as(world.gm, startExpedition, { campaignId: world.campaignId, mode: 'dungeon' }));

  // 1. The GM changes a hidden item's look, and notes that line; the note is reworded once.
  const ring = await giveRing();
  await ok(as(world.gm, editItemLook, { line: { id: ring.id, carrier: wrens() }, appearsAs: 'Green ring', noticed: 'Cold to the touch.' }));
  const look = await lineOf('inventory_lines', ring.id, 'inventory.editLook');
  const lookNote = await noteOn(world.gm, look.id, 'It is the ring of the still pool.');
  await reworded(lookNote, 'It is the ring of the still pool, from the mill.');
  onLook = { note: lookNote.id, line: look.id };

  // 2. A status's hidden name is shown, then hidden again; the GM notes the show's line, which holds the true name.
  const condition: Condition = { id: FEN_LURE.id, name: FEN_LURE.name, icon: null, stacks: false, levels: null, defaultRounds: null, note: null };
  const status = (await ok(
    as(world.gm, addStatus, { target: { campaignId: world.campaignId, characters: [wren], secret: false }, status: { name: FEN_LURE.name, condition, timer: null, secret: false } }),
  ))[0] as CharacterStatus;
  const shown = await ok(as(world.gm, showStatusPart, { character: wren, status, part: 'name' }));
  const showLine = await lineOf('character_statuses', status.id, 'status.show');
  await ok(as(world.gm, hideStatusPart, { character: wren, status: shown, part: 'name' }));
  const statusNote = await noteOn(world.gm, showLine.id, 'The lure is what calls Wren.');
  await reworded(statusNote, 'The lure is what calls Wren at dusk.');
  onStatus = { note: statusNote.id, line: showLine.id };

  // 3. The GM tells an item's true name; the GM and player A note that line; then the GM takes the tell back.
  const told = await giveRing();
  await ok(as(world.gm, tellItem, { line: { id: told.id, carrier: wrens() }, fact: 'name' }));
  const tell = await lineOf('inventory_lines', told.id, 'inventory.tell');
  const tellNote = await noteOn(world.gm, tell.id, 'The miller lost it in the pool.');
  await reworded(tellNote, 'The miller lost it in the still pool.');
  onTell = { note: tellNote.id, line: tell.id };
  playersOnTell = { note: (await noteOn(world.playerA, tell.id, 'So that is the still pool ring.')).id, line: tell.id };
  tellNoteWhileOpen = await Promise.all(players().map(async ({ who, person }) => ({ who, note: await readsNote(person, tellNote.id), lines: await noteLines(person, tellNote.id) })));
  await ok(as(world.gm, untellItem, { line: { id: told.id, carrier: wrens() }, fact: 'everything' }));
  hideLine = (await lineOf('inventory_lines', told.id, 'inventory.untell')).id;

  // 4. The GM notes the first note's own log line.
  const lookNoteLine = await lineOf('notes', lookNote.id, 'note.add');
  const second = await noteOn(world.gm, lookNoteLine.id, 'The mill is the one by the ford.');
  await reworded(second, 'The mill is the old one by the ford.');
  onHiddenNote = { note: second.id, line: lookNoteLine.id };

  // 5. A note whose row is gone while its log lines stay.
  goneNote = (await noteOn(world.gm, look.id, 'The mill burned twice.')).id;
  must(await world.admin.from('notes').delete().eq('id', goneNote).select('id'));
}, 300_000);

afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('the set-up (#1585)', () => {
  // Purpose: the lines are the kind the ticket names: a note on one is stored as everyone's, and no player reads the
  // line itself; else the tests below would pass for another reason.
  it('each hidden line has a note stored as everyone’s, and no player reads the line of an item or a status', async () => {
    for (const { note } of [onLook, onStatus, onTell, onHiddenNote, playersOnTell]) {
      expect(must(await world.admin.from('notes').select('audience, reveal_at').eq('id', note).single())).toEqual({ audience: 'all', reveal_at: 'now' });
    }
    for (const { who, person } of players()) {
      for (const { line } of [onLook, onStatus, onTell]) expect(await readsLine(person, line), who).toBe(false);
    }
    for (const { line } of [onLook, onStatus, onTell, onHiddenNote]) expect(await readsLine(world.gm, line)).toBe(true);
  });

  // Purpose: a note on an open tell is everyone's, until the tell is taken back.
  it('while the tell stood, both players read the GM’s note on it and the note’s log lines', () => {
    expect(tellNoteWhileOpen).toEqual(players().map(({ who }) => ({ who, note: true, lines: ['note.add', 'note.edit'] })));
  });
});

describe.each([
  { what: 'on the line of a hidden item’s look', at: () => onLook },
  { what: 'on a line that holds a status’s hidden name', at: () => onStatus },
  { what: 'on a tell taken back after the note was written', at: () => onTell },
  { what: 'on the log line of a hidden note', at: () => onHiddenNote },
])('a GM’s note $what (#1585)', ({ at }) => {
  // Purpose: a player who may not read the line does not read the note on it.
  it.fails('no player reads the note',async () => {
    for (const { who, person } of players()) expect(await readsNote(person, at().note), who).toBe(false);
  });

  // Purpose: nor do they read the note's own log lines, which hold its words, old and new.
  it.fails('no player reads the note’s own log lines',async () => {
    for (const { who, person } of players()) expect(await noteLines(person, at().note), who).toEqual([]);
  });

  // Purpose: the GM, who reads the line, reads the note and its log lines.
  it('the GM reads the note and its log lines', async () => {
    expect(await readsNote(world.gm, at().note)).toBe(true);
    expect(await noteLines(world.gm, at().note)).toEqual(['note.add', 'note.edit']);
  });
});

describe('a player and a line they may not read (#1585)', () => {
  // Purpose: a player's own note follows its line too: once the line is hidden, neither the other player nor its
  // writer reads it (its words may repeat what the line said).
  it.fails('a player’s own note, on a line hidden since, is read by no player',async () => {
    for (const { who, person } of players()) {
      expect(await readsNote(person, playersOnTell.note), who).toBe(false);
      expect(await noteLines(person, playersOnTell.note), who).toEqual([]);
    }
  });

  // Purpose: with the note's row gone nothing says which line it was on, so its log lines stay closed, not open.
  it.fails('the log lines of a note that is gone are read by no player',async () => {
    for (const { who, person } of players()) expect(await noteLines(person, goneNote), who).toEqual([]);
  });

  // Purpose: a player can't add a note to a line they may not read, and nothing is written.
  it('a player can’t add a note to it', async () => {
    for (const { line } of [onLook, onStatus, onTell]) {
      const tried = await world.playerA.db.from('notes').insert({ campaign_id: world.campaignId, text: 'What was this?', annotates_event_id: line }).select('id');
      expect(tried.error?.code).toBe('42501');
    }
    expect(must(await world.admin.from('notes').select('id').eq('campaign_id', world.campaignId).eq('text', 'What was this?'))).toEqual([]);
  });

  // Purpose: the refusal doesn't say that a hidden line is there: it is word for word the one for a line that isn't.
  it.fails('the refusal is the same as for a line that doesn’t exist',async () => {
    const tryOn = async (line: string) => {
      const { error } = await world.playerA.db.from('notes').insert({ campaign_id: world.campaignId, text: 'What was this?', annotates_event_id: line }).select('id');
      return { code: error?.code, message: error?.message };
    };
    const none = await tryOn(crypto.randomUUID());
    for (const { line } of [onLook, onStatus, onTell]) expect(await tryOn(line)).toEqual(none);
  });
});

describe('notes that read as before (#1585)', () => {
  /** A log line on Wren with this audience, as the database would keep it. */
  const lineFor = async (audience: Record<string, unknown>) =>
    must(
      await world.admin
        .from('events')
        .insert({
          campaign_id: world.campaignId, type: 'actor.update', level: 'simple', actor_user_id: world.gm.id, target_table: 'actors', target_id: world.wrenId,
          before: null, after: { name: 'Wren of the Lantern Wardens' }, fiat: false, reveal_at: 'now', ...audience,
        })
        .select('id')
        .single(),
    ).id as string;
  const readBy = async (note: string) => ({
    gm: [await readsNote(world.gm, note), await noteLines(world.gm, note)],
    a: [await readsNote(world.playerA, note), await noteLines(world.playerA, note)],
    b: [await readsNote(world.playerB, note), await noteLines(world.playerB, note)],
    outsider: [await readsNote(world.outsider, note), await noteLines(world.outsider, note)],
  });
  const both = [true, ['note.add', 'note.edit']];
  const none = [false, []];

  // Purpose: a note on an open line is everyone's in the campaign, and nobody's outside it.
  it('on an open line: the GM and both players', async () => {
    const note = await noteOn(world.playerA, await lineFor({ audience: 'all' }), 'The heron watches the ford.');
    await reworded(note, 'The heron watches the old ford.');
    expect(await readBy(note.id)).toEqual({ gm: both, a: both, b: both, outsider: none });
  });

  // Purpose: a note on an owner's line is that player's and the GM's.
  it('on an owner’s line: that player and the GM', async () => {
    const note = await noteOn(world.playerB, await lineFor({ audience: 'owner', owner_user_id: world.playerB.id }), 'Ash owes the ferryman.');
    await reworded(note, 'Ash owes the ferryman two bits.');
    expect(await readBy(note.id)).toEqual({ gm: both, a: none, b: both, outsider: none });
  });

  // Purpose: a note on a group's line is that line's readers' and the GM's.
  it('on a group’s line: its readers and the GM', async () => {
    const note = await noteOn(world.playerA, await lineFor({ audience: 'group', group_number: 1, group_user_ids: [world.playerA.id] }), 'We leave by the heron stones.');
    await reworded(note, 'We leave by the three heron stones.');
    expect(await readBy(note.id)).toEqual({ gm: both, a: both, b: none, outsider: none });
  });

  // Purpose: a note on no line is everyone's in the campaign, as before.
  it('on no line: the GM and both players', async () => {
    const note = await ok(as(world.playerB, addNote, { campaignId: world.campaignId, text: 'Bring more rope.' }));
    await reworded(note, 'Bring much more rope.');
    expect(await readBy(note.id)).toEqual({ gm: both, a: both, b: both, outsider: none });
  });

  // Purpose: a note's edit is undone from the log: the old words are back, and the Undo's own line, which holds both
  // wordings, is read by the note's readers and nobody else.
  it('the Undo of a note’s edit puts the old words back, and its line has the note’s readers', async () => {
    const note = await noteOn(world.playerB, await lineFor({ audience: 'owner', owner_user_id: world.playerB.id }), 'Ash hid the key.');
    await reworded(note, 'Ash hid the key under the weir.');
    const edit = await lineOf('notes', note.id, 'note.edit');
    await ok(as(world.gm, undoChange, { campaignId: world.campaignId, eventId: edit.id, authorUserId: world.gm.id }));
    expect(must(await world.playerB.db.from('notes').select('text').eq('id', note.id).single()).text).toBe('Ash hid the key.');
    const lines = ['note.add', 'note.edit', 'event.undo'];
    expect(await readBy(note.id)).toEqual({ gm: [true, lines], a: none, b: [true, lines], outsider: none });
  });

  // Purpose: notes are never deleted, so a member who puts note upon note, each on the last one's log line, must not be
  // able to make the log unreadable for everyone (a rule that asks itself once per note runs out of the database's stack).
  it(`a chain of ${CHAIN} notes, each on the last one's log line, still reads`, async () => {
    let line = await lineFor({ audience: 'all' });
    let note = '';
    for (let i = 1; i <= CHAIN; i += 1) {
      note = (must(await world.playerA.db.from('notes').insert({ campaign_id: world.campaignId, text: `Link ${i}`, annotates_event_id: line }).select('id').single()) as { id: string }).id;
      line = (must(await world.admin.from('events').select('id').eq('target_table', 'notes').eq('target_id', note).single()) as { id: string }).id;
    }
    for (const person of [world.gm, world.playerA, world.playerB]) {
      expect(await readsNote(person, note)).toBe(true);
      // Written straight to the table, with no command's tag: the log's plain name.
      expect(await noteLines(person, note)).toEqual(['notes.insert']);
    }
  }, 180_000);
});

describe('a hidden line opened again (#1585)', () => {
  // Purpose: when the line opens to players later, its note opens with it (the hide's Undo puts the tell back). Last in
  // the file: it opens the line the tests above need hidden.
  it('after the Undo of the hide, both players read the tell, the note on it and the note’s log lines', async () => {
    await ok(as(world.gm, undoChange, { campaignId: world.campaignId, eventId: hideLine, authorUserId: world.gm.id }));
    for (const { who, person } of players()) {
      expect(await readsLine(person, onTell.line), who).toBe(true);
      expect(await readsNote(person, onTell.note), who).toBe(true);
      expect(await noteLines(person, onTell.note), who).toEqual(['note.add', 'note.edit']);
    }
  });
});
