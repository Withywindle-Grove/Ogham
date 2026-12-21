// The Pack tab's list (spec pack-tab-lists-and-rules, The list; page 85, frames 85-A1, 85-A2, 85-P1, approved
// 2026-12-10; LR-6, #1027): the column heads Name and Weight that sort inside each group (kept on the device, B3), then
// the groups in the view model's order (`packTabView`): At hand, Worn and in hand, Carried loose, each container as its
// own box that folds (pt-13, one device key a container), the quiver with the kind in use (pt-29), Tiny things folded
// to one line, then what is not carried. The rows are the built item rows (`CarrierItems`), drawn by the screen.
import type { ReactNode } from 'react';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { HIDDEN_TYPE, type FoldSummary, type PackTabGroup, type PackTabView } from '../modules/inventory/packTabView.ts';
import { countWords, shownName, stackable } from '../modules/inventory/packView.ts';
import { tinyCountsNothing } from '../modules/inventory/packView.ts';
import { FillBar } from '../ui/parts.tsx';
import { Icon } from '../ui/icons.tsx';
import { foldSummary, itemCount } from './packHelpers.ts';
import { startsOpen, useFoldOpen, type KeptSort } from './packOpen.ts';
import { FoldedGroup } from '../ui/creation.tsx';
import { num } from './LoadSummary.tsx';
import { GroupNote } from './CarrierItems.tsx';

/** What the screen draws a group's rows with: the built item rows, in the order given. */
export type PackRows = (lines: InventoryLine[], how: { atHand?: boolean; tiny?: boolean; sheetOnly?: string }) => ReactNode;

/** A folded group's one line (pt-13): "2 items: Chalk, Rushlights ×4", the first names in the order the group shows them. */
export function foldLine(fold: FoldSummary): string {
  const names = fold.first.map((l) => (stackable(l) && l.qty > 1 ? countWords(l, l.qty) : shownName(l.name)));
  return `${itemCount(fold.count)}: ${names.join(', ')}${fold.count > fold.first.length ? '…' : ''}`;
}

/** The heading of the "Other" group for things whose type is hidden from who looks (delta review of PR 1060, finding 1). */
export const OTHER_THINGS = 'Other things';

/** The load's unit after a figure ("Holds 63 of 400"): the mode's own figure, no word; over its most, uncut. */
const holds = (held: number, of: number) => `Holds ${num(held)} of ${num(of)}`;

export function PackTabList({
  view,
  sort,
  onSort,
  rows,
  mode,
  categoryName,
  onOpen,
  containerNote,
  somethingAtHand,
}: {
  /** Something shows At hand (N19): Gear's fold then starts closed. */
  somethingAtHand: boolean;
  /** What a container does under these rules, one tap away behind an ⓘ (ruled 2026-10-24); null in armour mode. */
  containerNote: string | null;
  /** Opens a line's sheet (a container's, from its box's ›). */
  onOpen: (lineId: string) => void;
  view: PackTabView;
  sort: KeptSort;
  onSort: (by: KeptSort['by']) => void;
  rows: PackRows;
  mode: EncumbranceMode;
  categoryName: (id: string) => string;
}) {
  const firstOther = view.groups.findIndex((g) => g.kind === 'other');
  // A container pinned with an action is At hand's row too (its sheet comes with that row): its box adds no second sheet.
  const atHand = new Set(view.groups.flatMap((g) => (g.kind === 'atHand' ? g.rows.map((r) => r.line.id) : [])));
  // An empty pack says so and the foot offers Add item (story 69); a box or a quiver counts as something carried.
  if (view.groups.every((g) => g.kind !== 'box' && g.kind !== 'quiver' && g.rows.length === 0)) {
    // The state only (#1133 B, X5; Francis, 2026-12-17: "keep first sentence"): Add item at the foot says the rest.
    return <p className="auth__meta">Nothing carried yet.</p>;
  }
  // `pack-tab-list` (no box of its own) scopes the frame's faces and rules to the list (85-A1: names in the heading
  // face, lines in the body face, one rule under a group's head).
  return (
    <div className="pack-tab-list">
      <SortHeads sort={sort} onSort={onSort} />
      {view.groups.map((group, index) => (
        <Group key={groupKey(group)} group={group} rows={rows} mode={mode} categoryName={categoryName} otherHead={index === firstOther} onOpen={onOpen} atHand={atHand} containerNote={containerNote} somethingAtHand={somethingAtHand} />
      ))}
    </div>
  );
}

const groupKey = (g: PackTabGroup) => (g.kind === 'box' || g.kind === 'quiver' ? g.container.id : g.kind === 'other' ? `other:${g.category}` : g.kind);

