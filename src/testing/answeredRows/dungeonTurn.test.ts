// The two doors of an Undo for the dungeon turn's commands (DT-A, #944): the toast's Undo (on the row the command
// answered) and the log's Undo (on the event itself) must leave the campaign the same; a replaced choice included, whose
// one Undo marks the new line undone and opens the old one. Every name is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { stateAfterUndo, type RowCase } from '../answeredRows.ts';
import { DUNGEON_TURN_ROW_CASES } from './dungeonTurn.ts';

const registry = createAppRegistry();

/** The rows these commands change. */
const TABLES = ['turn_actions', 'turn_states', 'way_reveals', 'door_states', 'campaign_clocks'] as const;

const runThenUndo = (c: RowCase, door: 'toast' | 'log') => stateAfterUndo(registry, c, door, TABLES);

describe("the Undo of the dungeon turn's commands, by the toast and by the log (DT-A)", () => {
  // Purpose: a player or the GM who taps Undo in a toast gets the same campaign back as one who taps Undo on the log.
  it.each(DUNGEON_TURN_ROW_CASES.map((c) => [c.what, c] as const))('%s: both doors leave the same state', async (_what, c) => {
    expect(await runThenUndo(c, 'toast')).toEqual(await runThenUndo(c, 'log'));
  });

  // Purpose: a replaced choice's one Undo puts the old line back live and marks the new one undone; nothing is removed.
  it("a replaced choice's Undo opens the old line again", async () => {
    const replace = DUNGEON_TURN_ROW_CASES.find((c) => c.what.includes('replaces'))!;
    const after = (await runThenUndo(replace, 'toast')).turn_actions as { action_id: string; closed: string | null; undone: boolean }[];
    expect(after.map((l) => [l.action_id, l.closed, l.undone])).toEqual([['listen', null, false], ['other', null, true]]);
  });
});
