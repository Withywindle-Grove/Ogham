// The two doors of an Undo for the clock's and the sessions' commands (FX3-15 expand part 2, #937): the toast's Undo
// (on the row the command answered) and the log's Undo (on the event itself) must leave the campaign the same. The
// generic test (answeredRows.test.ts) checks the row; this checks the toast's door never undoes less or more than the
// log's. Every name is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { undoChange, undoLatest } from '../../core/undo.ts';
import { rowWorld, type RowCase } from '../answeredRows.ts';
import { CLOCK_AND_SESSION_ROW_CASES } from './clockAndSessions.ts';

const registry = createAppRegistry();

/** The rows these commands change, with the real time of day each was written left out (the two runs differ by ms). */
const TABLES = ['campaigns', 'campaign_clocks', 'sessions', 'expeditions', 'expedition_places', 'places', 'group_places'] as const;
const isTimeOfDay = (value: unknown) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value);
const stateOf = (w: ReturnType<typeof rowWorld>) =>
  Object.fromEntries(
    TABLES.map((t) => [t, ((w.fake.tables as Record<string, Record<string, unknown>[] | undefined>)[t] ?? []).map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => !isTimeOfDay(v))))]),
  );

/** Runs the case's command, then undoes it by one door; gives the campaign's rows after. */
async function runThenUndo(c: RowCase, door: 'toast' | 'log') {
  const w = rowWorld();
  w.fake.signInAs(w.gm.id);
  const requestId = 'request-of-the-case';
  const result = await runCommand(registry, w.fake.db, w.gm, c.command, c.input(w) as never, { requestId });
  if (!result.ok) throw new Error(result.message);
  if (door === 'toast') {
    expect(await undoLatest(registry, w.fake.db, w.gm, w.campaignId, c.command.name, result.target ?? null)).toMatchObject({ kind: 'undone', result: { ok: true } });
  } else {
    // The log's Undo names the change's own line.
    const line = w.fake.tables.events.find((e) => e.request_id === requestId && e.type === c.command.name)!;
    expect(await runCommand(registry, w.fake.db, w.gm, undoChange, { campaignId: w.campaignId, eventId: String(line.id), authorUserId: w.gm.id })).toMatchObject({ ok: true });
  }
  return stateOf(w);
}

describe("the clock's and the sessions' Undo, by the toast and by the log (FX3-15, #937)", () => {
  // Purpose: the GM who taps Undo in a toast gets the same campaign back as one who taps Undo on the log's line.
  it.each(CLOCK_AND_SESSION_ROW_CASES.map((c) => [c.what, c] as const))('%s: both doors leave the same state', async (_what, c) => {
    expect(await runThenUndo(c, 'toast')).toEqual(await runThenUndo(c, 'log'));
  });
});
