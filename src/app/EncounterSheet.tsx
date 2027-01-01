// The Encounter tile's sheet, the GM's (scene-build SB7, "The tile"; #1678; page 97, frames 97-G11, 97-G12, 97-G45 and
// 97-H6, approved 2026-12-21; no header, #1745). Its first row is the switch, on the ✕'s line; it opens on Table each time.
//   * Table: the chance and when it is rolled, by the narrowest rule, over the table in force. A row's tap answers the
//     check through the strip (`rollEncounter`), and the encounter stands over the place; a row that leads to another
//     table opens it here, with Back. Several tables are picked from first; at a place in two regions none is picked for
//     the GM (#2434).
//   * Location: who is at the party's place, picked one or more, then Start encounter, which opens the run.
//   * Ad-hoc: "Under construction".
// The app rolls nothing. A table and a place's people are the GM's: this sheet is never a player's (hard rule 5).
import { useState, type ReactNode } from 'react';
import { rowLeadsTo, rowNextChoices, tableLookup, type ReadTable, type TableRow, type TerrainKey } from '../modules/expedition/tables.ts';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { ButtonRow } from '../ui/parts.tsx';
import { CreatureWords } from './CreatureBox.tsx';
import { MissingTables, REGIONS_UNREAD, TableRows, useResolvedRows, type TableTap } from './EncounterTables.tsx';
import { RollLine } from './EncounterRollLine.tsx';
import { useGmScenePage } from './gmScenePageNow.tsx';
import type { AtHandRead } from './placeLinesAtHand.ts';
import { metCardParts, type Meetable } from './placeMeet.ts';
import { usePartRefusal } from './refusal.tsx';
import { useSceneMover } from './sceneMove.tsx';
import { ENCOUNTER_MARK } from './encounterMark.ts';
import './EncounterSheet.css';

const TABS = [
  { value: 'table', label: 'Table', icon: 'table' },
  { value: 'location', label: 'Location', icon: 'pin' },
  { value: 'adhoc', label: 'Ad-hoc', icon: 'wand' },
] as const;
type Tab = (typeof TABS)[number]['value'];

export interface EncounterSheetProps {
  /** The group the encounter is for. */
  group: number;
  /** Who the party can meet where it is (`meetablesAt`), and the entries they were read from; null while not yet read. */
  here: { meetables: readonly Meetable[]; read: AtHandRead } | null;
  onMeet: (picked: readonly Meetable[], button: Element | null) => void;
  /** The tab it opens on. Location in a town between expeditions (#2278): the Scene has no table then, and the town's own are in the pop-up before. */
  first?: Tab;
  onClose: () => void;
}

export function EncounterSheet({ group, here, onMeet, first = 'table', onClose }: EncounterSheetProps) {
  const [tab, setTab] = useState<Tab>(first);
  return (
    <BookFacesScope.Provider value>
      <SheetScope.Provider value>
        <Dialog label="Encounter" wide firstRow={<ButtonRow label="Start from" options={[...TABS]} value={tab} onChange={setTab} />} onClose={onClose}>
          <div className="encounter-sheet book-faces">
            {tab === 'table' ? <FromTable group={group} onClose={onClose} /> : tab === 'location' ? <FromLocation here={here} onMeet={onMeet} onClose={onClose} /> : <NotBuilt />}
          </div>
        </Dialog>
      </SheetScope.Provider>
    </BookFacesScope.Provider>
  );
}

/** A table opened, with the tables the row that opened it could have opened (ga-2). */
interface Opened {
  id: string;
  choices: string[];
}

function FromTable({ group, onClose }: { group: number; onClose: () => void }) {
  const mover = useSceneMover();
  // The strip's offer changes when what it holds does; the tables are read from the strip with it.
  const now = useGmScenePage()?.now?.encounter ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  const resolved = useResolvedRows(() => mover()?.encounterTables().loadResolved() ?? Promise.resolve(null));
  const offer = now && mover()?.encounterTables();
  if (!now || !offer || now.regions === 'reading') return <p className="encounter-sheet__none">Still reading the encounter tables.</p>;
  const { tables, describe } = offer;
  const first = now.tables.find((id) => id === picked) ?? (now.tie ? undefined : now.tables[0]);
  const table = first === undefined ? undefined : tables.get(first);
  if (!table && !now.tie) return <p className="encounter-sheet__none">{now.missing.length > 0 ? `The encounter table (${now.missing.join(', ')}) isn't in your setting rules.` : 'No encounter table here.'}</p>;
  const head = (
    <>
      {now.check && <RollLine die={now.check.die ?? undefined}>{now.check.words}</RollLine>}
      {now.tables.length > 1 && <ButtonRow label="Which table" options={now.tables.map((id) => ({ value: id, label: tables.get(id)?.name ?? id }))} value={first ?? null} onChange={setPicked} />}
      <MissingTables ids={now.missingRegion} />
      {now.regions === 'unread' && <ErrorLine>{REGIONS_UNREAD}</ErrorLine>}
    </>
  );
  if (!table) return head;
  return (
    <TablePath
      key={first}
      first={table}
      tables={tables}
      describe={describe}
      resolved={resolved}
      column={now.column}
      ground={now.ground}
      head={head}
      onRoll={(tap) => mover()?.rollEncounter(group, tap, first!, tappedButton()) && onClose()}
    />
  );
}

