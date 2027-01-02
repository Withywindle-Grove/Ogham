// The name of an unidentified item after an Undo (#2721; hard rule 5;
// supabase/migrations/20270102002250_gaps_2721_undone_tell_name.sql). TEST project or a local stack only; invented names.
// src/testing/scenarios/undoneTellName.scenario.ts holds the names themselves to both databases.
//
// Purposes, each a test below:
//   N1 After the Undo of a tell of a ring's magic, with its look edited since, nothing a player reads of the line (its row,
//      its copy, its log) holds the word of its true category.
//   N2 The same for a thing of a magic category with attack numbers, which shows as a weapon (#2669).
//   N3 The same when the item's entry is gone from its pack.
//   N4 The Undo's own line holds the name too, so an Undo of that Undo is not left with half a change.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { addItem, editItemLook, tellItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), await userOf(person), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const ITEMS = [
  { id: 'ring-21', name: 'Ring of the still weir', category: 'magic-ring', startsUnidentified: true },
  { id: 'ring-22', name: 'Ring of the lost weir', category: 'magic-ring', startsUnidentified: true },
  { id: 'pike-21', name: 'Pike of the still weir', category: 'magic-misc', weapon: { damage: '1d8' }, startsUnidentified: true },
];
let entries: Record<string, string> = {};
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const rowOf = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0]!;
const logOf = async (person: Person, id: string) =>
  must(await person.db.from('events').select('id, type, before, after, reverts_event_id').eq('campaign_id', world.campaignId).eq('target_id', id).order('seq'));
/** A new line of the item, its magic told and its look edited with no "appears as"; answers the line and the tell's log line. */
async function toldAndEdited(key: string) {
  const { id } = await as(world.gm, addItem, { carrier: wren(), item: { libraryEntryId: entries[key]!, name: key, category: '', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' });
  const line = { id, carrier: wren() };
  const shown = (await rowOf(world.playerA, id)).name as string;
  await as(world.gm, tellItem, { line, fact: 'magic' });
  await as(world.gm, editItemLook, { line, appearsAs: '', noticed: 'It hums by running water.' });
  const tell = (await logOf(world.gm, id)).find((e) => e.type === 'inventory.tell')!;
  return { id, shown, told: (await rowOf(world.playerA, id)).name as string, tell: tell.id as string };
}
const undo = (eventId: string) => as(world.gm, undoChange, { campaignId: world.campaignId, eventId, authorUserId: world.gm.id });

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Weir finds', version: '1' }, items: ITEMS }));
  if (!read.ok) throw new Error(read.message);
  const packId = await as(world.gm, importPack, { pack: read.pack });
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
  entries = Object.fromEntries(must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId)).map((r) => [r.pack_entry_id as string, r.id as string]));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('the name after the Undo of a tell (#2721)', () => {
  it.each([
    ['N1 a ring', 'ring-21', 'Ring', 'Magic ring', 'ring'],
    ['N2 a thing that shows as a weapon', 'pike-21', 'Weapon', 'Magic misc', 'weapon'],
  ])('%s: a player reads the word of what it shows, and nothing of its true kind', async (_case, key, shown, told, category) => {
    const line = await toldAndEdited(key);
    expect([line.shown, line.told]).toEqual([shown, told]);
    await undo(line.tell);
    for (const player of [world.playerA, world.playerB]) {
      expect(await rowOf(player, line.id)).toMatchObject({ name: shown, category, identified: false, appears_as: '' });
      expect(JSON.stringify([await rowOf(player, line.id), await logOf(player, line.id)])).not.toMatch(/magic/i);
    }
  });

  it('N3 the same once the entry is gone from its pack', async () => {
    const line = await toldAndEdited('ring-22');
    must(await world.admin.from('library_entries').delete().eq('id', entries['ring-22']!).select('id'));
    await undo(line.tell);
    expect(await rowOf(world.playerA, line.id)).toMatchObject({ name: 'Ring', category: 'ring' });
  });

  it("N4 the Undo's own line holds the name", async () => {
    const line = await toldAndEdited('ring-21');
    await undo(line.tell);
    const undone = (await logOf(world.gm, line.id)).find((e) => e.reverts_event_id === line.tell)!;
    expect(undone).toMatchObject({ before: { name: 'Magic ring', category: 'magic-ring' }, after: { name: 'Ring', category: 'ring' } });
  });
});
