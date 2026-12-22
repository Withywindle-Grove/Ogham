// #1723 (hard rule 5): the log lines about a homebrew patch players may not read, stored before the log's writer knew it,
// become the GM's: they hold the ids the patch reaches (a secret condition's, an unsold item's). The one-off statement is
// in migration 20261222121000_fix_1584_log_follows_mask.sql, after #1722's, whose result it reads. Here such lines are
// stored as they once were (everyone's), both statements are read out of the migration's file and run on this test's own
// campaign alone, and the log is read through each person's own client. No form of the app writes a homebrew patch; the
// app's command does, as a changed device could. TEST project or a local database only; invented names.
//
// Purposes, one sentence each:
//   - As a player, not allowed: the stored lines of a homebrew patch that names a secret condition, in the homebrew or in
//     another pack of the campaign, a line that holds only the patch's changed name included.
//   - As a player, not allowed: the stored lines of such a patch since deleted, or since pointed at an open condition.
//   - As a player, not allowed: the stored lines of a patch on a secret condition since deleted, or since opened (an
//     unsure line is closed).
//   - As a player, not allowed: the stored lines of a patch on a secret condition of another pack, since deleted.
//   - As a player, not allowed: the stored lines of a patch that names an item not for sale.
//   - As a player, allowed: the stored lines of a patch on an open condition, and on an item for sale.
//   - The GM reads every line as before, and no line is removed or changed but for who may read it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { deleteHomebrewEntry, saveHomebrewEntry } from '../../src/modules/library/homebrew.ts';
import { deletePack, importPack } from '../../src/modules/library/library.ts';
import { readPackJson, type EntryKind } from '../../src/modules/library/packFile.ts';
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
async function ok<I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(world.gm), (await loadCurrentUser(asDb(world.gm))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const save = (kind: EntryKind, data: Fields) => ok(saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve', kind, data });
const drop = (kind: EntryKind, packEntryId: string) => ok(deleteHomebrewEntry, { campaignId: world.campaignId, kind, packEntryId });

/** The row id of each homebrew patch, by the case it stands for. */
const patches: Record<string, string> = {};
async function savePatch(name: string, kind: 'condition' | 'item', id: string, change: Fields, called = name) {
  const packEntryId = name.toLowerCase().replaceAll(' ', '-');
  await save('patch', { id: packEntryId, name: called, match: { kind, ids: [id] }, change });
  const home = must(await world.admin.from('packs').select('id').eq('campaign_id', world.campaignId).single()).id as string;
  patches[name] = must(await world.admin.from('library_entries').select('id').eq('pack_id', home).eq('kind', 'patch').eq('pack_entry_id', packEntryId).single()).id as string;
}

/** How many of the log's lines about each patch a person reads. */
async function linesReadBy(person: Person): Promise<Record<string, number>> {
  const lines = must(await person.db.from('events').select('target_id').eq('campaign_id', world.campaignId).eq('target_table', 'library_entries'));
  return Object.fromEntries(Object.entries(patches).map(([name, id]) => [name, lines.filter((line) => line.target_id === id).length]));
}
/** Every line of the campaign without who may read it: how many, and one sum over their contents. */
const contents = () =>
  runSql(
    sqlTarget(),
    `select count(*) as lines, md5(string_agg((to_jsonb(e) - 'audience')::text, '|' order by e.id)) as sum from public.events e where e.campaign_id = '${world.campaignId}'`,
  );
/** Runs the migration's statement that starts with these words, kept to this campaign: other tests' lines are not this test's to change. */
function runStatement(start: string, from: string) {
  const at = MIGRATION.indexOf(start);
  if (at < 0) return;
  const statement = MIGRATION.slice(at, MIGRATION.indexOf(';', at) + 1);
  const words = `update public.events e set audience = 'gm'\nfrom ${from}\nwhere `;
  const mine = statement.replaceAll('\r\n', '\n').replace(words, `${words}e.campaign_id = '${world.campaignId}' and `);
  if (!mine.includes(`where e.campaign_id = '${world.campaignId}' and `)) throw new Error(`The migration’s statement “${start}” is not the one this test reads.`);
  runSql(sqlTarget(), mine);
}

let before: { player: Record<string, number>; gm: Record<string, number>; contents: string };
let after: typeof before;

beforeAll(async () => {
  world = await buildWorld();
  const secret = { appearsAs: 'Restless', gmOnly: ['name'] };
  const read = readPackJson(
    JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Mire moods', version: '1' }, conditions: [{ id: 'mire-gloom', name: 'Mire gloom', ...secret }] }),
  );
  if (!read.ok) throw new Error(read.message);
  await ok(attachPack, { campaignId: world.campaignId, packId: await ok(importPack, { pack: read.pack }) });
  for (const id of ['bog-dread', 'eel-sleep', 'reed-fever']) await save('condition', { id, name: `The ${id}`, ...secret });
  await save('condition', { id: 'fen-soaked', name: 'Fen-soaked' });
  await save('item', { id: 'rope', name: 'Reed rope', category: 'trinket' });
  await save('item', { id: 'peat-brick', name: 'Peat brick', category: 'trinket', forSale: false });

  // Another pack with a secret condition, deleted once a homebrew patch names that condition.
  const lost = readPackJson(
    JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Lost moods', version: '1' }, conditions: [{ id: 'silt-gloom', name: 'Silt gloom', ...secret }] }),
  );
  if (!lost.ok) throw new Error(lost.message);
  const lostId = await ok(importPack, { pack: lost.pack });
  await ok(attachPack, { campaignId: world.campaignId, packId: lostId });
  await savePatch('Other pack deleted', 'condition', 'silt-gloom', { icon: '☽' });
  await ok(deletePack, { packId: lostId, ownerUserId: world.gm.id });

  // The second save changes the name alone, so its line holds nothing but the two names.
  await savePatch('Secret condition', 'condition', 'bog-dread', { icon: '☽' });
  await savePatch('Secret condition', 'condition', 'bog-dread', { icon: '☽' }, 'Bog dread by moonlight');
  await savePatch('Secret in another pack', 'condition', 'mire-gloom', { icon: '☽' });
  await savePatch('Patch deleted', 'condition', 'bog-dread', { icon: '☂' });
  await drop('patch', 'patch-deleted');
  await savePatch('Patch pointed elsewhere', 'condition', 'bog-dread', { icon: '☂' });
  await savePatch('Patch pointed elsewhere', 'condition', 'fen-soaked', { icon: '☂' });
  await savePatch('Condition deleted', 'condition', 'eel-sleep', { icon: '☽' });
  await drop('condition', 'eel-sleep');
  await savePatch('Condition opened', 'condition', 'reed-fever', { icon: '☽' });
  await save('condition', { id: 'reed-fever', name: 'The reed-fever' });
  await savePatch('Unsold item', 'item', 'peat-brick', { weightCoin: 3 });
  await savePatch('Open condition', 'condition', 'fen-soaked', { icon: '☂' });
  await savePatch('Open item', 'item', 'rope', { weightCoin: 3 });

  // As stored before the log's writer asked about secret conditions and about what a patch reaches: everyone's.
  runSql(sqlTarget(), `update public.events set audience = 'all' where campaign_id = '${world.campaignId}' and target_table = 'library_entries'`);
  const readAll = async () => ({ player: await linesReadBy(world.playerA), gm: await linesReadBy(world.gm), contents: contents() });
  before = await readAll();
  runStatement('with conditions as (', 'secret s');
  runStatement('with patches as (', 'closed c');
  after = await readAll();
}, 300_000);
afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('stored lines about a homebrew patch players may not read become the GM’s', () => {
  it('before the statement runs, a player and the GM read every line', () => {
    expect(before.player).toEqual(before.gm);
    expect(Object.values(before.player).every((count) => count > 0)).toBe(true);
    expect(before.player['Secret condition']).toBe(2);
  });

  it('#1723:a player reads no line of a patch on a secret condition, its changed name included', () => {
    expect(after.player['Secret condition']).toBe(0);
  });

  it('#1723:a player reads no line of a patch on a secret condition of another pack', () => {
    expect(after.player['Secret in another pack']).toBe(0);
  });

  it('#1723:a player reads no line of such a patch since deleted', () => {
    expect(after.player['Patch deleted']).toBe(0);
  });

  it('#1723:a player reads no line of such a patch since pointed at an open condition', () => {
    expect(after.player['Patch pointed elsewhere']).toBe(0);
  });

  it('#1723:a player reads no line of a patch on a secret condition since deleted', () => {
    expect(after.player['Condition deleted']).toBe(0);
  });

  it('#1723:a player reads no line of a patch on a secret condition since opened', () => {
    expect(after.player['Condition opened']).toBe(0);
  });

  it('#1629-F3:a player reads no line of a patch on a secret condition whose pack is deleted', () => {
    expect(after.player['Other pack deleted']).toBe(0);
  });

  it('#1723:a player reads no line of a patch that names an item not for sale', () => {
    expect(after.player['Unsold item']).toBe(0);
  });

  it('a player still reads every line of a patch on an open condition and on an item for sale', () => {
    expect([after.player['Open condition'], after.player['Open item']]).toEqual([before.player['Open condition'], before.player['Open item']]);
  });

  it('the GM still reads every line, and nothing but who may read them changed', () => {
    expect(after.gm).toEqual(before.gm);
    expect(after.contents).toEqual(before.contents);
  });
});
