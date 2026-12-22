// #1722 (hard rule 5): the log lines about a homebrew condition with a secret part, stored before #968 filed them as the
// GM's, become the GM's: they hold the condition's true name. The one-off statement is in migration
// 20261222121000_fix_1584_log_follows_mask.sql. Here such lines are stored as they once were (everyone's, without the
// list of secret parts), the statement is read out of the migration's file and run on this test's own campaign alone, and
// the log is read through each person's own client. TEST project or a local database only; invented names.
//
// Purposes, one sentence each:
//   - As a player, not allowed: the stored lines of a homebrew secret condition saved and changed, whether its name or
//     only its notes are secret.
//   - As a player, not allowed: the stored lines of one since deleted.
//   - As a player, not allowed: the stored lines of one opened since (an unsure line is closed).
//   - As a player, allowed: the lines of an open homebrew condition saved, changed and deleted, and of a homebrew item.
//   - The GM reads every line as before, and no line is removed or changed but for who may read it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { deleteHomebrewEntry, saveHomebrewEntry } from '../../src/modules/library/homebrew.ts';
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
const save = (kind: 'condition' | 'item', data: Fields) => ok(saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve', kind, data });
const drop = (packEntryId: string) => ok(deleteHomebrewEntry, { campaignId: world.campaignId, kind: 'condition', packEntryId });

const NAMES = ['Bog dread', 'Mire chill', 'Eel sleep', 'Reed fever', 'Fen-soaked', 'Reed rope'];
/** How many of the log's lines about homebrew entries a person reads, by the name they hold. */
async function linesReadBy(person: Person): Promise<Record<string, number>> {
  const lines = must(await person.db.from('events').select('before, after').eq('campaign_id', world.campaignId).eq('target_table', 'library_entries'));
  return Object.fromEntries(NAMES.map((name) => [name, lines.filter((line) => JSON.stringify(line).includes(name)).length]));
}
/** Every line of the campaign without who may read it: how many, and one sum over their contents. */
const contents = () =>
  runSql(
    sqlTarget(),
    `select count(*) as lines, md5(string_agg((to_jsonb(e) - 'audience')::text, '|' order by e.id)) as sum from public.events e where e.campaign_id = '${world.campaignId}'`,
  );

let before: { player: Record<string, number>; gm: Record<string, number>; contents: string };
let after: typeof before;

beforeAll(async () => {
  world = await buildWorld();
  const secret = { appearsAs: 'Restless', gmOnly: ['name'] };
  // Its name secret, saved and changed.
  await save('condition', { id: 'bog-dread', name: 'Bog dread', icon: '☽', ...secret });
  await save('condition', { id: 'bog-dread', name: 'Bog dread', icon: '☂', ...secret });
  // Only its notes secret.
  await save('condition', { id: 'mire-chill', name: 'Mire chill', notes: 'It ends at dawn', gmOnly: ['notes'] });
  // Since deleted.
  await save('condition', { id: 'eel-sleep', name: 'Eel sleep', ...secret });
  await drop('eel-sleep');
  // Opened since.
  await save('condition', { id: 'reed-fever', name: 'Reed fever', ...secret });
  await save('condition', { id: 'reed-fever', name: 'Reed fever' });
  // Never secret: a condition saved, changed and deleted, and an item.
  await save('condition', { id: 'fen-soaked', name: 'Fen-soaked' });
  await save('condition', { id: 'fen-soaked', name: 'Fen-soaked', icon: '☂' });
  await drop('fen-soaked');
  await save('item', { id: 'rope', name: 'Reed rope', category: 'trinket' });

  // As stored before #968: everyone's, and the entry's readable part without the list of its secret parts.
  runSql(
    sqlTarget(),
    `update public.events set audience = 'all', before = before #- '{data,gmOnly}', after = after #- '{data,gmOnly}' where campaign_id = '${world.campaignId}' and target_table = 'library_entries'`,
  );
  const read = async () => ({ player: await linesReadBy(world.playerA), gm: await linesReadBy(world.gm), contents: contents() });
  before = await read();

  // The migration's statement, kept to this campaign: other tests' lines are not this test's to change.
  const from = MIGRATION.indexOf('with conditions as (');
  if (from >= 0) {
    const statement = MIGRATION.slice(from, MIGRATION.indexOf(';', from) + 1);
    const mine = statement.replace(/(update public\.events e set audience = 'gm'\s+from secret s\s+where )/, `$1e.campaign_id = '${world.campaignId}' and `);
    if (mine === statement) throw new Error('The migration’s statement is not the one this test reads.');
    runSql(sqlTarget(), mine);
  }
  after = await read();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('stored lines about a homebrew condition with a secret part become the GM’s', () => {
  it('before the statement runs, a player and the GM read every line', () => {
    expect(before.player).toEqual(before.gm);
    expect(Object.values(before.player).every((count) => count > 0)).toBe(true);
  });

  it.fails('#1722:a player reads no line of a condition whose name is secret', () => {
    expect(after.player['Bog dread']).toBe(0);
  });

  it.fails('#1722:a player reads no line of a condition whose notes alone are secret', () => {
    expect(after.player['Mire chill']).toBe(0);
  });

  it.fails('#1722:a player reads no line of a secret condition since deleted', () => {
    expect(after.player['Eel sleep']).toBe(0);
  });

  it.fails('#1722:a player reads no line of a secret condition opened since', () => {
    expect(after.player['Reed fever']).toBe(0);
  });

  it('a player still reads every line of an open condition and of an item', () => {
    expect([after.player['Fen-soaked'], after.player['Reed rope']]).toEqual([before.player['Fen-soaked'], before.player['Reed rope']]);
  });

  it('the GM still reads every line, and nothing but who may read them changed', () => {
    expect(after.gm).toEqual(before.gm);
    expect(after.contents).toEqual(before.contents);
  });
});
