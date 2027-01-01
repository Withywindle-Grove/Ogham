// Encounter tables, full screen (M5b step g3; docs/05 "Encounter tables, full screen", M5 gate B2, ruled 2026-11-01;
// docs/06 "Encounter tables (full screen)"; mockup design/mockups/m5-gate/b2-encounter-tables.html). The GM's alone:
// tables never reach players' devices.
//   * EncounterTables: two full screens. "Which table?" is one flat list, the row is the target (pins for this
//     session, then the hit's candidates with the likely one first, then the rest, then All N tables ›). "The table":
//     the die in the header, rows as range · result with a one-line description at every level; the GM taps the
//     rolled row and that's the result (the caller logs it, with Undo); a row leading to another table opens it next
//     ("Abbey › Mortal"), the current terrain's when the row splits by terrain (ga-2), the others as chips at the
//     top for the GM to pick instead; Go to number on long tables; column chips only when the table has columns, the route's
//     column picked to start. No Enter roll anywhere; the app never rolls.
//   * (They open from a check's Hit: the ⋯ menu's "Encounter tables" row is gone, scene-build SB2; #1670.)
//   * TablesLibrary: "Table library ›", the table library full screen, the only place the pin button shows (prep); a table
//     opened there is for reading (nothing is recorded).
//   * TableRoll: a typed roll reads the row, for the tables that aren't encounter tables (a procedure step's roll,
//     the weather, an escape roll).
//   * TableRollPopUp: "Roll…" on a check that is a roll on its table (sf-5; page 44, EN2, EN4 B, EN7 D to F): the table in
//     a pop-up, a tap on a row the answer; opened again from "Change…" with the picked row ticked.
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { rollWords } from '../modules/characters/kindredTables.ts';
import { tableTag, type TableListRow } from '../modules/expedition/tableList.ts';
import type { ResolvedLoad, ResolvedRow } from '../modules/expedition/encounterPlay.ts';
import { missingWords } from '../modules/expedition/rowLinks.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { linkedTables, pickColumns, resultWords, rowCountShown, rowFor, rowLabel, rowLeadsTo, rowMarked, rowNextChoices, rowText, tableLookup, type ReadTable, type RowReading, type TableRow, type TerrainKey } from '../modules/expedition/tables.ts';
import { BookTapTable, BookType, CreationLoading } from '../ui/creation.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { DiceWords, RollRow, dieOf } from '../ui/dice.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { Chip } from '../ui/parts.tsx';
import { Icon } from '../ui/icons.tsx';
import { searchDone } from '../ui/searchDone.ts';
import { LinkedNote } from './LinkedNote.tsx';
import type { LinkDetails } from './placeLinesAtHand.ts';
import './SceneExplore.css';
import './EncounterTables.css';

/** Type the roll, read the row. Says plainly when the roll doesn't fit the table. */
export function TableRoll({
  table,
  column,
  onRead,
}: {
  table: ReadTable;
  column: string | null;
  onRead: (reading: Extract<RowReading, { ok: true }>, typed: string) => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const reading = rowFor(table, typed, column);
    if (!reading.ok) {
      setShown(null);
      return setProblem(reading.message);
    }
    setProblem(null);
    setShown(resultWords(reading.result, rowCountShown(reading.row) ? reading.count : null));
    onRead(reading, typed.trim());
  }

  return (
    <form className="table-roll" onSubmit={submit}>
      <label className="label" htmlFor={id}>
        {table.die ? `${table.name} (${table.die}): enter the roll` : `${table.name}: enter the roll`}
      </label>
      <div className="table-roll__row">
        <input
          id={id}
          className="field__input field__input--short"
          type="text"
          inputMode={table.composite ? 'text' : 'numeric'}
          autoComplete="off"
          maxLength={7}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
        <button type="submit" className="button-primary">
          Read the row
        </button>
      </div>
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      {shown && (
        <p className="table-roll__result" role="status">
          {shown}
        </p>
      )}
    </form>
  );
}

