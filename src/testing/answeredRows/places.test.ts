// The two doors of an Undo for the commands of places, pieces and towns (FX3-15 expand part 3, #938): the toast's Undo
// (on the row the command answered) and the log's Undo (on the event itself) must leave the campaign the same. The
// generic test (answeredRows.test.ts) checks the row; this checks the toast's door never undoes less or more than the
// log's. Every name is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { rowWorld, stateAfterUndo, type RowCase } from '../answeredRows.ts';
import { PLACE_ROW_CASES } from './places.ts';

const registry = createAppRegistry();

/** The rows these commands change, with the real time of day each was written left out (the two runs differ by ms). */
const TABLES = [
  'campaigns', 'campaign_clocks', 'expeditions', 'places', 'group_places', 'place_moves', 'place_pieces', 'piece_shows', 'town_piece_shows', 'place_row_shows', 'place_rows_ahead', 'magic_row_shows',
  'place_rule_switches', 'knowledge_shares', 'way_states', 'assets', 'inventory_lines',
] as const;

/** Runs the case's command as its person (the GM in every case here), then undoes it by one door; gives the rows after. */
const runThenUndo = (c: RowCase, door: 'toast' | 'log') => stateAfterUndo(registry, c, door, TABLES);

describe("the Undo of places, pieces and towns, by the toast and by the log (FX3-15, #938)", () => {
  // Purpose: the GM who taps Undo in a toast gets the same campaign back as one who taps Undo on the log's line.
  it.each(PLACE_ROW_CASES.filter((c) => !c.noUndo).map((c) => [c.what, c] as const))('%s: both doors leave the same state', async (_what, c) => {
    expect(await runThenUndo(c, 'toast')).toEqual(await runThenUndo(c, 'log'));
  });

  // Purpose: an eye that changed nothing (Hide on a piece never shown on the visit) answers no row, so its toast's Undo
  // says "Nothing to undo" rather than taking back another piece's change.
  it('a Hide that wrote nothing answers no row', async () => {
    const hide = PLACE_ROW_CASES.find((c) => c.command.name === 'place.hidePiece')!;
    const w = rowWorld();
    w.fake.signInAs(w.gm.id);
    const input = hide.input(w) as { row: { id: string }; piece: { id: string } };
    w.fake.tables.piece_shows.splice(0);
    const result = await runCommand(registry, w.fake.db, w.gm, hide.command, input as never);
    expect(result).toMatchObject({ ok: true, target: null });
  });
});
