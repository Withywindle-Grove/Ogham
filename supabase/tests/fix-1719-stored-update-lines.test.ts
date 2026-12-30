// #1719, with #1635 (hard rule 5): a pack Update's log line stored before the log followed the mask, and readable by
// players, becomes the GM's when it names something players may not read, or something its pack no longer holds under that
// name (review of PR 1629, F1: nothing is left to tell whether it was hidden). The two one-off statements are the last two
// of migration 20261222121000_fix_1584_log_follows_mask.sql. Here old lines are stored as they once were (everyone's), the
// statements are read out of the migration's file and run on this test's own campaign alone, and the log is read through
// each person's own client. TEST project or a local database only; invented names.
//
// Purposes, one sentence each:
//   - As a player, not allowed: a stored line that names a secret condition itself, whether its name or only its notes
//     are secret.
//   - As a player, not allowed: a stored line that names a patch on a masked item's untold part.
//   - As a player, not allowed: a stored line that names a patch on a field another entry keeps hidden.
//   - As a player, not allowed: a stored line that names a patch which changes what an entry keeps hidden (`gmOnly`).
//   - As a player, not allowed: a stored line that names a patch on a secret condition (#1635).
//   - As a player, not allowed: a stored line that names a patch on an item that is not for sale (F2).
//   - As a player, not allowed: a stored line that names a patch still in its pack, whose secret condition is gone (F3).
//   - As a player, not allowed: a stored Update line that names a masked item its pack no longer holds, whether an Update
//     removed it or its entry has another name since (F1).
//   - As a player, not allowed: a stored line that names a masked item its pack dropped, though another pack of that name
//     holds it.
//   - A stored line that names a plain item since removed is closed too (an unsure line is closed); the GM reads it (F1).
//   - As a player, allowed: stored lines that name nothing hidden (a plain item, an open condition, a patch on either,
//     and a patch on the open part of an entry with a hidden field).
//   - As a player, not allowed: a note on a stored line that a statement gave to the GM, whoever wrote it, and the note's
//     own log line; a note on a line that stays open is still read (#1857).
//   - The GM reads every line as before, and no line is removed or changed but for who may read it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { addNote } from '../../src/core/notes.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Fields = Record<string, unknown>;

const MIGRATION = Object.values(
  import.meta.glob<string>('../migrations/20261222121000_fix_1584_log_follows_mask.sql', { query: '?raw', import: 'default', eager: true }),
)[0]!;

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function ok<I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I, person: Person = world.gm): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
function packOf(name: string, version: string, parts: Fields) {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name, version }, ...parts }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

const rope = { id: 'rope', name: 'Reed rope', category: 'trinket' };
const dread = { id: 'bog-dread', name: 'Bog dread', appearsAs: 'Restless', gmOnly: ['name'] };
const hollow = { id: 'fen-hollow', name: 'Fen hollow', appearsAs: 'Restless', gmOnly: ['name'] };
const soaked = { id: 'fen-soaked', name: 'Fen-soaked' };
const ring = { id: 'eel-ring', name: 'Eel ring', category: 'trinket', cursed: true };
const flute = { id: 'reed-flute', name: 'Reed flute', category: 'trinket', notes: 'It calls eels', gmOnly: ['notes'] };
const charm = { id: 'pike-charm', name: 'Pike charm', category: 'trinket', forSale: false };
const patch = (kind: string, id: string, change: Fields) => ({ id: `${id}-mark`, match: { kind, ids: [id] }, change });

/** Each pack's first version holds `was`, its Update `adds`, so its line names only what differs. */
const PACKS: Record<string, { was?: Fields; adds: Fields }> = {
  'Secret name': { adds: { conditions: [dread] } },
  'Secret notes': { adds: { conditions: [{ id: 'bog-chill', name: 'Bog chill', notes: 'It ends at dawn', gmOnly: ['notes'] }] } },
  'Patch on a masked item': { was: { items: [rope, ring] }, adds: { items: [rope, ring], patches: [patch('item', 'eel-ring', { description: 'It bites' })] } },
  'Patch on a hidden field': { was: { items: [rope, flute] }, adds: { items: [rope, flute], patches: [patch('item', 'reed-flute', { notes: 'It calls pike' })] } },
  'Patch on what is hidden': { adds: { patches: [patch('item', 'rope', { gmOnly: ['notes'] })] } },
  'Patch on a secret condition': { was: { conditions: [dread] }, adds: { conditions: [dread], patches: [patch('condition', 'bog-dread', { icon: '☽' })] } },
  'Patch on an item not for sale': { was: { items: [rope, charm] }, adds: { items: [rope, charm], patches: [patch('item', 'pike-charm', { weightCoin: 3 })] } },
  'Patch whose secret condition is gone': { was: { conditions: [hollow] }, adds: { conditions: [hollow], patches: [patch('condition', 'fen-hollow', { icon: '☽' })] } },
  'Masked item since removed': { was: { items: [rope, ring] }, adds: {} },
  'Masked item since renamed': { was: { items: [rope, ring] }, adds: { items: [rope, { ...ring, weightCoin: 3 }] } },
  'Masked item, a namesake kept': { was: { items: [rope, ring] }, adds: {} },
  'Plain item since removed': { was: { items: [rope, { id: 'hook', name: 'Reed hook', category: 'trinket' }] }, adds: {} },
  'Open item': { adds: { items: [rope, { id: 'hook', name: 'Reed hook', category: 'trinket' }] } },
  'Open condition': { adds: { conditions: [soaked] } },
  'Patch on an open item': { adds: { patches: [patch('item', 'rope', { weightCoin: 3 })] } },
  'Patch on an open condition': { was: { conditions: [soaked] }, adds: { conditions: [soaked], patches: [patch('condition', 'fen-soaked', { icon: '☂' })] } },
  'Patch on an open part': { was: { items: [rope, flute] }, adds: { items: [rope, flute], patches: [patch('item', 'reed-flute', { weightCoin: 3 })] } },
};
const OPEN = ['Open condition', 'Open item', 'Patch on an open condition', 'Patch on an open item', 'Patch on an open part'];

