// The two doors of an Undo for the clock's and the sessions' commands (FX3-15 expand part 2, #937): the toast's Undo
// (on the row the command answered) and the log's Undo (on the event itself) must leave the campaign the same. The
// generic test (answeredRows.test.ts) checks the row; this checks the toast's door never undoes less or more than the
// log's. Every name is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { stateAfterUndo, type RowCase } from '../answeredRows.ts';
import { CLOCK_AND_SESSION_ROW_CASES } from './clockAndSessions.ts';

const registry = createAppRegistry();

/** The rows these commands change, with the real time of day each was written left out (the two runs differ by ms). */
const TABLES = ['campaigns', 'campaign_clocks', 'sessions', 'expeditions', 'expedition_places', 'places', 'group_places'] as const;

/** Runs the case's command as its person (the GM in every case here), then undoes it by one door; gives the rows after. */
const runThenUndo = (c: RowCase, door: 'toast' | 'log') => stateAfterUndo(registry, c, door, TABLES);

describe("the clock's and the sessions' Undo, by the toast and by the log (FX3-15, #937)", () => {
  // Purpose: the GM who taps Undo in a toast gets the same campaign back as one who taps Undo on the log's line.
  it.each(CLOCK_AND_SESSION_ROW_CASES.map((c) => [c.what, c] as const))('%s: both doors leave the same state', async (_what, c) => {
    expect(await runThenUndo(c, 'toast')).toEqual(await runThenUndo(c, 'log'));
  });
});