/** One table in a list: name · tag, its description under it, › at the end; the whole row is the target. */
export function TableListItem({ table, tag, onOpen, pin, page = false }: { table: ReadTable; tag: string; onOpen: () => void; pin?: { on: boolean; onToggle: () => void }; page?: boolean }) {
  return (
    <div className="table-item">
      <button type="button" className="table-item__open" onClick={onOpen}>
        {/* The place page's variant (loop 5b piece E; page 19, TW1): the table's mark first, the name in regular weight,
            its die on a line of its own. */}
        {page && (
          <span className="table-item__mark" aria-hidden="true">
            <Icon name="table" size={20} />
          </span>
        )}
        <span className="table-item__text">
          <span className={`table-item__name${page ? ' table-item__name--page' : ''}`}>{table.name}</span>
          {/* A die named in the tag takes its glyph (ds-3, the #785 review): ", ⬡ d6". */}
          {tag &&
            (page ? (
              <span className="table-item__die">
                <DiceWords>{tag}</DiceWords>
              </span>
            ) : (
              <span className="table-item__tag">
                {', '}
                <DiceWords>{tag}</DiceWords>
              </span>
            ))}
          {table.description && <span className="table-item__desc">{plainLinks(table.description)}</span>}
        </span>
        <span className="table-item__chev" aria-hidden="true">
          ›
        </span>
      </button>
      {pin && (
        <button type="button" className={pin.on ? 'table-item__pin table-item__pin--on' : 'table-item__pin'} aria-pressed={pin.on} aria-label={pin.on ? `Unpin ${table.name}` : `Pin ${table.name}`} onClick={pin.onToggle}>
          {pin.on ? 'Pinned' : 'Pin'}
        </button>
      )}
    </div>
  );
}

/**
 * Whether a table's row had its encounter played and ended (#2368). Read once, when the table's pop-up opens; until it
 * is read, or when it can't be, no row is marked. A row with no numbers is never marked: the result keeps none to know
 * it by.
 */
export function useResolvedRows(load: ResolvedLoad | undefined): (table: ReadTable, row: TableRow) => boolean {
  const [rows, setRows] = useState<readonly ResolvedRow[]>([]);
  const first = useRef(load);
  useEffect(() => {
    let live = true;
    void first.current?.().then((read) => live && read && setRows(read));
    return () => {
      live = false;
    };
  }, []);
  return (table, row) => rows.some((r) => r.tableId === table.id && r.roll === rowLabel(row));
}

/** A row's words as the pack marks them, with the group's count as `tapOf` says it. */
const markedWords = (table: ReadTable, row: TableRow, column: string | null) => resultWords(rowMarked(table, row, column), rowCountShown(row) ? row.count : null);

/** What a tapped row recorded, for the caller to log: the tables it went through, the row's range and its words. */
export interface TableTap {
  table: ReadTable;
  /** The tables from the first to this one ("Abbey", "Mortal"). */
  trail: string[];
  row: TableRow;
  roll: string;
  words: string;
  /** "Abbey › Mortal: Pilgrims · 1d6". */
  rowText: string;
}

/**
 * What a tap on a row records (`TableTap`): the row's range, its words with the group's count where the row's count is
 * the group's (pf-2), and "Abbey › Mortal: Pilgrims · 1d6". One rule for every tapped table: the full screen's rows and
 * a check's table opened in its card (B9; page 24, WY1b).
 */
export function tapOf(table: ReadTable, trail: readonly string[], row: TableRow, column: string | null): TableTap {
  const words = resultWords(rowText(table, row, column), rowCountShown(row) ? row.count : null);
  return { table, trail: [...trail], row, roll: rowLabel(row) || '—', words, rowText: `${trail.join(' › ')}: ${words}` };
}

/**
 * A tapped row's toast (sf-14, sf-5's form): the row's range, a colon and its words ("15–16: Two bog lurkers rise from
 * the weed"), never "Rolled:" and never a number nobody entered; a row with no range says its words alone.
 */
export function tapToast(tap: TableTap): string {
  return tap.roll && tap.roll !== '—' ? `${tap.roll}: ${tap.words}` : tap.words;
}

