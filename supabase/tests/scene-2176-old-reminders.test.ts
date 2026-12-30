// #2176: when the new Scene goes live, every GM reminder that still runs is stopped, once
// (…_scene_2176_old_reminders_stop.sql). The migration ran before these reminders were made, so its statement
// is read out of its file and run on this test's own campaigns alone. TEST project or a local database only; invented
// words.
//
// Purposes, one sentence each:
//   - A public reminder and the GM's own that run are stopped, in a retired campaign too, and nothing else in their rows
//     changes but what the table's own triggers set: not when it was set going, though the clock has moved since.
//   - A reminder stopped before, or whose making was undone, keeps its row exactly; no row is removed.
//   - Each stop has one log line, as "Stop it" gave one, with no person on it, so the log offers the GM no Undo of it.
//   - Undo of a stopped reminder's "made" line is refused, so the row stays stopped and as it is.
//   - As a player, allowed: the line of a public reminder. Not allowed: the line, or any word, of one the GM's only.
//   - A second run changes no row and writes no line.
//   - The new Scene's timer goes on, and the table's triggers are on again: a retired campaign still refuses a change.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange, undoOffered } from '../../src/core/undo.ts';
import { advanceTime, toClock } from '../../src/modules/expedition/play.ts';
import { addReminder, editReminder, type ReminderFields } from '../../src/modules/expedition/reminderPlay.ts';
import { startTimer } from '../../src/modules/expedition/timers.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const MIGRATION = Object.values(
  import.meta.glob<string>('../migrations/*_scene_2176_old_reminders_stop.sql', { query: '?raw', import: 'default', eager: true }),
)[0]!.replaceAll('\r\n', '\n');

type Row = Record<string, unknown> & { id: string; label: string };

let world: World;
let campaignId = '';
let retiredId = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function ok<I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(world.gm), (await loadCurrentUser(asDb(world.gm))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const fields = (label: string, isPublic: boolean): ReminderFields => ({
  label,
  kind: 'check',
  encounterCheck: true,
  every: { value: 2, unit: 'turn' },
  isPublic,
  chance: { die: 'd6', on: [1] },
  tableId: 'bog-things',
  note: 'Mind the sluice.',
});
const add = (label: string, isPublic: boolean, campaign = campaignId) => ok(addReminder, { campaignId: campaign, fields: fields(label, isPublic) });

/** Runs the migration's statement, kept to this test's campaigns: other tests' reminders are not this test's to stop. */
function runMigration() {
  const words = 'where r.active and not r.undone';
  if (MIGRATION.split(words).length !== 2) throw new Error('The migration’s statement is not the one this test reads.');
  runSql(sqlTarget(), MIGRATION.slice(MIGRATION.indexOf('do $$')).replace(words, `${words} and r.campaign_id in ('${campaignId}', '${retiredId}')`));
}
const rowsNow = async () =>
  Object.fromEntries((must(await world.admin.from('reminders').select('*').in('campaign_id', [campaignId, retiredId])) as Row[]).map((row) => [row.label, row]));
/** Every log line of the reminders that this person reads, oldest first. */
const linesOf = async (person: { db: World['admin'] }) =>
  must(await person.db.from('events').select('*').in('campaign_id', [campaignId, retiredId]).eq('target_table', 'reminders').order('seq')) as Record<string, unknown>[];
const timersNow = async () => must(await world.admin.from('campaign_timers').select('*').eq('campaign_id', campaignId));

let before: { rows: Record<string, Row>; lines: Record<string, unknown>[]; playerLines: Record<string, unknown>[]; timers: unknown };
let after: typeof before;
let again: typeof before;
/** The lines the first run wrote, by the reminder's words. */
const stops = (lines: Record<string, unknown>[], known: Record<string, unknown>[]) => {
  const old = new Set(known.map((line) => line.id));
  const labels = new Map(Object.values(after.rows).map((row) => [row.id, row.label]));
  return lines.filter((line) => !old.has(line.id)).map((line) => ({ label: labels.get(line.target_id as string), line }));
};

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  const retired = must(await world.admin.from('campaigns').insert({ name: 'The Silted Ferry', created_by: world.gm.id }).select().single());
  retiredId = retired.id as string;
  must(await world.admin.from('members').insert({ campaign_id: retiredId, user_id: world.gm.id, base_role: 'gm' }).select());

  await ok(addReminder, { campaignId, fields: { ...fields('Check the lamps', true), kind: 'reminder', encounterCheck: false, chance: null, tableId: null } });
  await add('Listen for bog lurkers', false);
  const stopped = await add('Feed the mule', true);
  await ok(editReminder, { campaignId, reminder: stopped, changes: { active: false } });
  const undone = await add('Count the oars', false);
  const made = must(await world.admin.from('events').select('id').eq('target_id', undone.id).eq('type', 'reminder.add').single());
  await ok(undoChange, { campaignId, eventId: made.id as string, authorUserId: world.gm.id });
  await add('Bail the ferry', false, retiredId);
  must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', retiredId).select());
  await ok(startTimer, { campaignId, minutes: 30 });
  const clock = toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', campaignId).single()));
  await ok(advanceTime, { campaignId, clock, seconds: 1800 });

  const read = async () => ({ rows: await rowsNow(), lines: await linesOf({ db: world.admin }), playerLines: await linesOf(world.playerA as unknown as { db: World['admin'] }), timers: await timersNow() });
  before = await read();
  runMigration();
  after = await read();
  runMigration();
  again = await read();
}, 300_000);
afterAll(async () => {
  await world.admin.from('campaigns').delete().eq('id', retiredId);
  await tearDownWorld(world);
}, 60_000);

