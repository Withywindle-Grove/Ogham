// #1591 (hard rule 5; whole-app audit, third pass, row 50): the GM's note on a sent-back character is for its player and
// the GM. No other player reads it, before or after approval, in the character's row or in the log. The words
// "Allowed: ..." of an approval stay for everyone. Tests on what the database sends, never on what a screen draws. A test
// database only (never the main project); invented names.
//
// Purposes, each a test below:
//   Sent back with a note, sent again, approved: another player finds the note in no row and no log line.
//   The same when the approval allows an exception; everyone still reads the "Allowed: ..." words in the row and the log,
//     without the number of an allowed starting coin.
//   The same when the GM approves the sent-back character directly, without a second send.
//   The same when the character joins at once on its send, because approval is switched off.
//   Before approval, its player and the GM read the note in the row and in the log; another player reads neither.
//   Undo of the approval works: the character waits again, and the note does not come back, for anyone.
//   Undo of an approval that allowed an exception takes the "Allowed: ..." words away again.
//   An approved character sent back with a note: its line, which is everyone's, holds no note, its player reads the note
//     in the row, and the Undo of it works and puts the "Allowed: ..." words back.
//   An archived character that still holds an old note, deleted for good, leaves no note in the line for everyone.
//   A GM's note that itself begins with "Allowed: " is no approval's words: approving takes it out of the row.
//   The parts the GM ticked at a send-back follow the note: another player reads them in no row and no log line, after an
//     approval, its Undo, a send-back of an approved character, that Undo, or the deletion of an old row that holds them.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import {
  createCharacter,
  deleteCharacter,
  reviewCharacter,
  sendCharacter,
  toCharacterRef,
  type CharacterRef,
} from '../../src/modules/characters/commands.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;

async function ok<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const NOTE = 'Your brother betrays you later, so give him a name.';
/** The words no other player's read may hold. */
const SECRET = 'betrays you later';
/** An approval's words name a starting coin without the number the player typed (Francis, 2026-12-31). */
const ALLOWED = 'Allowed: Croak and Starting coin';
const TYPED = 'Starting coin 190';

/** The character as its row stands now, for a command. */
const refOf = async (id: string): Promise<CharacterRef> => toCharacterRef(must(await world.admin.from('actors').select('*').eq('id', id).single()));

/** What a person reads of a character: its row (null when they may not) and every log line on it, oldest first. */
async function readBy(person: Person, id: string) {
  const rows = must(await person.db.from('actors').select('*').eq('id', id));
  const lines = must(await person.db.from('events').select('id, type, audience, before, after').eq('target_table', 'actors').eq('target_id', id).order('seq'));
  return { row: rows[0] ?? null, lines, text: JSON.stringify({ rows, lines }) };
}

const newestLine = async (id: string) =>
  must(await world.admin.from('events').select('id, type, audience, before, after').eq('target_table', 'actors').eq('target_id', id).order('seq', { ascending: false }).limit(1))[0]!;

const undoNewest = async (id: string) =>
  ok(world.gm, undoChange, { campaignId: world.campaignId, eventId: String((await newestLine(id)).id), authorUserId: world.gm.id });

/** Player A's character, sent to the GM and sent back with the note. */
async function sentBack(name: string): Promise<string> {
  const made = await ok(world.playerA, createCharacter, { campaignId: world.campaignId, kind: 'pc' as const, name });
  await ok(world.gm, reviewCharacter, { character: made, decision: 'rejected' as const, note: NOTE });
  return made.id;
}

/**
 * Player A sends the sent-back character again, with the write the app's command makes. The command is not named here:
 * this file undoes other lines, and scripts/log-undo-coverage.mjs would count its Undo as tested. So with the archive.
 */
const sendAgain = async (id: string) => must(await world.playerA.db.from('actors').update({ approval: 'pending' }).eq('id', id).select('id').single());