/**
 * The column heads (F-021; 85-A1, 85-A2): Name and Weight, each a button; the one chosen is in the accent with its
 * arrow, as 85-A1 and 85-A2 draw it: ▲ A to Z, ▼ heaviest first (each turned round on a second tap). The list is not a table, so no column roles: the chosen button is
 * pressed and its name says the order ("Name, A to Z").
 */
function SortHeads({ sort, onSort }: { sort: KeptSort; onSort: (by: KeptSort['by']) => void }) {
  const head = (by: KeptSort['by'], words: string) => {
    const on = sort.by === by;
    return (
      <button
        type="button"
        className={on ? `pack-sort__button pack-sort__button--on pack-sort__head--${by}` : `pack-sort__button pack-sort__head--${by}`}
        aria-pressed={on}
        aria-label={on ? `${words}, ${sortOrderWords(sort)}` : words}
        onClick={() => onSort(by)}
      >
        {words}
        {on && (
          <span className="pack-sort__arrow" aria-hidden="true">
            {/* A chevron, not the frame's filled triangles: words rule 11 keeps the plain up-triangle off every screen (⚑ for sitting C). */}
            <Icon name={(by === 'weight') !== sort.reversed ? 'chevron-down' : 'chevron-up'} size={16} />
          </span>
        )}
      </button>
    );
  };
  return (
    <div className="pack-sort" role="group" aria-label="Sort by">
      {head('name', 'Name')}
      {head('weight', 'Weight')}
    </div>
  );
}

/** The order a chosen head gives, in words: "A to Z", "Z to A", "heaviest first", "lightest first". */
export function sortOrderWords(sort: KeptSort): string {
  if (sort.by === 'name') return sort.reversed ? 'Z to A' : 'A to Z';
  return sort.reversed ? 'lightest first' : 'heaviest first';
}

function Head({ title, meta }: { title: string; meta?: string }) {
  return (
    <div className="pack__group-head">
      <h2 className="pack__group-title">{title}</h2>
      {meta && <span className="auth__meta">{meta}</span>}
    </div>
  );
}

function Group({
  group,
  rows,
  mode,
  categoryName,
  otherHead,
  onOpen,
  atHand,
  containerNote,
  somethingAtHand,
}: {
  somethingAtHand: boolean;
  containerNote: string | null;
  group: PackTabGroup;
  rows: PackRows;
  mode: EncumbranceMode;
  categoryName: (id: string) => string;
  otherHead: boolean;
  onOpen: (lineId: string) => void;
  atHand: ReadonlySet<string>;
}) {
  const lines = group.rows.map((r) => r.line);
  // A container's own sheet, drawn with its box unless At hand already draws its row.
  const sheetOf = (container: InventoryLine) => (atHand.has(container.id) ? [] : [container]);
  switch (group.kind) {
    case 'atHand':
      return (
        <section className="pack__group pack__group--at-hand" aria-label="At hand">
          <Head title="At hand" meta={`${group.rows.length} pinned with an action`} />
          {rows(lines, { atHand: true })}
        </section>
      );
    case 'worn':
    case 'loose': {
      const title = group.kind === 'worn' ? 'Worn and in hand' : 'Carried loose';
      return (
        <section className="pack__group" aria-label={title}>
          <Head title={title} meta={itemCount(group.rows.length)} />
          {rows(lines, {})}
        </section>
      );
    }
    case 'gear':
      return <GearFold lines={lines} rows={rows} somethingAtHand={somethingAtHand} />;
    case 'other': {
      // Things whose type is hidden from who looks are headed by a plain word, not their category (hard rule 5).
      const title = group.category === HIDDEN_TYPE ? OTHER_THINGS : categoryName(group.category);
      return (
        <section className="pack__group" aria-label={title}>
          {otherHead && (
            <div className="pack__group-head pack__other">
              <h2 className="pack__group-title">Other</h2>
              <span className="auth__meta">not carried</span>
            </div>
          )}
          <Head title={title} meta={itemCount(group.rows.length)} />
          {rows(lines, {})}
        </section>
      );
    }
    case 'tiny':
      return <TinyThings lines={lines} fold={group.fold} rows={rows} mode={mode} />;
    case 'quiver': {
      const kinds = group.limit.holds?.map((h) => categoryName(h).toLowerCase()).join(', ');
      const meta = [kinds && `${kinds} only`, group.limit.count !== null && `${num(group.held)} of ${num(group.limit.count)}`].filter(Boolean).join(', ');
      return (
        <section className="pack__group pack__group--quiver" aria-label={shownName(group.container.name)}>
          <div className="pack__group-head">
            <h2 className="pack__group-title">{shownName(group.container.name)}</h2>
            <span className="auth__meta">{meta || itemCount(group.rows.length)}</span>
            <OpenSheet name={shownName(group.container.name)} onOpen={() => onOpen(group.container.id)} />
          </div>
          {rows([...sheetOf(group.container), ...lines], { sheetOnly: group.container.id })}
        </section>
      );
    }
    case 'box':
      return <ContainerBox group={group} rows={rows} sheet={sheetOf(group.container)} note={containerNote} onOpen={() => onOpen(group.container.id)} />;
  }
}