/** The packs whose Update line, naming something, a person reads. */
async function packsReadBy(person: Person): Promise<string[]> {
  const lines = must(await person.db.from('events').select('after').eq('campaign_id', world.campaignId).eq('type', 'library.update'));
  const named = lines.map((line) => line.after as { pack_name: string; added: string[]; changed: string[]; removed: string[] });
  return [...new Set(named.filter((line) => [...line.added, ...line.changed, ...line.removed].length > 0).map((line) => line.pack_name))].sort();
}
/** Every line of the campaign without who may read it: how many, and one sum over their contents. */
const contents = () =>
  runSql(
    sqlTarget(),
    `select count(*) as lines, md5(string_agg((to_jsonb(e) - 'audience')::text, '|' order by e.id)) as sum from public.events e where e.campaign_id = '${world.campaignId}'`,
  );

/** The two lines that hold a note by the GM and a note by a player: one the statements close, one they leave open. */
const NOTED = ['Secret name', 'Open item'];
const noteText = (writer: 'GM' | 'player', pack: string) => `The ${writer}'s note on ${pack}`;
const notesOn = (...packs: string[]) => packs.flatMap((pack) => [noteText('GM', pack), noteText('player', pack)]).sort();
/** Writes both notes on the pack's Update line that names something. */
async function addNotes(pack: string) {
  const lines = must(await world.gm.db.from('events').select('id, after').eq('campaign_id', world.campaignId).eq('type', 'library.update').eq('after->>pack_name', pack));
  const line = lines.find(({ after }) => (after as { added: string[] }).added.length > 0);
  if (!line) throw new Error(`No Update line of “${pack}” names something.`);
  for (const [writer, person] of [['GM', world.gm], ['player', world.playerA]] as const) {
    await ok(addNote, { campaignId: world.campaignId, text: noteText(writer, pack), annotatesEventId: line.id as string }, person);
  }
}
/** The notes a person reads, and the notes whose own log line they read. */
async function notesReadBy(person: Person): Promise<{ notes: string[]; logged: string[] }> {
  const notes = must(await person.db.from('notes').select('text').eq('campaign_id', world.campaignId));
  const logged = must(await person.db.from('events').select('after').eq('campaign_id', world.campaignId).eq('type', 'note.add'));
  return { notes: notes.map((note) => note.text as string).sort(), logged: logged.map((line) => (line.after as { text: string }).text).sort() };
}
const notesRead = async () => ({ gm: await notesReadBy(world.gm), playerA: await notesReadBy(world.playerA), playerB: await notesReadBy(world.playerB) });

let notesBefore: Awaited<ReturnType<typeof notesRead>>;
let notesAfter: typeof notesBefore;
let before: { player: string[]; gm: string[]; contents: string };
let after: typeof before;

