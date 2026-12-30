// Draw, on a thing with a deck or a table of its own (#1886; docs/specs/pack-tab.md, PKT5; pkb-37; page 100, 100-P30 to
// P32, Q30 to Q32, approved for now): the list of its rows by name, then the one row that the player taps, read alone.
// The player draws a real card, or rolls. The app draws, rolls, stores and logs nothing. Who may read it is the
// database's to say (`loadItemTable`, hard rule 5).
import { useEffect, useState } from 'react';
import type { Json } from '../core/database.types.ts';
import type { Db } from '../core/supabase.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { loadItemTable, loadItemTableRow, type ItemTable, type ItemTableRow, type ItemTableRowName } from '../modules/inventory/itemTable.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { readRuleText, type RuleTextBlocks } from '../modules/library/ruleText.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { BookBlocks } from '../ui/BookBlocks.tsx';
import { BookTypeScope, Dialog } from '../ui/Dialog.tsx';
import type { HandRowAct } from '../ui/HandRow.tsx';
import { StackedButton } from '../ui/parts.tsx';
import { ThingPopUp } from '../ui/ThingPopUp.tsx';
import './ItemDraw.css';

export interface Draw {
  table: ItemTable;
  /** The list, or the row tapped; null while the thing's own pop-up shows. */
  step: 'list' | ItemTableRowName | null;
  go: (step: 'list' | ItemTableRowName) => void;
  /** What the thing's pop-up shows of it: "18 cards" and the button Draw. */
  button: (thing: string) => { count: string; act: HandRowAct };
}

/** Whether the thing can have a table: its entry names one (07, `refs.tableId`), or its entry can't be read here. */
function mayHaveTable(line: InventoryLine, entry: ResolvedEntry | null): boolean {
  if (!entry) return line.sourceEntryId !== null;
  const refs = entry.data.refs;
  return typeof refs === 'object' && refs !== null && 'tableId' in refs;
}

/** The table of the thing whose pop-up is open (`on`); null while it is read, and where there is nothing to draw from. */
export function useItemDraw({ db, line, entry, on, gmHere }: { db: Db; line: InventoryLine; entry: ResolvedEntry | null; on: boolean; gmHere: boolean }): Draw | null {
  // The GM's view as the player shows no more than the player has: the database answers the GM before the name is told.
  const known = gmHere || line.identified !== false || (line.revealedFields ?? []).includes('name');
  const ask = on && known && mayHaveTable(line, entry);
  const [table, setTable] = useState<ItemTable | null>(null);
  const [step, setStep] = useState<Draw['step']>(null);
  useEffect(() => {
    if (!ask) return;
    let live = true;
    void loadItemTable(db, line.id).then((read) => live && setTable(read === 'none' ? null : read));
    return () => {
      live = false;
    };
  }, [db, line.id, ask]);
  if (!ask || !table) return null;
  const { die, rows } = table;
  return {
    table,
    step,
    go: setStep,
    button: (thing) => ({
      count: `${rows.length.toLocaleString('en')} ${die ? 'row' : 'card'}${rows.length === 1 ? '' : 's'}`,
      act: { icon: 'cards', word: 'Draw', name: `Draw from ${thing}`, onAct: () => setStep('list'), opens: true },
    }),
  };
}

/** A row's name and its small line: its roll where the table has a die, else what stands in brackets at its end. */
export function rowWords(row: ItemTableRowName, die: string | null): { name: string; small: string | null } {
  const name = row.name === null ? null : plainLinks(row.name);
  if (die) return { name: name ?? `Row ${row.at + 1}`, small: row.roll };
  const [, before, brackets] = /^(.*\S)\s*\(([^()]+)\)$/.exec(name ?? '') ?? [];
  return before && brackets ? { name: before, small: brackets } : { name: name ?? `Card ${row.at + 1}`, small: row.roll };
}

export function ItemDraw({
  db,
  lineId,
  name,
  draw,
  sourceOf,
  onClose,
}: {
  db: Db;
  lineId: string;
  /** The thing's name, heard as the list opens. */
  name: string;
  draw: Draw;
  /** A row's source as the pop-up says it. */
  sourceOf: (source: Json) => string | null;
  onClose: () => void;
}) {
  const { table, step, go } = draw;
  if (step !== null && step !== 'list') {
    return <DrawnRow db={db} lineId={lineId} row={step} die={table.die} sourceOf={sourceOf} onAnother={() => go('list')} onClose={onClose} />;
  }
  return (
    <BookTypeScope.Provider value>
      <Dialog label={`Draw from ${name}`} firstRow={<p className="item-draw__how">{table.die ? `Roll ${table.die}, then tap the row.` : 'Draw a real card, then tap it here.'}</p>} onClose={onClose}>
        <ul className="item-draw">
          {table.rows.map((row) => {
            const words = rowWords(row, table.die);
            return (
              <li key={row.at}>
                <button type="button" className="tile-surface item-draw__row" onClick={() => go(row)}>
                  <b>{words.name}</b> {words.small && <span className="item-draw__small">{words.small}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </Dialog>
    </BookTypeScope.Provider>
  );
}

/**
 * A row's texts as the book's blocks: plain words a paragraph, led by their column's name if they have one. A link in
 * them is its label: that is all a player is sent (#2103).
 */
function blocksOf(words: ItemTableRow['words']): RuleTextBlocks {
  return {
    blocks: words.flatMap(({ lead, text }) => {
      const { value } = readRuleText(text);
      if (value === null) return [];
      if (typeof value !== 'string') return [...(lead ? [{ kind: 'h' as const, text: lead }] : []), ...value.blocks];
      const [first = '', ...rest] = value.split(/\n+/);
      return [lead ? { kind: 'lead' as const, lead, text: first } : { kind: 'p' as const, text: first }, ...rest.map((p) => ({ kind: 'p' as const, text: p }))];
    }),
  };
}

function DrawnRow({
  db,
  lineId,
  row,
  die,
  sourceOf,
  onAnother,
  onClose,
}: {
  db: Db;
  lineId: string;
  row: ItemTableRowName;
  die: string | null;
  sourceOf: (source: Json) => string | null;
  onAnother: () => void;
  onClose: () => void;
}) {
  const [read, setRead] = useState<ItemTableRow | 'none' | 'failed' | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    void loadItemTableRow(db, lineId, row.at).then((answer) => live && setRead(answer ?? 'failed'));
    return () => {
      live = false;
    };
  }, [db, lineId, row.at, tries]);
  const words = rowWords(row, die);
  const shown = read !== null && typeof read === 'object' ? read : null;
  return (
    <ThingPopUp
      name={words.name}
      icon="cards"
      look="spell"
      left={words.small}
      source={shown && shown.source !== null ? sourceOf(shown.source) : null}
      foot={
        <>
          {read === 'failed' && (
            <StackedButton
              icon="none"
              label="Try again"
              onClick={() => {
                setRead(null);
                setTries((n) => n + 1);
              }}
            />
          )}
          <StackedButton icon="cards" label="Draw another" className="item-draw__another" onClick={onAnother} />
        </>
      }
      onClose={onClose}
    >
      {read === null && <p role="status">Opening…</p>}
      {read === 'failed' && (
        <p className="form-error" role="alert">
          Couldn’t open the {die ? 'row' : 'card'}. Check your connection and try again.
        </p>
      )}
      {read === 'none' && <p role="status">This {die ? 'row' : 'card'} is no longer there.</p>}
      {shown && <BookBlocks text={blocksOf(shown.words)} />}
    </ThingPopUp>
  );
}
