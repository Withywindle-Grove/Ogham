// The two doors of an Undo for the commands of camp, travel and groups (FX3-15 expand part 4, #939): the toast's Undo
// (on the row the command answered) and the log's Undo (on the event itself) must leave the campaign the same. The
// generic test (answeredRows.test.ts) checks the row; this checks the toast's door never undoes less or more than the
// log's. Every name is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { undoChange, undoLatest } from '../../core/undo.ts';
import { rowWorld, type RowCase } from '../answeredRows.ts';
import { CAMP_TRAVEL_GROUP_ROW_CASES } from './campTravelGroups.ts';

const registry = createAppRegistry();

/** The rows these commands change, with the real time of day each was written left out (the two runs differ by ms). */
const TABLES = ['camps', 'camp_entries', 'inventory_lines', 'travel_groups', 'travel_group_secrets', 'group_places', 'places', 'group_lost', 'party_groups', 'party_group_members', 'marching_orders'] as const;
const isTimeOfDay = (value: unknown) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value);
const stateOf = (w: ReturnType<typeof rowWorld>) =>
  Object.fromEntries(
    TABLES.map((t) => [t, ((w.fake.tables as Record<string, Record<string, unknown>[] | undefined>)[t] ?? []).map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => !isTimeOfDay(v))))]),
  );

/** Runs the case's command as its person, then undoes it by one door; gives the campaign's rows after. */
async function runThenUndo(c: RowCase, door: 'toast' | 'log') {
  const w = rowWorld();
  const user = c.who === 'gm' ? w.gm : w.player;
  w.fake.signInAs(user.id);
  const requestId = 'request-of-the-case';
  const result = await runCommand(registry, w.fake.db, user, c.command, c.input(w) as never, { requestId });
  if (!result.ok) throw new Error(result.message);
  if (door === 'toast') {
    expect(await undoLatest(registry, w.fake.db, user, w.campaignId, c.command.name, result.target ?? null)).toMatchObject({ kind: 'undone', result: { ok: true } });
  } else {
    // The log's Undo names the change's own line.
    const line = w.fake.tables.events.find((e) => e.request_id === requestId && e.type === c.command.name)!;
    expect(await runCommand(registry, w.fake.db, user, undoChange, { campaignId: w.campaignId, eventId: String(line.id), authorUserId: user.id })).toMatchObject({ ok: true });
  }
  return stateOf(w);
}

describe('the Undo of camp, travel and group changes, by the toast and by the log (FX3-15, #939)', () => {
  // Purpose: a player or GM who taps Undo in a toast gets the same camp, travel day, Lost mark, groups or marching order
  // back as one who taps Undo on the log's line.
  it.each(CAMP_TRAVEL_GROUP_ROW_CASES.map((c) => [c.what, c] as const))('%s: both doors leave the same state', async (_what, c) => {
    expect(await runThenUndo(c, 'toast')).toEqual(await runThenUndo(c, 'log'));
  });
});