const approve = async (id: string, allowed?: string[]) => ok(world.gm, reviewCharacter, { character: await refOf(id), decision: 'approved' as const, ...(allowed ? { allowed } : {}) });

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a send-back note is for its player and the GM (#1591)', () => {
  it('sent back, sent again, approved: another player finds the note in no row and no log line', async () => {
    const id = await sentBack('Hollis');
    await sendAgain(id);
    await approve(id);
    const other = await readBy(world.playerB, id);
    expect(other.row).toMatchObject({ approval: 'approved', review_note: '' });
    expect(other.lines.map((l) => l.type)).toContain('character.review');
    expect(other.text).not.toContain(SECRET);
  });

  it('with an exception allowed: no note and no coin number for another player, and everyone reads the "Allowed: ..." words', async () => {
    const id = await sentBack('Merrin');
    await sendAgain(id);
    await approve(id, ['Croak', TYPED]);
    for (const person of [world.playerA, world.playerB, world.gm]) {
      const read = await readBy(person, id);
      expect(read.row).toMatchObject({ review_note: ALLOWED });
      expect(read.lines.at(-1)).toMatchObject({ type: 'character.review', audience: 'all', after: { approval: 'approved', review_note: ALLOWED } });
    }
    const { text } = await readBy(world.playerB, id);
    for (const secret of [SECRET, TYPED]) expect(text).not.toContain(secret);
  });

  it('approved directly from sent back: another player finds the note in no row and no log line', async () => {
    const id = await sentBack('Teasel');
    await approve(id);
    const other = await readBy(world.playerB, id);
    expect(other.row).toMatchObject({ approval: 'approved', review_note: '' });
    expect(other.text).not.toContain(SECRET);
  });

  it('joining at once with approval switched off: another player finds the note in no row and no log line', async () => {
    const before = must(await world.admin.from('campaigns').select('settings').eq('id', world.campaignId).single()).settings;
    const settings = { ...((before ?? {}) as Record<string, unknown>), characterApproval: false, startLevel: 'one' };
    must(await world.admin.from('campaigns').update({ settings }).eq('id', world.campaignId).select('id'));
    try {
      const draft = await ok(world.playerA, createCharacter, { campaignId: world.campaignId, kind: 'pc' as const, name: 'Fennel', level: 1, draft: true });
      // No command sends a draft back: the note is put on it past the access rules, so the send is the only thing tried.
      must(await world.admin.from('actors').update({ review_note: NOTE }).eq('id', draft.id).select('id'));
      expect(await ok(world.playerA, sendCharacter, { character: draft })).toMatchObject({ approval: 'approved' });
      const other = await readBy(world.playerB, draft.id);
      expect(other.row).toMatchObject({ approval: 'approved', review_note: '' });
      expect(other.lines.map((l) => l.type)).toContain('character.send');
      expect(other.text).not.toContain(SECRET);
    } finally {
      must(await world.admin.from('campaigns').update({ settings: before }).eq('id', world.campaignId).select('id'));
    }
  });

  it('before approval, its player and the GM read the note in the row and the log, and another player reads neither', async () => {
    const id = await sentBack('Yarrow');
    for (const again of [false, true]) {
      if (again) await sendAgain(id);
      for (const person of [world.playerA, world.gm]) {
        const read = await readBy(person, id);
        expect(read.row).toMatchObject({ approval: again ? 'pending' : 'rejected', review_note: NOTE });
        expect(read.lines.find((l) => l.type === 'character.review')).toMatchObject({ audience: 'owner', after: { review_note: NOTE } });
      }
      const other = await readBy(world.playerB, id);
      expect(other).toMatchObject({ row: null, lines: [] });
    }
  });

  it('Undo of the approval: the character waits again, and the note does not come back', async () => {
    const id = await sentBack('Bracken');
    await sendAgain(id);
    await approve(id);
    await undoNewest(id);
    expect((await readBy(world.playerA, id)).row).toMatchObject({ approval: 'pending', review_note: '' });
    // The approval's line and its Undo's are everyone's.
    const other = await readBy(world.playerB, id);
    expect(other.lines).toHaveLength(2);
    expect(other.text).not.toContain(SECRET);
  });

  it('Undo of an approval that allowed an exception takes the "Allowed: ..." words away again', async () => {
    const id = await sentBack('Sorrel');
    await approve(id, ['Croak', TYPED]);
    await undoNewest(id);
    expect((await readBy(world.playerA, id)).row).toMatchObject({ approval: 'rejected', review_note: '' });
    expect((await readBy(world.playerB, id)).text).not.toContain(SECRET);
  });

  it('an approved character sent back: its line holds no note, its player reads it, and Undo works', async () => {
    const made = await ok(world.playerA, createCharacter, { campaignId: world.campaignId, kind: 'pc' as const, name: 'Tansy' });
    await approve(made.id, ['Croak', TYPED]);
    await ok(world.gm, reviewCharacter, { character: await refOf(made.id), decision: 'rejected' as const, note: NOTE });
    expect((await readBy(world.playerA, made.id)).row).toMatchObject({ approval: 'rejected', review_note: NOTE });
    expect(await newestLine(made.id)).toMatchObject({ type: 'character.review', audience: 'all', after: { approval: 'rejected' } });
    expect((await readBy(world.playerB, made.id)).text).not.toContain(SECRET);
    await undoNewest(made.id);
    const other = await readBy(world.playerB, made.id);
    expect(other.row).toMatchObject({ approval: 'approved', review_note: ALLOWED });
    expect(other.text).not.toContain(SECRET);
  });

  it('an archived character that still holds an old note, deleted for good, leaves no note in the line for everyone', async () => {
    const made = await ok(world.playerA, createCharacter, { campaignId: world.campaignId, kind: 'pc' as const, name: 'Plantain' });
    await approve(made.id);
    must(await world.gm.db.from('actors').update({ status: 'archived' }).eq('id', made.id).select('id').single());
    // A row from before this rule: approved, with the old note still on it.
    must(await world.admin.from('actors').update({ review_note: NOTE }).eq('id', made.id).select('id'));
    await ok(world.gm, deleteCharacter, { character: await refOf(made.id) });
    const gone = await newestLine(made.id);
    expect(gone).toMatchObject({ type: 'character.delete', audience: 'all', before: { name: 'Plantain', review_note: '' }, after: null });
    expect((await readBy(world.playerB, made.id)).text).not.toContain(SECRET);
  });

  it('a GM\'s note that itself begins with "Allowed: " goes from the row at the approval', async () => {
    const made = await ok(world.playerA, createCharacter, { campaignId: world.campaignId, kind: 'pc' as const, name: 'Comfrey' });
    await ok(world.gm, reviewCharacter, { character: made, decision: 'rejected' as const, note: 'Allowed: one ring, if you drop the other.' });
    await approve(made.id);
    expect((await readBy(world.playerB, made.id)).row).toMatchObject({ approval: 'approved', review_note: '' });
  });

  it('the parts ticked at a send-back reach no other player, in a row or a log line, whatever is approved, undone or deleted', async () => {
    const TICK = 'tick-of-the-reeve';
    const sendBack = async (id: string) => ok(world.gm, reviewCharacter, { character: await refOf(id), decision: 'rejected' as const, note: NOTE, sections: [TICK] });
    const made = await ok(world.playerA, createCharacter, { campaignId: world.campaignId, kind: 'pc' as const, name: 'Wickstead' });
    const otherReads = async () => (await readBy(world.playerB, made.id)).text.includes(TICK);
    await sendBack(made.id);
    expect((await readBy(world.playerA, made.id)).row).toMatchObject({ review_sections: [TICK] });

    await approve(made.id);
    expect(await otherReads(), 'after the approval').toBe(false);
    await undoNewest(made.id);
    expect((await readBy(world.playerA, made.id)).row).toMatchObject({ approval: 'rejected', review_sections: [] });
    expect(await otherReads(), "after the approval's Undo").toBe(false);

    await approve(made.id);
    await sendBack(made.id);
    expect((await readBy(world.playerA, made.id)).row).toMatchObject({ approval: 'rejected', review_sections: [TICK] });
    expect(await otherReads(), 'after an approved character is sent back').toBe(false);
    await undoNewest(made.id);
    expect((await readBy(world.playerB, made.id)).row).toMatchObject({ approval: 'approved', review_sections: [] });
    expect(await otherReads(), "after that send-back's Undo").toBe(false);

    // A row from before this rule: approved, archived, with the ticks still on it.
    must(await world.gm.db.from('actors').update({ status: 'archived' }).eq('id', made.id).select('id').single());
    must(await world.admin.from('actors').update({ review_sections: [TICK] }).eq('id', made.id).select('id'));
    await ok(world.gm, deleteCharacter, { character: await refOf(made.id) });
    expect(await newestLine(made.id)).toMatchObject({ type: 'character.delete', before: { review_sections: [] }, after: null });
    expect(await otherReads(), 'after the deletion').toBe(false);
  });
});