beforeAll(async () => {
  world = await buildWorld();
  for (const [name, { was, adds }] of Object.entries(PACKS)) {
    const packId = await ok(importPack, { pack: packOf(name, '1', { items: [rope], ...was }) });
    await ok(attachPack, { campaignId: world.campaignId, packId });
    await ok(updatePack, { packId, ownerUserId: world.gm.id, pack: packOf(name, '2', { items: [rope], ...adds }) });
    if (name === 'Patch whose secret condition is gone') runSql(sqlTarget(), `delete from public.library_entries where pack_id = '${packId}' and pack_entry_id = 'fen-hollow'`);
    if (name === 'Masked item since renamed') runSql(sqlTarget(), `update public.library_entries set name = 'Eel band' where pack_id = '${packId}' and pack_entry_id = 'eel-ring'`);
  }
  // Another pack of the same name and owner, in no campaign, holds the dropped item's name, and there it is not masked.
  await ok(importPack, { pack: packOf('Masked item, a namesake kept', '1', { items: [{ id: 'eel-ring', name: 'Eel ring', category: 'trinket' }] }) });
  // As stored before the log followed the mask: every one of these lines is everyone's.
  runSql(sqlTarget(), `update public.events set audience = 'all' where campaign_id = '${world.campaignId}' and type = 'library.update'`);
  // The GM's part of a line also names the condition, as changed: here the line names the patch alone, as a players' line did.
  runSql(
    sqlTarget(),
    `update public.events set after = jsonb_set(after, '{changed}', '[]') where campaign_id = '${world.campaignId}' and type = 'library.update' and after ->> 'pack_name' = 'Patch whose secret condition is gone'`,
  );
  const read = async () => ({ player: await packsReadBy(world.playerA), gm: await packsReadBy(world.gm), contents: contents() });
  for (const pack of NOTED) await addNotes(pack);
  before = await read();
  notesBefore = await notesRead();

  // The migration's last two statements, kept to this campaign: other tests' lines are not this test's to change.
  for (const [start, at] of [['with told as (', MIGRATION.indexOf('with told as (')], ['with named as (', MIGRATION.lastIndexOf('with named as (')]] as const) {
    if (at < 0) throw new Error(`The migration has no statement that starts “${start}”.`);
    const statement = MIGRATION.slice(at, MIGRATION.indexOf(';', at) + 1);
    const mine = statement.replace(/(update public\.events e set audience = 'gm'\s+where )/, `$1e.campaign_id = '${world.campaignId}' and `);
    if (mine === statement) throw new Error('The migration’s statement is not the one this test reads.');
    runSql(sqlTarget(), mine);
  }
  after = await read();
  notesAfter = await notesRead();
}, 300_000);
afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('stored lines of a pack Update that name something hidden become the GM’s', () => {
  it('before the statements run, a player and the GM read all of them', () => {
    expect(before.player).toEqual(Object.keys(PACKS).sort());
    expect(before.gm).toEqual(Object.keys(PACKS).sort());
  });

  it('#1719:a player reads no line that names a condition whose name is secret', () => {
    expect(after.player).not.toContain('Secret name');
  });

  it('#1719:a player reads no line that names a condition whose notes are secret', () => {
    expect(after.player).not.toContain('Secret notes');
  });

  it('#1719:a player reads no line that names a patch on a masked item', () => {
    expect(after.player).not.toContain('Patch on a masked item');
  });

  it('#1719:a player reads no line that names a patch on another entry’s hidden field', () => {
    expect(after.player).not.toContain('Patch on a hidden field');
  });

  it('#1719:a player reads no line that names a patch changing what an entry keeps hidden', () => {
    expect(after.player).not.toContain('Patch on what is hidden');
  });

  it('a player reads no line that names a patch on a secret condition (#1635)', () => {
    expect(after.player).not.toContain('Patch on a secret condition');
  });

  it('#1629-F2:a player reads no line that names a patch on an item that is not for sale', () => {
    expect(after.player).not.toContain('Patch on an item not for sale');
  });

  it('#1629-F3:a player reads no line that names a patch whose secret condition is gone', () => {
    expect(after.player).not.toContain('Patch whose secret condition is gone');
  });

  it('#1629-F1:a player reads no line that names a masked item an Update removed', () => {
    expect(after.player).not.toContain('Masked item since removed');
  });

  it('#1629-F1:a player reads no line that names a masked item by a name its entry no longer has', () => {
    expect(after.player).not.toContain('Masked item since renamed');
  });

  it('#1629-D3:a player reads no line that names a masked item its pack dropped, though another pack of that name holds it', () => {
    expect(after.player).not.toContain('Masked item, a namesake kept');
  });

  it('#1629-F1:a line that names a plain item since removed is closed too, as nothing is left to judge it by', () => {
    expect(after.player).not.toContain('Plain item since removed');
  });

  it('a player still reads every line that names nothing hidden', () => {
    expect(after.player.filter((name) => OPEN.includes(name))).toEqual(OPEN);
  });

  // Purpose (#1857): a note follows its line. Once a statement gives the line to the GM, neither player reads a note on
  // it, not even the one who wrote it, nor the note's own log line; the notes on a line left open are read as before.
  it('no player reads a note on a line given to the GM; the GM does, and notes on an open line stay', () => {
    const both = (texts: string[]) => ({ notes: texts, logged: texts });
    const all = both(notesOn(...NOTED));
    expect(notesBefore).toEqual({ gm: all, playerA: all, playerB: all });
    const open = both(notesOn('Open item'));
    expect(notesAfter).toEqual({ gm: all, playerA: open, playerB: open });
  });

  it('the GM still reads every line, and nothing but who may read them changed', () => {
    expect(after.gm).toEqual(before.gm);
    expect(after.contents).toEqual(before.contents);
  });
});