/**
 * The table, full screen's body: chips, Go to number, then the rows; a tap on a row is the result (with onTap). With
 * `book` (the encounter tables' pages, sf-14; page 44, ET1): the roll row and the book's tapped table, the tapped row
 * washed and ticked, "Go to number" as the pop-up has it (sf-5's ⚑ 2; N2), capped at 640 px.
 */
export function TableRows({
  table,
  trail,
  context,
  column: startColumn,
  lit,
  describe,
  leadsTo,
  switchTable,
  onTap,
  book = false,
  sheet = false,
  links,
  resolved = () => false,
  onRead,
}: {
  table: ReadTable;
  trail: string[];
  /** Where it's open from ("Wandering beasts · Hit"), before the table's description. */
  context?: string | null;
  /** The route's column, picked to start (the first column without one). */
  column: string | null;
  /** The row tapped, lit. */
  lit: number | null;
  /** A row's one-line description: its note, or the stat block's description. */
  describe: (row: TableRow) => string | null;
  /** The name of the table a row leads to, if any. */
  leadsTo: (row: TableRow, column: string | null) => string | null;
  /** A row that splits by terrain opened this table (ga-2): the tables it may open, this one pressed; a tap opens another. */
  switchTable?: { choices: { id: string; name: string }[]; onPick: (id: string) => void };
  onTap?: (tap: TableTap, column: string | null) => void;
  /** The book's tapped table (sf-14): the encounter tables' pages, whose rows are taps. */
  book?: boolean;
  /** With `book`, the Encounter tile's sheet (#1678; 97-G11): the die and the table's name over the rows, as a place's table has them, with no "Roll…" line and no bar. */
  sheet?: boolean;
  /**
   * The reader of a link's book entry over this person's setting (#2071): a link in the words of a table that is only
   * read opens it. Without it, and in a row that is itself a tap, a link is its label.
   */
  links?: LinkDetails | null;
  /** With `book`: whether a row's encounter is resolved (`useResolvedRows`). */
  resolved?: (table: ReadTable, row: TableRow) => boolean;
  /** With `book`: what reads a row's creature (#2277), an ⓘ beside the row, whose own tap is the roll; undefined for a row with none. */
  onRead?: (row: TableRow) => (() => void) | undefined;
}) {
  const columns = pickColumns(table);
  const [column, setColumn] = useState<string | null>(columns.length ? (startColumn && columns.includes(startColumn) ? startColumn : columns[0]!) : (table.columns[0] ?? null));
  const rowRefs = useRef(new Map<number, HTMLElement>());
  const bookRows = useRef<HTMLDivElement>(null);
  const [found, setFound] = useState<{ index: number; go: number } | null>(null);
  const die = table.die ? dieOf(table.die) : null;
  const inBook = book && !!onTap;
  // Go to number on long tables, when a number can find a row (a lookup's rows by key alone have none); in the book's
  // table as the pop-up has it: more than 20 rows, or more than 20 numbers (sf-5's ⚑ 2).
  const long = findsByNumber(table) && (table.rows.length > 20 || (inBook && (die ?? 0) > 20));
  // The row found (N2) is marked, brought into view and given the focus, so Enter taps it; each Go brings it up again.
  useEffect(() => {
    if (!found) return;
    const cell = bookRows.current?.querySelector('.table-sheet__rows')?.children[found.index];
    const radio = cell instanceof HTMLElement && cell.matches('[role="radio"]') ? cell : cell?.querySelector<HTMLElement>('[role="radio"]');
    radio?.scrollIntoView?.({ block: 'center' });
    radio?.focus({ preventScroll: true });
  }, [found]);

  const linked = (words: string) => <LinkedNote text={words} home={table.packId ?? null} links={onTap ? null : links} />;
  return (
    <div className="table-rows book-faces">
      {!sheet && <TableLead table={table} context={context} links={onTap ? null : links} />}
      {switchTable && switchTable.choices.length > 1 && (
        <div className="table-rows__chips" role="group" aria-label="Table by terrain">
          {switchTable.choices.map((c) => (
            <Chip key={c.id} pressed={c.id === table.id} onClick={() => c.id !== table.id && switchTable.onPick(c.id)}>
              {c.name}
            </Chip>
          ))}
        </div>
      )}
      {columns.length > 0 && (
        <div className="table-rows__chips" role="group" aria-label="Column">
          {columns.map((c) => (
            <Chip key={c} pressed={c === column} onClick={() => setColumn(c)}>
              {c}
            </Chip>
          ))}
        </div>
      )}
      {long && (
        <GoToNumber
          table={table}
          column={column}
          onFound={(index) => {
            if (inBook) return setFound((f) => ({ index, go: (f?.go ?? 0) + 1 }));
            const el = rowRefs.current.get(index);
            el?.scrollIntoView?.({ block: 'center' });
            el?.focus({ preventScroll: true });
          }}
        />
      )}
      {inBook && onTap ? (
        <div ref={bookRows} className={sheet ? 'table-rows__sheet roll-pop--place' : 'table-rows__book'}>
          {sheet ? (
            <>
              <PlaceTableHead die={table.die ?? ''} name={table.name} />
              <TableLead table={table} />
            </>
          ) : (
            <RollRow die={die}>{rollWords({ die: table.die ?? '' })}</RollRow>
          )}
          <BookType>
            <BookTapTable
              head={!sheet}
              title={table.name}
              die={table.die ?? ''}
              column={column ?? 'Encounter'}
              label={trail.join(' › ')}
              rows={table.rows.map((row, index) => {
                const tap = tapOf(table, trail, row, column);
                const next = leadsTo(row, column);
                const line = [next ? `opens ${next} ›` : null, describe(row), row.missing && row.missing.length > 0 ? missingWords(row.missing) : null].filter(Boolean).join(' ');
                return {
                  key: String(index),
                  range: rowLabel(row),
                  name: markedWords(table, row, column),
                  ...(line ? { line } : {}),
                  resolved: resolved(table, row),
                  picked: index === lit,
                  found: index === found?.index,
                  onPick: () => onTap(tap, column),
                  ...(onRead?.(row) ? { onOpen: onRead(row) } : {}),
                };
              })}
            />
          </BookType>
        </div>
      ) : (
      <ol className="table-rows__list" aria-label={trail.join(' › ')}>
        {table.rows.map((row, index) => {
          const result = rowMarked(table, row, column);
          const next = leadsTo(row, column);
          const desc = describe(row);
          const tag = [rowCountShown(row) ? row.count : null, next ? `opens ${next} ›` : null, index === lit ? 'rolled' : null].filter(Boolean).join(', ');
          const body = (
            <>
              <span className={row.label ? 'table-rows__range table-rows__range--key' : 'table-rows__range'}>{rowLabel(row)}</span>
              <span className="table-rows__text">
                <span className="table-rows__result">{linked(result)}</span>
                {tag && <span className="table-rows__tag">{`, ${tag}`}</span>}
                {desc && <span className="table-rows__desc">{linked(desc)}</span>}
                {row.missing && row.missing.length > 0 && <span className="table-rows__desc">{missingWords(row.missing)}</span>}
              </span>
            </>
          );
          const className = index === lit ? 'table-rows__row table-rows__row--lit' : 'table-rows__row';
          const keep = (el: HTMLElement | null) => {
            if (el) rowRefs.current.set(index, el);
            else rowRefs.current.delete(index);
          };
          return (
            <li key={index}>
              {onTap ? (
                <button
                  ref={keep}
                  type="button"
                  className={className}
                  aria-current={index === lit ? 'true' : undefined}
                  onClick={() => onTap(tapOf(table, trail, row, column), column)}
                >
                  {body}
                </button>
              ) : (
                <div ref={keep} className={className} tabIndex={-1}>
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      )}
    </div>
  );
}

/** The table's own words over its rows: where it is open from, its description and its note, as the pack marks them. */
function TableLead({ table, context, links = null }: { table: ReadTable; context?: string | null; links?: LinkDetails | null }) {
  const lead = [context, table.description].filter(Boolean).join(', ');
  return [lead, table.note].map((words, i) => words && <p key={i} className="table-rows__lead"><LinkedNote text={words} home={table.packId ?? null} links={links} /></p>);
}

/** A number can find a row of this table (a lookup's rows by key alone have none). */
function findsByNumber(table: ReadTable): boolean {
  return table.rows.some((r) => r.min !== null || r.key !== null);
}

/** Go to number (the tables' screen's form): a number typed finds its row; one that fits no row says why. */
function GoToNumber({ table, column, onFound }: { table: ReadTable; column: string | null; onFound: (index: number) => void }) {
  const goId = useId();
  const [goTo, setGoTo] = useState('');
  const [goProblem, setGoProblem] = useState<string | null>(null);
  function go(event: FormEvent) {
    event.preventDefault();
    const reading = rowFor(table, goTo, column);
    if (!reading.ok) return setGoProblem(reading.message);
    setGoProblem(null);
    onFound(reading.index);
  }
  return (
    <form className="table-rows__go" onSubmit={go}>
      <label className="label" htmlFor={goId}>
        Go to number
      </label>
      <div className="table-roll__row">
        <input
          id={goId}
          className="field__input field__input--short"
          type="text"
          inputMode={table.composite ? 'text' : 'numeric'}
          autoComplete="off"
          maxLength={7}
          value={goTo}
          onChange={(event) => setGoTo(event.target.value)}
        />
        <button type="submit" className="button-secondary">
          Go
        </button>
      </div>
      {goProblem && (
        <p className="form-error" role="alert">
          {goProblem}
        </p>
      )}
    </form>
  );
}

/**
 * "Roll…"'s pop-up (sf-5; page 44, EN2, EN4 B, EN7 D to F, approved 2026-11-26): the table's name and the X, "Roll d20,
 * then tap the row.", and the table in the book's tapped form. A tap on a row is the answer (`onRow`, once); the X
 * records nothing. `picked` (from "Change…") ticks the row picked before. A table with more numbers than 20 (a d100), or
 * more than 20 rows, has "Go to number": the row found comes to the top of the rows, marked by a rule (N2), not picked.
 * `table` null: still loading, nothing for 300 ms, then a line and skeleton rows. Centred on a tablet, fitted to its
 * table up to 720 px; a sheet from the foot on a phone; a tall table keeps its head and roll row while the rows scroll.
 *
 * Variant **place's table** (`atPlace`; scene-build SB4, #1675; page 97, 97-G34, approved 2026-12-21): the die and the
 * table's name are the first row, on the ✕'s line, with no other title, no "Roll…" line and no bar; a table with columns
 * has their chips; a table that a row opened has Back (`onBack`), and `trail` names the tables before it.
 */
export function TableRollPopUp({
  title,
  table,
  tables,
  describe,
  picked = null,
  atPlace = false,
  trail,
  loadResolved,
  onBack,
  onRow,
  onClose,
}: {
  title: string;
  table: ReadTable | null;
  tables: ReadonlyMap<string, ReadTable>;
  describe: (row: TableRow) => string | null;
  /** The row picked before (its index), ticked: opened from "Change…". */
  picked?: number | null;
  atPlace?: boolean;
  /** The tables from the first to this one; this one alone without it. */
  trail?: readonly string[];
  /** The rows whose encounter is resolved (#2368); absent for a table that makes none. */
  loadResolved?: ResolvedLoad;
  onBack?: () => void;
  onRow: (tap: TableTap, column: string | null) => void;
  onClose: () => void;
}) {
  const resolved = useResolvedRows(loadResolved);
  const [found, setFound] = useState<number | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const columns = table ? pickColumns(table) : [];
  const [pickedColumn, setPickedColumn] = useState<string | null>(null);
  const column = pickedColumn ?? columns[0] ?? table?.columns[0] ?? null;
  const known = tableLookup(tables.keys());
  const lineOf = (row: TableRow) => {
    const id = table ? rowLeadsTo(table, row, column, known) : null;
    const next = id ? (tables.get(id)?.name ?? id) : null;
    return [next ? `opens ${next} ›` : null, describe(row), atPlace && row.missing?.length ? missingWords(row.missing) : null].filter(Boolean).join(' ') || null;
  };
  const die = table?.die ? dieOf(table.die) : null;
  const goes = !!table && findsByNumber(table) && (table.rows.length > 20 || (die ?? 0) > 20);
  // The row found comes first in the rows' own scroll, and takes focus so Enter taps it. After the render that marks it
  // (its row is drawn anew inside the found cell); each Go brings it up again, the same row too.
  const [going, setGoing] = useState(0);
  const bringUp = (index: number) => {
    setFound(index);
    setGoing((n) => n + 1);
  };
  // A row to the top of the rows' own scroll, its tap taking the focus (a button, never a field).
  const toTop = (index: number) => {
    const rows = body.current?.querySelector<HTMLElement>('.table-sheet__rows');
    const row = rows?.children[index] as HTMLElement | undefined;
    if (!rows || !row) return;
    rows.scrollTop += row.getBoundingClientRect().top - rows.getBoundingClientRect().top;
    (row.matches('[role="radio"]') ? row : row.querySelector<HTMLElement>('[role="radio"]'))?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (found !== null) toTop(found);
  }, [found, going]);
  // Opened from "Change…" (sf-4; #111's finding 1): the row picked before is in view and has the focus, after the
  // pop-up's own first focus (its effect runs after this one's, so this waits a tick).
  const ticked = useRef(picked);
  const loaded = table !== null;
  useEffect(() => {
    const at = ticked.current;
    if (!loaded || at === null) return;
    const timer = setTimeout(() => toTop(at));
    return () => clearTimeout(timer);
  }, [loaded]);
  return (
    <SheetScope.Provider value>
      <Dialog label={table?.name ?? title} firstRow={atPlace ? <PlaceTableHead die={table?.die ?? ''} name={table?.name ?? title} /> : undefined} onBack={onBack} onClose={onClose}>
        {table ? (
          <div ref={body} className={atPlace ? 'roll-pop roll-pop--place book-faces' : 'roll-pop book-faces'}>
            <TableLead table={table} />
            {!atPlace && <RollRow die={die}>{rollWords({ die: table.die ?? '' })}</RollRow>}
            {atPlace && columns.length > 0 && (
              <div className="table-rows__chips" role="group" aria-label="Column">
                {columns.map((c) => (
                  <Chip key={c} pressed={c === column} onClick={() => setPickedColumn(c)}>
                    {c}
                  </Chip>
                ))}
              </div>
            )}
            {goes && <GoToNumber table={table} column={column} onFound={bringUp} />}
            <BookType>
              <BookTapTable
                head={!atPlace}
                die={table.die ?? ''}
                column={column ?? 'Encounter'}
                label={table.name}
                rows={table.rows.map((row, index) => ({
                  key: String(index),
                  range: rowLabel(row),
                  name: atPlace ? markedWords(table, row, column) : rowMarked(table, row, column),
                  ...(lineOf(row) ? { line: lineOf(row)! } : {}),
                  resolved: resolved(table, row),
                  picked: index === picked,
                  found: index === found,
                  onPick: () => onRow(tapOf(table, trail ?? [table.name], row, column), column),
                }))}
              />
            </BookType>
          </div>
        ) : (
          <CreationLoading line="Loading the table…" />
        )}
      </Dialog>
    </SheetScope.Provider>
  );
}

/** The first row of a place's table (97-G34): its die, then its name, over the columns they head. */
function PlaceTableHead({ die, name }: { die: string; name: string }) {
  return (
    <h2 className="place-table-head">
      <span className="place-table-head__die">{die}</span>
      <span className="place-table-head__name">{name}</span>
    </h2>
  );
}

/** The place's pack entry couldn't be read, so a second region's table may be missing from what is offered (#2434). */
export const REGIONS_UNREAD = 'Couldn’t read this place in your setting rules. It may have a second table.';

/** The tables offered that no pack of the campaign has, named apart from the list; nothing where it has them all. */
export function MissingTables({ ids }: { ids: readonly string[] }) {
  return ids.length > 0 && <p className="table-rows__lead">{`Not in your setting rules: ${ids.join(', ')}. Read ${ids.length === 1 ? 'it' : 'them'} from your book.`}</p>;
}

/**
 * The two full screens a hit (or Explore's row) opens. `onTap` records the row (the caller logs it, shows the toast
 * with Undo, and calls `unlight` if it's undone); a row leading to another table then opens it.
 */
export function EncounterTables({
  title,
  meta,
  context,
  list,
  missing,
  regionsUnread = false,
  tables,
  column,
  describe,
  terrain = null,
  loadResolved,
  onTap,
  onClose,
}: {
  /** Which table?'s title ("Wandering beasts · Hit", "Encounter tables"). */
  title: string;
  meta?: string;
  /** Where it's open from, for the table's lead line. */
  context?: string | null;
  list: TableListRow[];
  /** Candidates and pins the setting rules don't have. */
  missing: string[];
  /** The place couldn't be read, so a second region's table may be missing (#2434). */
  regionsUnread?: boolean;
  tables: ReadonlyMap<string, ReadTable>;
  column: string | null;
  describe: (row: TableRow) => string | null;
  /** Where the party is: a row splitting by terrain opens this terrain's table (ga-2). */
  terrain?: TerrainKey | null;
  /** The rows whose encounter is resolved (#2368). */
  loadResolved?: ResolvedLoad;
  onTap: (tap: TableTap, unlight: () => void) => void;
  onClose: () => void;
}) {
  const resolved = useResolvedRows(loadResolved);
  // Each table opened, with the tables the row that opened it could have opened (ga-2; empty unless it splits by terrain).
  const [steps, setSteps] = useState<{ id: string; choices: string[] }[]>([]);
  const path = steps.map((s) => s.id);
  const setPath = (ids: string[]) => setSteps(ids.map((id) => ({ id, choices: [] })));
  const [all, setAll] = useState(false);
  const [lit, setLit] = useState<Map<string, number>>(new Map());
  const known = tableLookup(tables.keys());
  const table = path.length ? (tables.get(path[path.length - 1]!) ?? null) : null;
  const trail = path.map((id) => tables.get(id)?.name ?? id);
  const leadsTo = (from: ReadTable) => (row: TableRow, col: string | null) => {
    const id = rowLeadsTo(from, row, col, known, terrain);
    return id ? (tables.get(id)?.name ?? id) : null;
  };
  const back = () => setSteps((p) => p.slice(0, -1));
  const step = steps[steps.length - 1];

  if (table) {
    const key = path.join('/');
    return (
      <Dialog key={key} full label={trail.join(' › ')} onBack={back} onClose={onClose}>
        <TableRows
          book
          table={table}
          trail={trail}
          context={context}
          column={column}
          lit={lit.get(key) ?? null}
          resolved={resolved}
          describe={describe}
          leadsTo={leadsTo(table)}
          switchTable={
            step && step.choices.length > 1
              ? {
                  choices: step.choices.map((id) => ({ id, name: tables.get(id)?.name ?? id })),
                  onPick: (id) => setSteps((p) => [...p.slice(0, -1), { id, choices: step.choices }]),
                }
              : undefined
          }
          onTap={(tap, col) => {
            const index = table.rows.indexOf(tap.row);
            setLit((m) => new Map(m).set(key, index));
            onTap(tap, () =>
              setLit((m) => {
                const next = new Map(m);
                next.delete(key);
                return next;
              }),
            );
            const next = rowLeadsTo(table, tap.row, col, known, terrain);
            const choices = rowNextChoices(tap.row, terrain, known).filter((id) => !path.includes(id));
            if (next && !path.includes(next)) setSteps((p) => [...p, { id: next, choices }]);
          }}
        />
      </Dialog>
    );
  }

  const listed = new Set(list.map((r) => r.tableId));
  const others = [...tables.values()].filter((t) => !listed.has(t.id)).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Dialog key="list" full label={title} meta={meta} onClose={onClose}>
      <div className="table-list">
        {list.map((row) => {
          const t = tables.get(row.tableId)!;
          return <TableListItem key={row.tableId} table={t} tag={tableTag(row, t.die)} onOpen={() => setPath([row.tableId])} />;
        })}
        {all && others.map((t) => <TableListItem key={t.id} table={t} tag={t.die ?? ''} onOpen={() => setPath([t.id])} />)}
        {!all && others.length > 0 && (
          <button type="button" className="button-quiet table-list__all" onClick={() => setAll(true)}>
            {`All ${tables.size} tables ›`}
          </button>
        )}
        <MissingTables ids={missing} />
        {regionsUnread && <ErrorLine>{REGIONS_UNREAD}</ErrorLine>}
      </div>
    </Dialog>
  );
}

/**
 * "Table library ›", the table library, full screen: every table of the setting rules by name (a Find box past 8), a pin
 * button on each (the only place it shows; pins belong to this session, or the next between sessions). A table
 * opened here is for reading: nothing is recorded.
 */
export function TablesLibrary({
  tables,
  pinned,
  onPin,
  describe,
  terrain = null,
  links,
}: {
  tables: ReadonlyMap<string, ReadTable>;
  /** The tables pinned now; null while they load (or can't be read: no pin buttons then). */
  pinned: ReadonlySet<string> | null;
  onPin?: (tableId: string, on: boolean) => void;
  describe: (row: TableRow) => string | null;
  /** Where the party is: a row splitting by terrain names this terrain's table (ga-2); all its tables are listed. */
  terrain?: TerrainKey | null;
  /** The reader of a link's book entry over this person's setting (#2071). */
  links?: LinkDetails | null;
}) {
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState('');
  const [path, setPath] = useState<string[]>([]);
  const findId = useId();
  const known = tableLookup(tables.keys());
  const list = [...tables.values()].sort((a, b) => a.name.localeCompare(b.name));
  const shown = list.filter((t) => t.name.toLowerCase().includes(find.trim().toLowerCase()));
  const table = path.length ? (tables.get(path[path.length - 1]!) ?? null) : null;
  const trail = path.map((id) => tables.get(id)?.name ?? id);
  const close = () => {
    setOpen(false);
    setPath([]);
  };
  return (
    <>
      <button type="button" className="button-quiet tables-link" onClick={() => setOpen(true)}>
        Table library ›
      </button>
      {open && table && (
        <Dialog key={path.join('/')} full label={trail.join(' › ')} meta={table.die ? `Roll ${table.die}` : undefined} onBack={() => setPath((p) => p.slice(0, -1))} onClose={close}>
          <TableRows
            table={table}
            trail={trail}
            column={null}
            lit={null}
            describe={describe}
            links={links}
            leadsTo={(row, col) => {
              const id = rowLeadsTo(table, row, col, known, terrain);
              return id ? (tables.get(id)?.name ?? id) : null;
            }}
          />
          <div className="table-list">
            {linkedTables(table, known, terrain)
              .filter((id) => !path.includes(id))
              .map((id) => (
                <TableListItem key={id} table={tables.get(id)!} tag={tables.get(id)!.die ?? ''} onOpen={() => setPath((p) => [...p, id])} />
              ))}
          </div>
        </Dialog>
      )}
      {open && !table && (
        <Dialog key="library" full label="Table library" meta={list.length === 1 ? '1 in this setting' : `${list.length} in this setting`} onClose={close}>
          {list.length === 0 ? (
            <p className="table-rows__lead">No tables in your setting rules yet.</p>
          ) : (
            <div className="table-list">
              {list.length > 8 && (
                <label className="field" htmlFor={findId}>
                  <span className="label">Find a table</span>
                  <input id={findId} className="field__input" type="search" {...searchDone} value={find} onChange={(e) => setFind(e.target.value)} />
                </label>
              )}
              {shown.length === 0 && <p className="table-rows__lead">{`No table's name has "${find.trim()}" in it.`}</p>}
              {shown.map((t) => (
                <TableListItem
                  key={t.id}
                  table={t}
                  tag={[t.die, pinned?.has(t.id) ? 'pinned' : null].filter(Boolean).join(', ')}
                  onOpen={() => setPath([t.id])}
                  pin={pinned && onPin ? { on: pinned.has(t.id), onToggle: () => onPin(t.id, !pinned.has(t.id)) } : undefined}
                />
              ))}
            </div>
          )}
        </Dialog>
      )}
    </>
  );
}
