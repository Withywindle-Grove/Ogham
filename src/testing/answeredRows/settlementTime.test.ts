// The two doors of an Undo for a character's time (STL9, #1146): the toast's Undo (on the row the command answered) and
// the log's Undo (on the event itself) must leave the campaign the same. Every name is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { stateAfterUndo, type RowCase } from '../answeredRows.ts';
import { SETTLEMENT_TIME_ROW_CASES } from './settlementTime.ts';

const registry = createAppRegistry();

/** The rows these commands change. */
const TABLES = ['character_time', 'requests', 'character_settlements'] as const;

const runThenUndo = (c: RowCase, door: 'toast' | 'log') => stateAfterUndo(registry, c, door, TABLES);

describe("the Undo of a character's time and of the GM's Yes to a second visit, by the toast and by the log (STL9)", () => {
  // Purpose: a player or GM who taps Undo in a toast gets the same campaign back as one who taps Undo on the log.
  it.each(SETTLEMENT_TIME_ROW_CASES.map((c) => [c.what, c] as const))('%s: both doors leave the same state', async (_what, c) => {
    expect(await runThenUndo(c, 'toast')).toEqual(await runThenUndo(c, 'log'));
  });

  // Purpose: the Undo of a visit is a reversing mark (hard rule 4): the row stays, marked undone.
  it("a player's Undo of Wren's visit marks the visit undone and keeps it", async () => {
    const after = await runThenUndo(SETTLEMENT_TIME_ROW_CASES[0]!, 'toast');
    expect((after.character_time as { kind: string; undone: boolean }[]).map((t) => [t.kind, t.undone])).toEqual([['visit', true]]);
  });

  // Purpose: one Undo of the GM's Yes takes back both the answer and the visit it recorded.
  it("the GM's Undo of a Yes puts the request back to waiting and marks the visit undone", async () => {
    const after = await runThenUndo(SETTLEMENT_TIME_ROW_CASES[3]!, 'log');
    expect((after.requests as { status: string }[]).map((r) => r.status)).toEqual(['waiting']);
    expect((after.character_time as { id: string; undone: boolean }[]).filter((t) => t.id !== 'time-first').map((t) => t.undone)).toEqual([true]);
  });
});
