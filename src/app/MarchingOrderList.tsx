// "Edit marching order" (SB12, #1656; page 97, frame 97-P4, approved 2026-12-21): the party's file as a list, front at
// the top, no title (#1745: "Front" stands beside the ✕), each row its place, the character's circle and name, and up and down in one pill. The way to change the order
// without a drag: a player's from ⋯, and everyone's by keyboard or screen reader. Each tap moves one place, at once; the
// list stays open. The first row's up and the last row's down look unavailable (the frame) and say why on a tap, in a
// line in the list (the line in a pop-up: never a pop-up on a pop-up).
import { useLayoutEffect, useRef, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { WarningLine } from '../ui/parts.tsx';
import { Portrait } from './Portrait.tsx';

export interface ListedMarcher {
  id: string;
  name: string;
  initials: string;
  portraitAssetId: string | null;
  /** A light is lit on them: the light's edge. */
  light: object | null;
  /** The viewer's own character: the accent's edge. */
  you: boolean;
}

export function MarchingOrderList({
  db,
  campaignId,
  marchers,
  onMove,
  onClose,
}: {
  db: Db;
  campaignId: string;
  /** Front first. */
  marchers: readonly ListedMarcher[];
  onMove: (from: number, to: number) => void;
  onClose: () => void;
}) {
  // A tap that can't move: whose row, and why.
  const [stuck, setStuck] = useState<{ id: string; why: string } | null>(null);
  const [said, setSaid] = useState('');
  // The button just used keeps the focus as its row moves (the browser drops it from a row put elsewhere in the page).
  const used = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (used.current?.isConnected) used.current.focus();
    used.current = null;
  }, [marchers]);

  const step = (at: number, way: 'forward' | 'back') => {
    const { id, name } = marchers[at]!;
    const to = way === 'forward' ? at - 1 : at + 1;
    const end = to < 0 || to >= marchers.length;
    return (
      <button
        type="button"
        className={`marching-list__step${end ? ' marching-list__step--end' : ''}`}
        aria-label={`Move ${name} ${way}`}
        aria-disabled={end}
        onClick={(event) => {
          if (end) return setStuck({ id, why: `${name} is already at the ${way === 'forward' ? 'front' : 'rear'}.` });
          setStuck(null);
          used.current = event.currentTarget;
          setSaid(`${name}, place ${to + 1} of ${marchers.length}`);
          onMove(at, to);
        }}
      >
        <Icon name={way === 'forward' ? 'chevron-up' : 'chevron-down'} />
      </button>
    );
  };

  return (
    <SheetScope.Provider value>
      <Dialog label="Marching order" firstRow={<p className="marching-list__end">Front</p>} onClose={onClose}>
        <ol className="marching-list" aria-label="Marching order, front to rear">
          {marchers.map((m, at) => (
            <li key={m.id} className="marching-list__row">
              <span className="marching-list__place" aria-hidden="true">
                {at + 1}
              </span>
              <span className={`marching-list__circle${m.you ? ' marching-list__circle--you' : m.light ? ' marching-list__circle--lit' : ''}`}>
                <Portrait db={db} campaignId={campaignId} assetId={m.portraitAssetId} name={m.name} initials={m.initials} />
              </span>
              <span className="marching-list__name">{m.name}</span>
              <span className="marching-list__steps">
                {step(at, 'forward')}
                {step(at, 'back')}
              </span>
              {stuck?.id === m.id && (
                <span className="marching-list__why">
                  <WarningLine>{stuck.why}</WarningLine>
                </span>
              )}
            </li>
          ))}
        </ol>
        <p className="marching-list__end">Rear</p>
        <p className="visually-hidden" role="status">
          {said}
        </p>
      </Dialog>
    </SheetScope.Provider>
  );
}
