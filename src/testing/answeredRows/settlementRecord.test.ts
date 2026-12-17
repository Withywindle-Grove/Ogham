// The two doors of an Undo for where a character is (STL3, #1141): the toast's Undo (on the row the command answered)
// and the log's Undo (on the event itself) must leave the campaign the same. Every name is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { stateAfterUndo, type RowCase } from '../answeredRows.ts';
import { SETTLEMENT_RECORD_ROW_CASES } from './settlementRecord.ts';

const registry = createAppRegistry();

/** The rows these commands change. */
const TABLES = ['expeditions', 'character_settlements', 'places', 'campaign_clocks', 'campaigns'] as const;

const runThenUndo = (c: RowCase, door: 'toast' | 'log') => stateAfterUndo(registry, c, door, TABLES);

describe('the Undo of End expedition at a place and of Asynchronous, by the toast and by the log (STL3)', () => {
  // Purpose: a GM who taps Undo in a toast gets the same campaign back as one who taps Undo on the log.
  it.each(SETTLEMENT_RECORD_ROW_CASES.map((c) => [c.what, c] as const))('%s: both doors leave the same state', async (_what, c) => {
    expect(await runThenUndo(c, 'toast')).toEqual(await runThenUndo(c, 'log'));
  });

  // Purpose: End expedition at a place's one Undo puts the clock and the expedition back and marks Wren's arrival undone.
  it("End expedition at a new settlement: its Undo puts the clock back, reopens the expedition and undoes Wren's arrival", async () => {
    const atNew = SETTLEMENT_RECORD_ROW_CASES[0]!;
    const after = await runThenUndo(atNew, 'toast');
    const clock = (after.campaign_clocks as { seconds: number }[])[0]!;
    expect(clock.seconds).toBe(0);
    expect((after.expeditions as { ended_at: number | null }[]).map((x) => x.ended_at)).toEqual([null]);
    expect((after.character_settlements as { undone: boolean }[]).map((s) => s.undone)).toEqual([true]);
  });
});
