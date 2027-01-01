// Advance time (#1682; docs/specs/scene-build.md, SB10; page 97, frames 97-G3 and 97-G4): one number, one joined group of
// units and one button. Above zero it moves the clock on; below zero the button says Roll back. Callbacks and props
// only: what moves is src/app/SceneTime.tsx's.
// Variant **in a town** (#2276; docs/specs/town.md, TWN13; mockup M75, approved 2026-12-27): over the number, a row with
// Midday, Dusk, Midnight and Dawn, the next one first. Nothing is picked at the start. A pick there puts the number at 0
// with no unit, the number takes the pick away, and the button names whichever stands ("Advance to dusk").
import { useRef, useState } from 'react';
import { timeWords } from '../modules/expedition/moveOn.ts';
import type { TimeOfDay } from '../modules/expedition/dawnAndDusk.ts';
import { Dialog, SheetScope } from './Dialog.tsx';
import { Icon } from './icons.tsx';
import { ButtonRow } from './parts.tsx';
import { TIME_ROW_MAX, TimeRow, type TimeChosen, type TimeUnit } from './TimeRow.tsx';

export type AdvanceUnit = 'turn' | 'hour' | 'day';

const TIMES_OF_DAY: Readonly<Record<TimeOfDay, string>> = { midday: 'Midday', dusk: 'Dusk', midnight: 'Midnight', dawn: 'Dawn' };
const NOTHING = { unit: null, amount: 0 } as const;

export const ADVANCE_TIME_WORDS = {
  zero: 'Tap + to move the clock on, or − to roll it back.',
  nothing: 'Pick a time of day, or tap + or −.',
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
  town,
  onForward,
  onBack,
  onClose,
  opening,
  preview = false,
}: {
  /** Those the campaign's clock has, the first picked. */
  units: readonly TimeUnit<AdvanceUnit>[];
  /** In a town: the four times of day, the next one first; `onTo` closes the sheet and answers as `onForward` does. */
  town?: { times: readonly TimeOfDay[]; onTo: (what: TimeOfDay) => boolean };
  onForward: (value: number, unit: AdvanceUnit) => boolean;
  onBack: (value: number, unit: AdvanceUnit) => Promise<string | null>;
  onClose: () => void;
  /** Opens at this amount, with these words said (the gallery and the layout page). */
  opening?: { unit: AdvanceUnit; amount: number; said?: string };
  /** In place, for the gallery (Dialog's preview). */
  preview?: boolean;
}) {
  const [time, setTime] = useState<TimeChosen<AdvanceUnit> | typeof NOTHING>(town && !opening ? NOTHING : { unit: opening?.unit ?? units[0]!.value, amount: opening?.amount ?? 1 });
  const [picked, setPicked] = useState<TimeOfDay | null>(null);
  const [said, setSaid] = useState<string | null>(opening?.said ?? null);
  const sent = useRef(false);
  const amount = time.amount ?? 0;
  const go = async () => {
    if (sent.current) return;
    if (town && picked) {
      sent.current = true;
      sent.current = town.onTo(picked);
      return;
    }
    if (time.unit === null) return setSaid(ADVANCE_TIME_WORDS.nothing);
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
  const row = (
    <TimeRow
      units={units}
      value={time}
      min={-TIME_ROW_MAX}
      onChange={(next) => {
        setTime(next);
        setPicked(null);
        setSaid(null);
      }}
      onLimit={() => setSaid(ADVANCE_TIME_WORDS.limit)}
    />
  );
  return (
    // From the foot on a phone, as tall as its rows (scene-build, the sheets' rule).
    <SheetScope.Provider value>
      <Dialog
        label="Advance time"
        firstRow={
          town ? (
            <ButtonRow
              label="Time of day"
              options={town.times.map((what) => ({ value: what, label: TIMES_OF_DAY[what] }))}
              value={picked}
              onChange={(what) => {
                setPicked(what);
                setTime(NOTHING);
                setSaid(null);
              }}
            />
          ) : (
            row
          )
        }
        onClose={onClose}
        preview={preview}
        wide
      >
        {town && <div className="advance-time__number">{row}</div>}
        {said && (
          <p className="form-error" role="alert">
            {said}
          </p>
        )}
        <div className="dialog__actions">
          <button type="button" className="button-primary advance-time__go" onClick={() => void go()}>
            <Icon name="hourglass" size={24} />
            {picked ? `Advance to ${picked}` : time.unit === null ? 'Advance time' : `${amount < 0 ? 'Roll back' : 'Advance'} ${timeWords(Math.abs(amount), time.unit)}`}
          </button>
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}
