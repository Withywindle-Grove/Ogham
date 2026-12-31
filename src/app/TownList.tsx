// The list of a town's shops, or of its services (#2256; docs/specs/town.md, TWN3 and TWN7; mockups M85, M86, M87, M116 and
// M118, approved 2026-12-27; the phone's by Claude). A place of the town: its number, its name, who is there, and Move on,
// filled (twn-19). A common one: its icon, its name and an arrow; the whole row opens its pop-up at once. The GM has an eye
// on each row. It draws the rows it is given: nothing here tells that there are more (L2).
import { useEffect, type ReactNode } from 'react';
import type { TownListKind, TownListRow } from '../modules/expedition/townLists.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon, StepIcon } from '../ui/icons.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { PlaceRow, PlaceRows } from '../ui/PlaceRows.tsx';
import { NotRead } from './NotRead.tsx';
import { COMMON_ICONS } from './townCounters.tsx';
import { CirclesAt, type TownCircles } from './TownMap.tsx';
import './TownList.css';

export const LIST_WORDS: Record<TownListKind, { title: string; what: string }> = {
  shops: { title: 'Shops', what: 'the shops' },
  services: { title: 'Services', what: 'the services' },
};

export interface TownListProps {
  which: TownListKind;
  /** Null: not read yet. */
  rows: readonly TownListRow[] | null;
  /** What an empty list says: its last row can go while it is open. */
  none: string;
  /** The read got no answer: Try again. */
  unread: (() => void) | null;
  circles: TownCircles;
  /** The GM's eye on a row. */
  eyeOf?: ((row: TownListRow) => ReactNode) | undefined;
  /** Over the rows: the eyes could not be read, say. */
  note?: ReactNode;
  moving: boolean;
  onMove: (row: TownListRow, button: Element) => void;
  onCommon: (row: TownListRow, button: Element) => void;
  /** The list is on the screen, or no more. */
  onOpen?: ((open: boolean) => void) | undefined;
  onClose: () => void;
}

export function TownList({ which, rows, none, unread, circles, eyeOf, note, moving, onMove, onCommon, onOpen, onClose }: TownListProps) {
  useEffect(() => {
    onOpen?.(true);
    return () => onOpen?.(false);
  }, [onOpen]);
  const { title, what } = LIST_WORDS[which];
  return (
    <SheetScope.Provider value>
      <Dialog label={title} firstRow={<h2 className="dialog__title">{title}</h2>} onClose={onClose}>
        {rows ? (
          <div className="town-rows town-list">
            {note}
            {rows.length === 0 && <p>{none}</p>}
            <PlaceRows>
              {rows.map((row) =>
                row.common ? (
                  <PlaceRow
                    key={row.key}
                    number={null}
                    icon={<Icon name={COMMON_ICONS[row.common.kind]} size={28} />}
                    name={row.name}
                    onOpen={(button) => onCommon(row, button)}
                    end={
                      <>
                        {eyeOf?.(row)}
                        <Icon name="chevron" size={20} />
                      </>
                    }
                  />
                ) : (
                  <PlaceRow
                    key={row.key}
                    number={row.number}
                    name={row.name}
                    end={
                      <>
                        <CirclesAt line={row} circles={circles} />
                        {eyeOf?.(row)}
                        <button type="button" className="button-primary town-list__move" aria-label={`Move on: ${row.name}`} aria-busy={moving || undefined} onClick={(event) => onMove(row, event.currentTarget)}>
                          <StepIcon name="travel" size={20} />
                          Move on
                        </button>
                      </>
                    }
                  />
                ),
              )}
            </PlaceRows>
          </div>
        ) : (
          <div className="town-list">{unread ? <NotRead what={what} onRetry={unread} /> : <SkeletonRows rows={5} label={`Reading ${what}`} />}</div>
        )}
      </Dialog>
    </SheetScope.Provider>
  );
}
