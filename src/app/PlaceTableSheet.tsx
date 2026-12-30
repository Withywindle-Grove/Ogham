// A table's rows at the GM's place (#1675; scene-build SB4; page 97, 97-G34, approved 2026-12-21): a tap on a table in
// the book's words, or on one under Tables, opens its rows, and a tap on a row applies it, one thing for a tap:
//   * a row that names creatures starts the encounter with them, as a Danger box's tap does;
//   * a row that leads to another table opens that table next, with Back;
//   * any other row is kept in the log as rolled by hand (`tables.readByHand`), for the GM alone, with Undo on the toast.
// The app never rolls. At a place read ahead the rows can be read, and a tap says that the party isn't there.
import { useRef, useState } from 'react';
import { runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { tableEntriesOf } from '../modules/expedition/placeRules.ts';
import { withRowLinks } from '../modules/expedition/rowLinks.ts';
import { readTableByHand } from '../modules/expedition/tablePins.ts';
import { readTable, rowLeadsTo, tableLookup, type ReadTable, type TableRow } from '../modules/expedition/tables.ts';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged } from './campaignLog.tsx';
import { TableRollPopUp, tapToast, type TableTap } from './EncounterTables.tsx';
import { bookReader, type AtHandRead } from './placeLinesAtHand.ts';
import type { foesToMeet } from './placeMeet.ts';
import { registry } from './services.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';

/** The creatures a row names, as a Danger box names its own. */
export type RowFoes = Parameters<typeof foesToMeet>[0];

/** A table opened at a place: the campaign's tables in play, the place's own pack's first, their rows' links found. */
export interface OpenedTable {
  tables: ReadonlyMap<string, ReadTable>;
  tableId: string;
  /** The creatures a row names; one no pack has keeps its place, with no entry. */
  foesOf: (row: TableRow) => RowFoes;
}

/** The table a place names, ready to open; null when no attached pack has it in play. */
export function openedTable(read: AtHandRead, packId: string | null, tableId: string): OpenedTable | null {
  const entryOf = tableEntriesOf(read.entries, packId);
  const first = entryOf(tableId)?.packEntryId;
  const tables = new Map<string, ReadTable>();
  for (const { packEntryId: id } of read.entries.filter((e) => e.kind === 'table')) {
    const entry = tables.has(id) ? null : entryOf(id);
    const table = entry && readTable(entry.packEntryId, entry.name, entry.data);
    if (table) tables.set(table.id, table);
  }
  if (first === undefined || !tables.has(first)) return null;
  const { byRef } = bookReader(read, packId);
  const foe = (id: string | null, count: string | null) => (id === null ? [] : [{ statBlockId: id, count: count ?? '', entry: byRef(`statBlock/${id}`) }]);
  return {
    tables: withRowLinks(tables, read),
    tableId: first,
    foesOf: (row) => [
      ...foe(row.statBlockId, row.count),
      ...(row.creatures ?? []).flatMap((c) => foe(c.statBlockId, c.count)),
      // A link no pack has is a creature's, but for the table's that the row opens.
      ...(row.missing ?? []).flatMap((ref) => (ref === row.link ? [] : [{ statBlockId: ref, count: '', entry: null }])),
    ],
  };
}

export function PlaceTableSheet({
  db,
  user,
  campaignId,
  opened,
  held,
  onFoes,
  explain,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  opened: OpenedTable;
  /** Says why a row does nothing here (a place read ahead); null where rows are applied. */
  held: (() => void) | null;
  /** Meets a row's creatures, or says why not; true when the encounter starts. */
  onFoes: (foes: RowFoes, button: Element | null) => boolean;
  explain: (title: string, why: string, button?: Element | null) => void;
  onClose: () => void;
}) {
  const { tables, foesOf } = opened;
  const [path, setPath] = useState([opened.tableId]);
  const show = useToast();
  const changed = useLogChanged();
  const busy = useRef(false);
  const table = tables.get(path[path.length - 1]!)!;

  async function undo(on: ChangeTarget | null) {
    const notUndone = whyNotUndone(await undoAnswered((row) => undoLatest(registry, db, user, campaignId, 'tables.readByHand', row), on));
    changed();
    if (notUndone) show({ text: notUndone, error: true });
  }

  async function tapRow(tap: TableTap, column: string | null) {
    if (held) return held();
    const button = tappedButton();
    const foes = foesOf(tap.row);
    if (foes.length > 0) return void (onFoes(foes, button) && onClose());
    const next = rowLeadsTo(table, tap.row, column, tableLookup(tables.keys()));
    if (next && !path.includes(next)) return setPath([...path, next]);
    if (busy.current) return;
    busy.current = true;
    const result = await runCommand(registry, db, user, readTableByHand, { campaignId, tableId: table.id, roll: tap.roll, rowText: tap.rowText });
    busy.current = false;
    if (!result.ok) return sayFailed(explain, show, result.message, button);
    const on = answeredRow(result);
    onClose();
    changed();
    show({ text: tapToast(tap), onUndo: () => void undo(on) });
  }

  return (
    <TableRollPopUp
      key={path.join('/')}
      atPlace
      title={table.name}
      table={table}
      tables={tables}
      trail={path.map((id) => tables.get(id)?.name ?? id)}
      describe={(row) => row.note}
      onBack={path.length > 1 ? () => setPath(path.slice(0, -1)) : undefined}
      onRow={(tap, column) => void tapRow(tap, column)}
      onClose={onClose}
    />
  );
}
