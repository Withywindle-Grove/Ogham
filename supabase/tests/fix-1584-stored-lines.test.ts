// #1584 (hard rule 5): the log lines about a masked item, stored before the log followed the mask, become the GM's. The
// two one-off statements are in migration 20261222121000_fix_1584_log_follows_mask.sql: one for a homebrew item's own
// lines, one for a pack Update's line that names such an item. Here old lines are stored as they once were (everyone's),
// the statements are read out of the migration's file and run on this test's own campaign alone, and the log is read
// through each person's own client. TEST project or a local database only; invented names.
//
// Purposes, one sentence each:
//   - As a player, not allowed: the stored lines of a homebrew item that is masked, or was masked by its hidden part and
//     is since deleted.
//   - As a player, not allowed: a stored Update line that names a masked item its pack still holds.
//   - As a player, allowed: the stored lines of a plain homebrew item, and a stored Update line that names a plain item.
//   - The GM reads every line as before, and no line is removed or changed but for who may read it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { deleteHomebrewEntry, saveHomebrewEntry } from '../../src/modules/library/homebrew.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Fields = Record<string, unknown>;

const MIGRATION = Object.values(
  import.meta.glob<string>('../migrations/20261222121000_fix_1584_log_follows_mask.sql', { query: '?raw', import: 'default', eager: true }),
)[0]!.replaceAll('\r\n', '\n');

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function ok<I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(world.gm), (await loadCurrentUser(asDb(world.gm))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const save = (data: Fields) => ok(saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve', kind: 'item', data });
function packOf(name: string, version: string, items: Fields[]) {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name, version }, items }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

const NAMES = ['Lamp of ashes', 'Bell of barrows', 'Reed hook', 'Eel ring', 'Tin cup'];
/** How many of the log's lines about setting rules a person reads, by the name they hold. */
async function linesReadBy(person: Person): Promise<Record<string, number>> {
  const lines = must(await person.db.from('events').select('before, after').eq('campaign_id', world.campaignId).in('target_table', ['library_entries', 'campaign_packs']));
  return Object.fromEntries(NAMES.map((name) => [name, lines.filter((line) => JSON.stringify(line).includes(name)).length]));
}
/** Every line of the campaign without who may read it: how many, and one sum over their contents. */
const contents = () =>
  runSql(
    sqlTarget(),
    `select count(*) as lines, md5(string_agg((to_jsonb(e) - 'audience')::text, '|' order by e.id)) as sum from public.events e where e.campaign_id = '${world.campaignId}'`,
  );
/** Runs the migration's first statement that starts with these words, kept to this campaign: other tests' lines are not this test's to change. */
function runStatement(start: string, words: string) {
  const at = MIGRATION.indexOf(start);
  const statement = MIGRATION.slice(at, MIGRATION.indexOf(';', at) + 1);
  if (at < 0 || !statement.includes(words)) throw new Error(`The migration’s statement “${start}” is not the one this test reads.`);
  runSql(sqlTarget(), statement.replace(words, `${words}e.campaign_id = '${world.campaignId}' and `));
}

let before: { player: Record<string, number>; gm: Record<string, number>; contents: string };
let after: typeof before;

beforeAll(async () => {
  world = await buildWorld();
  await save({ id: 'lamp', name: 'Lamp of ashes', category: 'trinket', cursed: true });
  await save({ id: 'bell', name: 'Bell of barrows', category: 'trinket', cursed: true, gmOnly: ['cursed'] });
  await ok(deleteHomebrewEntry, { campaignId: world.campaignId, kind: 'item', packEntryId: 'bell' });
  await save({ id: 'hook', name: 'Reed hook', category: 'trinket' });
  const rope = { id: 'rope', name: 'Reed rope', category: 'trinket' };
  for (const item of [
    { id: 'ring', name: 'Eel ring', category: 'trinket', cursed: true },
    { id: 'cup', name: 'Tin cup', category: 'trinket' },
  ]) {
    const name = `Pack of the ${item.id}`;
    const packId = await ok(importPack, { pack: packOf(name, '1', [rope]) });
    await ok(attachPack, { campaignId: world.campaignId, packId });
    await ok(updatePack, { packId, ownerUserId: world.gm.id, pack: packOf(name, '2', [rope, item]) });
  }

  // As stored before the log followed the mask: every one of these lines is everyone's.
  runSql(sqlTarget(), `update public.events set audience = 'all' where campaign_id = '${world.campaignId}' and target_table in ('library_entries', 'campaign_packs')`);
  const read = async () => ({ player: await linesReadBy(world.playerA), gm: await linesReadBy(world.gm), contents: contents() });
  before = await read();
  runStatement('with lines as (', `update public.events e set audience = 'gm'\nfrom masked m\nwhere `);
  runStatement('with named as (', `update public.events e set audience = 'gm'\nwhere `);
  after = await read();
}, 300_000);
afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('stored lines about a masked item become the GM’s', () => {
  it('before the statements run, a player and the GM read every line', () => {
    expect(before.player).toEqual(before.gm);
    expect(Object.values(before.player).every((count) => count > 0)).toBe(true);
  });

  it('a player reads no line of a masked homebrew item', () => {
    expect(after.player['Lamp of ashes']).toBe(0);
  });

  it('a player reads no line of a homebrew item its hidden part masked, since deleted', () => {
    expect(after.player['Bell of barrows']).toBe(0);
  });

  it('a player reads no Update line that names a masked item', () => {
    expect(after.player['Eel ring']).toBe(0);
  });

  it('a player still reads the lines of a plain homebrew item and of a plain item an Update added', () => {
    expect([after.player['Reed hook'], after.player['Tin cup']]).toEqual([before.player['Reed hook'], before.player['Tin cup']]);
  });

  it('the GM still reads every line, and nothing but who may read them changed', () => {
    expect(after.gm).toEqual(before.gm);
    expect(after.contents).toEqual(before.contents);
  });
});