/**
 * A table to roll on, in a pop-up: the GM taps the row rolled (`onRoll`). A row that leads to another table opens it
 * here, with Back; over the first table stands `head`. The Encounter tile's sheet, and a town's (#2277;
 * TownEncounter.tsx), whose first table has a Back of its own (`onBack`) and whose pop-up puts Back in its first row
 * (`frame`).
 */
export function TablePath({ first, tables, describe, resolved, column: startColumn = null, ground = null, head, onBack, onRead, onRoll, frame }: {
  first: ReadTable;
  tables: ReadonlyMap<string, ReadTable>;
  describe: (row: TableRow) => string | null;
  resolved: (table: ReadTable, row: TableRow) => boolean;
  column?: string | null;
  ground?: TerrainKey | null;
  head?: ReactNode;
  onBack?: () => void;
  onRead?: (row: TableRow) => (() => void) | undefined;
  onRoll: (tap: TableTap) => void;
  frame?: (back: ReactNode, table: ReactNode) => ReactNode;
}) {
  const [path, setPath] = useState<Opened[]>([]);
  const opened: Opened[] = [{ id: first.id, choices: [] }, ...path];
  const last = opened[opened.length - 1]!;
  const table = tables.get(last.id) ?? first;
  const nameOf = (id: string) => tables.get(id)?.name ?? id;
  const known = tableLookup(tables.keys());
  const ids = opened.map((o) => o.id);
  const back = path.length > 0 ? () => setPath(path.slice(0, -1)) : onBack;

  function tapRow(tap: TableTap, column: string | null) {
    const next = rowLeadsTo(table, tap.row, column, known, ground);
    if (next && !ids.includes(next)) return setPath([...path, { id: next, choices: rowNextChoices(tap.row, ground, known).filter((id) => !ids.includes(id)) }]);
    onRoll(tap);
  }

  const backButton = back && (
    <button type="button" className="button-secondary" onClick={back}>
      <Icon name="back" size={20} />
      Back
    </button>
  );
  const rows = (
    <>
      {path.length === 0 && head}
      <TableRows
        key={ids.join('/')}
        book
        sheet
        table={table}
        trail={ids.map(nameOf)}
        column={startColumn}
        lit={null}
        describe={describe}
        resolved={resolved}
        leadsTo={(row, column) => {
          const id = rowLeadsTo(table, row, column, known, ground);
          return id ? nameOf(id) : null;
        }}
        switchTable={last.choices.length > 1 ? { choices: last.choices.map((id) => ({ id, name: nameOf(id) })), onPick: (id) => setPath([...path.slice(0, -1), { id, choices: last.choices }]) } : undefined}
        onRead={onRead}
        onTap={tapRow}
      />
    </>
  );
  if (frame) return frame(backButton, rows);
  return (
    <>
      {backButton}
      {rows}
    </>
  );
}

function FromLocation({ here, onMeet, onClose }: Pick<EncounterSheetProps, 'here' | 'onMeet' | 'onClose'>) {
  const refusal = usePartRefusal();
  const [picked, setPicked] = useState<readonly string[]>([]);
  if (!here) return <p className="encounter-sheet__none">Still reading who is here.</p>;
  const { meetables, read } = here;
  if (meetables.length === 0) return <p className="encounter-sheet__none">Nobody to meet here.</p>;
  const start = (button: Element) => {
    const who = meetables.filter((m) => picked.includes(m.key));
    if (who.length === 0) return refusal.refuse('Tap who they meet first.');
    onClose();
    onMeet(who, button);
  };
  return (
    <div className="encounter-sheet__here" onClickCapture={refusal.heard}>
      {refusal.sheet}
      <div className="encounter-sheet__people" role="group" aria-label="Who they meet">
        {meetables.map((m) => {
          const on = picked.includes(m.key);
          const detail = metCardParts([m.meet], read).details[0];
          return (
            <button key={m.key} type="button" role="checkbox" aria-checked={on} className={`encounter-sheet__person${on ? ' encounter-sheet__person--on' : ''}`} onClick={() => setPicked(on ? picked.filter((key) => key !== m.key) : [...picked, m.key])}>
              <CreatureWords detail={detail} name={m.name} count={m.count} note={m.note} />
            </button>
          );
        })}
      </div>
      <div className="dialog__actions">
        <button type="button" className="button-primary" onClick={(event) => start(event.currentTarget)}>
          <Icon name={ENCOUNTER_MARK} size={24} />
          Start encounter
        </button>
      </div>
    </div>
  );
}

const NotBuilt = () => (
  <div className="encounter-sheet__not-built">
    <Icon name="house" size={48} />
    <strong>Under construction</strong>
  </div>
);