describe('every old reminder that still runs is stopped at go-live (#2176)', () => {
  it('stops a public one, one the GM’s only and one in a retired campaign, and changes nothing else in the row', () => {
    for (const label of ['Check the lamps', 'Listen for bog lurkers', 'Bail the ferry']) {
      const was = before.rows[label]!;
      expect(was.active, label).toBe(true);
      expect(after.rows[label], label).toEqual({ ...was, active: false, version: (was.version as number) + 1, updated_at: after.rows[label]!.updated_at });
    }
  });

  it('leaves one stopped before and one undone exactly as they were, and removes no row', () => {
    expect(before.rows['Feed the mule']).toMatchObject({ active: false, undone: false });
    expect(before.rows['Count the oars']).toMatchObject({ active: true, undone: true });
    for (const label of ['Feed the mule', 'Count the oars']) expect(after.rows[label], label).toEqual(before.rows[label]);
    expect(Object.keys(after.rows).sort()).toEqual(Object.keys(before.rows).sort());
  });

  it('writes one line for each stop, as “Stop it” did, with no person on it and so no Undo in the log', () => {
    const byHand = before.lines.find((line) => line.type === 'reminder.edit')!;
    const written = stops(after.lines, before.lines);
    expect(written.map((stop) => stop.label).sort()).toEqual(['Bail the ferry', 'Check the lamps', 'Listen for bog lurkers']);
    for (const { line } of written) {
      expect(line).toMatchObject({ type: byHand.type, level: byHand.level, before: byHand.before, after: byHand.after, reveal_at: byHand.reveal_at, actor_user_id: null });
      expect(undoOffered(line.actor_user_id as null, { gm: true, userId: world.gm.id })).toBe(false);
    }
  });

  it('refuses Undo of a stopped reminder’s “made” line, and the row stays as it is', async () => {
    const row = after.rows['Listen for bog lurkers']!;
    const made = after.lines.find((line) => line.target_id === row.id && line.type === 'reminder.add')!;
    await expect(ok(undoChange, { campaignId, eventId: made.id as string, authorUserId: world.gm.id })).rejects.toThrow("That's changed since. Undo the later change first.");
    expect((await rowsNow())['Listen for bog lurkers']).toEqual(row);
  });

  it('a player reads the line of the public one only, and no word of the GM’s own', () => {
    expect(stops(after.playerLines, before.playerLines).map((stop) => stop.label)).toEqual(['Check the lamps']);
    expect(JSON.stringify(after.playerLines)).not.toContain('bog lurkers');
  });

  it('a second run changes no row and writes no line', () => {
    expect(again).toEqual(after);
  });

  it('leaves the new Scene’s timer alone, and a retired campaign still refuses a change', async () => {
    expect(before.timers).toHaveLength(1);
    expect(after.timers).toEqual(before.timers);
    const tried = await world.admin.from('reminders').update({ label: 'Mend the ferry' }).eq('id', after.rows['Bail the ferry']!.id).select();
    expect(tried.error?.message).toBe('This campaign is retired, so nothing in it can change.');
  });

  it('a change after it is logged as before', async () => {
    const made = await add('Trim the wicks', true);
    await ok(editReminder, { campaignId, reminder: made, changes: { active: false } });
    const lines = must(await world.admin.from('events').select('type, actor_user_id').eq('target_id', made.id).order('seq'));
    expect(lines).toEqual([
      { type: 'reminder.add', actor_user_id: world.gm.id },
      { type: 'reminder.edit', actor_user_id: world.gm.id },
    ]);
  });
});
