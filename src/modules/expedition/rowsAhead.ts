// The eyes of a place's book text while the GM reads the place ahead (#2388; mbm-5; Francis, 2026-12-28). An eye opened
// there waits for one group: the database shows the row to that group at its arrival, with the words the pack has then
// (private.show_rows_ahead), and the hidden ways the row describes. Until then players get nothing, not even that
// something waits (hard rule 5). Data and logic only (src/app/bookRowEyes.tsx draws the eyes). The eye at the group's own
// place: bookRowShows.ts.
import { defineCommand, fromError, isGm, ok, type CommandResult } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import type { BookRowInput } from './bookRowShows.ts';
import { rowAheadSentence } from './placeLog.ts';
import { showIdOf } from './placePlay.ts';

/** A row of a place read ahead: the place by its entry in its pack, as the campaign may have no place of it yet. */
export interface RowAheadInput extends Omit<BookRowInput, 'placeId'> {
  packId: string;
  entryId: string;
}

/** Open / shut one eye. Its answer is the id of the row's record; null: there is none, so nothing waits. */
const rowReadying = (name: string, ready: boolean) =>
  defineCommand({
    name,
    describe: rowAheadSentence(ready),
    // The first tap makes the record, and Undo marks it undone; any later tap is a change of it.
    ...(ready ? { undo: ['making'] as const } : {}),
    log: 'verbose',
    target: (input: RowAheadInput) => ({ campaignId: input.campaignId }),
    allowed: (user, target) => isGm(user, target.campaignId),
    wrote: (_input, id: string | null) => (id ? { table: 'place_rows_ahead', id } : null),
    run: async (db, _user, input): Promise<CommandResult<string | null>> => {
      const { data, error } = await db.rpc('ready_place_row', {
        campaign: input.campaignId,
        pack: input.packId,
        place_entry: input.entryId,
        party_group: input.group,
        book_row: input.rowId,
        ready_it: ready,
        ...(input.tableRow === undefined ? {} : { tapped_row: input.tableRow }),
      });
      return error ? fromError(error) : ok(showIdOf(data));
    },
  });

/** Open the eye of a row at a place read ahead: it waits for the group. */
export const readyBookRow = rowReadying('place.readyRow', true);
/** Shut it: nothing waits, and a row the group was shown on an earlier visit is hidden. */
export const unreadyBookRow = rowReadying('place.unreadyRow', false);

export const ROW_AHEAD_COMMANDS = [readyBookRow, unreadyBookRow] as const;

/** A row whose eye stands open at a place read ahead. */
export interface RowAhead {
  rowId: string;
  /** The table's row; null for any other row. */
  tableRow: number | null;
  /** It waits for the arrival; false: the group was shown it on an earlier visit, and still reads it. */
  waits: boolean;
}

/** The open eyes of a place read ahead for one group, the GM's, in one read; null if they couldn't be loaded. */
export async function loadRowsAhead(db: Db, { campaignId, packId, entryId, group }: Pick<RowAheadInput, 'campaignId' | 'packId' | 'entryId' | 'group'>): Promise<RowAhead[] | null> {
  const { data, error } = await db.rpc('place_rows_ready', { campaign: campaignId, pack: packId, place_entry: entryId, party_group: group });
  return error ? null : data.map((row) => ({ rowId: row.row_id, tableRow: row.table_row, waits: row.waits }));
}