/**
 * Gear in armour mode (N19): the built fold row, "Not counted for speed"; open at first only with nothing At hand, then
 * as this device left it.
 */
function GearFold({ lines, rows, somethingAtHand }: { lines: InventoryLine[]; rows: PackRows; somethingAtHand: boolean }) {
  const [saved, setOpen] = useFoldOpen('gear');
  const open = saved ?? startsOpen('gear', somethingAtHand);
  return (
    <section className="pack__group" aria-label="Gear">
      <FoldedGroup label="Gear" note={foldSummary(lines)} detail="Not counted for speed" open={open} onToggle={(next) => (next === open ? undefined : setOpen(next))}>
        {open && rows(lines, {})}
      </FoldedGroup>
    </section>
  );
}

/** Tiny things (SC-5-2): folded to one line at first, then as this device left it. */
function TinyThings({ lines, fold, rows, mode }: { lines: InventoryLine[]; fold: FoldSummary; rows: PackRows; mode: EncumbranceMode }) {
  const [saved, setOpen] = useFoldOpen('tiny');
  const open = saved ?? false;
  return (
    <section className="pack__group pack-box pack-box--tiny" aria-label="Tiny things">
      <FoldHead name="Tiny things" open={open} onToggle={() => setOpen(!open)} meta={tinyCountsNothing(lines, mode) ? "They don't count" : undefined} />
      {open ? rows(lines, { tiny: true }) : <p className="auth__meta pack-box__summary">{foldLine(fold)}</p>}
    </section>
  );
}

/** The › at a box's head: opens the container's sheet. */
function OpenSheet({ name, onOpen }: { name: string; onOpen: () => void }) {
  return (
    <button type="button" className="pack-box__open" aria-haspopup="dialog" aria-label={`Open ${name}`} onClick={onOpen}>
      <Icon name="chevron" size={20} />
    </button>
  );
}

/** A fold's head: the name is the button that opens and folds it (▼ open, ▶ folded, filled as 85-A1 draws them), with what follows it beside. */
function FoldHead({ name, open, onToggle, meta, children }: { name: string; open: boolean; onToggle: () => void; meta?: string; children?: ReactNode }) {
  return (
    <div className="pack-box__head">
      <h2 className="pack-box__name">
        <button type="button" className="pack-box__fold" aria-expanded={open} onClick={onToggle}>
          <span className="pack-box__mark" aria-hidden="true">
            {open ? '▼' : '\u25B6\uFE0E'}
          </span>
          {name}
        </button>
      </h2>
      {meta && <span className="auth__meta pack-box__meta">{meta}</span>}
      {children}
    </div>
  );
}

/**
 * A container's box (pt-13; 85-A1): its name as the fold, "Holds 63 of 400" with its fill bar (pt-49), › to its sheet,
 * then its things, or folded the one line. Open until this device folds it, one key a container.
 */
function ContainerBox({ group, rows, sheet, note, onOpen }: { group: Extract<PackTabGroup, { kind: 'box' }>; rows: PackRows; sheet: InventoryLine[]; note: string | null; onOpen: () => void }) {
  const [saved, setOpen] = useFoldOpen(`box:${group.container.id}`);
  const open = saved ?? true;
  const name = shownName(group.container.name);
  const room = group.room;
  return (
    <section className="pack__group pack-box" aria-label={name}>
      <FoldHead name={name} open={open} onToggle={() => setOpen(!open)}>
        {note && (
          <span className="pack-box__note">
            <GroupNote title={name} note={note} />
          </span>
        )}
        {room && (
          <span className="pack-box__room">
            <span className="auth__meta">{holds(room.held, room.of)}</span>
            <FillBar value={room.held} of={room.of} />
          </span>
        )}
        <OpenSheet name={name} onOpen={onOpen} />
      </FoldHead>
      {/* The container's sheet (no row of its own: the box's head stands for it); its things, or the one line when folded. */}
      {rows(open ? [...sheet, ...group.rows.map((r) => r.line)] : sheet, { sheetOnly: group.container.id })}
      {!open && group.fold.count > 0 && <p className="auth__meta pack-box__summary">{foldLine(group.fold)}</p>}
    </section>
  );
}
