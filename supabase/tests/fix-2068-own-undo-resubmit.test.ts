// A player's own Undo of sending a character to the GM again (ticket #2068;
// supabase/migrations/20261226020010_fix_2068_own_undo_of_a_resubmit.sql). docs/03: a player undoes their own logged
// change while nothing changed since. Tests on what the database stores and refuses. Invented names.
//
// Purposes, each a test below:
//   As the player, allowed: the character goes back to how the GM sent it back, the note and the ticked parts kept, and
//     can be sent again.
//   As another player, not allowed: the Undo is refused and the character still waits.
//   As the player, not allowed: once the GM approved the character, the Undo is refused and it stays approved.
//   As the player, not allowed: marking a waiting character as sent back in any way but that Undo, before it and after.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { createCharacter, resubmitCharacter, reviewCharacter } from '../../src/modules/characters/commands.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const rowOf = async (id: string) => must(await world.admin.from('actors').select('approval, review_note, review_sections').eq('id', id).single());
const markSentBack = (id: string) => world.playerA.db.from('actors').update({ approval: 'rejected' }).eq('id', id).select('id');

/** A character the GM sent back with a note and a ticked part, and its player sent again; with the send's log line. */
async function sentAgain(name: string) {
  const made = await ok(as(world.playerA, createCharacter, { campaignId: world.campaignId, kind: 'pc' as const, name, level: 1 }));
  const back = await ok(as(world.gm, reviewCharacter, { character: made, decision: 'rejected' as const, note: 'A gentler name?', sections: ['who'] }));
  const waiting = await ok(as(world.playerA, resubmitCharacter, { character: back }));
  const line = must(await world.admin.from('events').select('id').eq('target_id', made.id).eq('type', 'character.resubmit').single());
  return { waiting, undo: { campaignId: world.campaignId, eventId: line.id as string, authorUserId: world.playerA.id } };
}

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("a player's own Undo of sending a character again", () => {
  it('puts it back as the GM sent it back, and it can be sent again', async () => {
    const { waiting, undo } = await sentAgain('Moss');
    await ok(as(world.playerA, undoChange, undo));
    expect(await rowOf(waiting.id)).toEqual({ approval: 'rejected', review_note: 'A gentler name?', review_sections: ['who'] });
    await ok(as(world.playerA, resubmitCharacter, { character: { ...waiting, approval: 'rejected' } }));
    expect((await rowOf(waiting.id)).approval).toBe('pending');
  });

  it("refuses another player's Undo of it", async () => {
    const { waiting, undo } = await sentAgain('Sedge');
    const { error } = await world.playerB.db.rpc('undo_request', { event_id: undo.eventId });
    expect(error?.message).toBe("You don't have permission to do that.");
    expect((await rowOf(waiting.id)).approval).toBe('pending');
  });

  it('is refused once the GM approved the character', async () => {
    const { waiting, undo } = await sentAgain('Alder');
    await ok(as(world.gm, reviewCharacter, { character: waiting, decision: 'approved' as const }));
    expect(await as(world.playerA, undoChange, undo)).toMatchObject({ ok: false, message: expect.stringContaining('changed since') });
    expect((await rowOf(waiting.id)).approval).toBe('approved');
  });

  it('is the only way for a player to put a waiting character back', async () => {
    const { waiting, undo } = await sentAgain('Rush');
    expect((await markSentBack(waiting.id)).error?.message).toBe('Only the GM can approve or reject characters.');
    await ok(as(world.playerA, undoChange, undo));
    await ok(as(world.playerA, resubmitCharacter, { character: { ...waiting, approval: 'rejected' } }));
    expect((await markSentBack(waiting.id)).error?.message).toBe('Only the GM can approve or reject characters.');
    expect((await rowOf(waiting.id)).approval).toBe('pending');
  });
});
