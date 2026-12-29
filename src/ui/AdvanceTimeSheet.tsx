// Advance time (#1682; docs/specs/scene-build.md, SB10; page 97, frames 97-G3 and 97-G4): one number, one joined group of
// units and one button. Above zero it moves the clock on; below zero the button says Roll back. Callbacks and props
// only: what moves is src/app/SceneTime.tsx's.
import { useRef, useState } from 'react';
import { timeWords } from '../modules/expedition/moveOn.ts';
import { Dialog, SheetScope } from './Dialog.tsx';
import { Icon } from './icons.tsx';
import { TIME_ROW_MAX, TimeRow, type TimeChosen, type TimeUnit } from './TimeRow.tsx';

export type AdvanceUnit = 'turn' | 'hour' | 'day';

export const ADVANCE_TIME_WORDS = {
  zero: 'Tap + to move the clock on, or − to roll it back.',
  limit: `The number stops at ${TIME_ROW_MAX}.`,
};

/**
 * No title is drawn, and the ✕ stands at the right of the first row. `onForward` and `onBack` close the sheet
 * themselves. `onForward` answers false where the advance was held: the sheet then stays, and its button works again.
 * `onBack` answers why nothing went back, and the sheet then stays open and says it. Neither moves
 * the clock twice for two quick taps.
 */
export function AdvanceTimeSheet({
  units,
  onForward,
  onBack,
  onClose,
  opening,
  preview = false,
}: {
  /** Those the campaign's clock has, the first picked. */
  units: readonly TimeUnit<AdvanceUnit>[];
  onForward: (value: number, unit: AdvanceUnit) => boolean;
  onBack: (value: number, unit: AdvanceUnit) => Promise<string | null>;
  onClose: () => void;
  /** Opens at this amount, with these words said (the gallery and the layout page). */
  opening?: { unit: AdvanceUnit; amount: number; said?: string };
  /** In place, for the gallery (Dialog's preview). */
  preview?: boolean;
}) {
  const [time, setTime] = useState<TimeChosen<AdvanceUnit>>({ unit: opening?.unit ?? units[0]!.value, amount: opening?.amount ?? 1 });
  const [said, setSaid] = useState<string | null>(opening?.said ?? null);
  const sent = useRef(false);
  const amount = time.amount ?? 0;
  const go = async () => {
    if (sent.current) return;
    if (amount === 0) return setSaid(ADVANCE_TIME_WORDS.zero);
    sent.current = true;
    if (amount > 0) {
      sent.current = onForward(amount, time.unit);
      return;
    }
    try {
      setSaid(await onBack(-amount, time.unit));
    } finally {
      sent.current = false;
    }
  };
  return (
    // From the foot on a phone, as tall as its rows (scene-build, the sheets' rule).
    <SheetScope.Provider value>
      <Dialog
        label="Advance time"
        firstRow={
          <TimeRow
            units={units}
            value={time}
            min={-TIME_ROW_MAX}
            onChange={(next) => {
              setTime(next);
              setSaid(null);
            }}
            onLimit={() => setSaid(ADVANCE_TIME_WORDS.limit)}
          />
        }
        onClose={onClose}
        preview={preview}
        wide
      >
        {said && (
          <p className="form-error" role="alert">
            {said}
          </p>
        )}
        <div className="dialog__actions">
          <button type="button" className="button-primary advance-time__go" onClick={() => void go()}>
            <Icon name="hourglass" size={24} />
            {`${amount < 0 ? 'Roll back' : 'Advance'} ${timeWords(Math.abs(amount), time.unit)}`}
          </button>
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}
