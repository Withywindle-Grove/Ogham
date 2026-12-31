// The Timers sheet (scene-build SB19; #1687; page 97, 97-G49, approved 2026-12-22; the phone's 97-H11 by Claude): the
// timer's minutes and Start timer, under a line the vote's minutes. No row for a timer that does not exist. No title:
// the tap says what opened (Francis, 22 Dec 2026; #1745).
import { useState } from 'react';
import { TIMER_MINUTES } from '../modules/expedition/timers.ts';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { PlayerStateLine } from './player/PlayerStates.tsx';
import { usePartRefusal } from './refusal.tsx';
import type { TableTimer } from './tableTimer.ts';
import { usePhone } from './useWide.ts';
import './gmTimers.css';
import '../ui/TimeRow.css';

/** `table`: null until it is read; `onStart` and `onVoteMinutes` answer why they were refused, or null. */
export function TimersSheet({ table, failed, onRetry, onStart, onVoteMinutes, onClose, preview = false }: { table: TableTimer | null; failed: boolean; onRetry: () => void; onStart: (minutes: number) => Promise<string | null>; onVoteMinutes: (minutes: number) => Promise<string | null>; onClose: () => void; preview?: boolean }) {
  const refusal = usePartRefusal();
  const show = useToast();
  // The length kept from last time, until a step here.
  const [stepped, setStepped] = useState<number | null>(null);
  const phone = usePhone();
  const minutes = stepped ?? table?.minutes ?? TIMER_MINUTES.min;

  function start() {
    const timer = table?.timer;
    const { clock } = timer ?? {};
    if (clock && (clock.overAt === null || clock.overAt > Date.now())) return refusal.refuse('A timer is running.', 'Stop it first.');
    // Its tile shows at once on the Scene, under the sheet; a refusal comes back as a toast.
    onClose();
    void onStart(minutes).then((refused) => refused !== null && show({ text: refused, error: true }));
  }

  const startButton = (
    <button type="button" className="button-primary timers-sheet__start" onClick={start}>
      <Icon name="stopwatch" size={24} />
      Start timer
    </button>
  );

  return (
    <BookFacesScope.Provider value>
      <SheetScope.Provider value>
        <Dialog
          label="Timers"
          preview={preview}
          onClose={onClose}
          firstRow={
            table && (
              <div className="timers-sheet__start-row" onClickCapture={refusal.heard}>
                <Minutes of="timer" value={minutes} onChange={setStepped} why="A timer lasts from 1 to 60 minutes." />
                {!phone && startButton}
              </div>
            )
          }
        >
          {table ? (
            <div className="timers-sheet__body" onClickCapture={refusal.heard}>
              {/* A phone has no room for it beside the number and the ✕: under them, the whole width. */}
              {phone && startButton}
              <div className="timers-sheet__vote">
                <span>Vote timer</span>
                <Minutes of="vote" value={table.voteMinutes} onChange={(to) => void onVoteMinutes(to).then((refused) => refused !== null && refusal.failed(refused))} why="A vote lasts from 1 to 60 minutes." />
              </div>
            </div>
          ) : failed ? (
            <PlayerStateLine state={{ kind: 'no-answer', onTryAgain: onRetry }} />
          ) : (
            <SkeletonRows rows={2} label="Timers" />
          )}
          {/* What a tap says stands over the sheet as its own pop-up. */}
          <SheetScope.Provider value={false}>{refusal.sheet}</SheetScope.Provider>
        </Dialog>
      </SheetScope.Provider>
    </BookFacesScope.Provider>
  );
}

/** "5 min" between − and +, one minute a tap. */
function Minutes({ of, value, onChange, why }: { of: string; value: number; onChange: (minutes: number) => void; why: string }) {
  const { min, max } = TIMER_MINUTES;
  return (
    <SheetScope.Provider value={false}>
      <LimitStepper label={`${of} minutes`} value={value} min={min} max={max} figure={`${value} min`} onChange={onChange} atLeast={{ title: '1 minute at least.', why }} atMost={{ title: '60 minutes at most.', why }} />
    </SheetScope.Provider>
  );
}
