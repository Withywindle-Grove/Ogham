// The two doors of an Undo for a creature's picture (M3 of the Scene build, #1664): the toast's Undo (on the row the
// command answered) and the log's Undo (on the event itself) must leave the campaign the same. The generic test
// (answeredRows.test.ts) checks the row. Every name is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { stateAfterUndo } from '../answeredRows.ts';
import { PICTURE_ROW_CASES } from './pictures.ts';

const registry = createAppRegistry();

/** What was shown, who put it away, and the copies. */
const TABLES = ['picture_shows', 'picture_put_aways', 'assets'] as const;

describe("a creature's picture: Undo by the toast and by the log (#1664)", () => {
  // Purpose: a show, a show after a hide, a hide and a put-away, each undone from its toast, leave the same rows as when
  // undone from the log's line.
  it.each(PICTURE_ROW_CASES.map((c) => [c.what, c] as const))('%s: both doors leave the same state', async (_what, c) => {
    expect(await stateAfterUndo(registry, c, 'toast', TABLES)).toEqual(await stateAfterUndo(registry, c, 'log', TABLES));
  });
});
