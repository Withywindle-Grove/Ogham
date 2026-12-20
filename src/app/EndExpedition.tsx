// End expedition at a place, and the GM's arrival card (STL4, #1142; spec town-settlement SM2; ts-4, ts-5, ts-7, ts-24,
// ts-25, ts-43, ts-45; page 87, frames 87-D1 and 87-D2, approved 2026-12-11, redrawn and approved 2026-12-17).
//   EndExpeditionSheet: the pop-up End expedition opens. "Where?" as Depart's own field (the built Place picker opens
//     from it, in its own Wide pop-up: search, Near here, Recently visited, Other), "Transit time" with its stepper
//     (whole days; 0 skips the travel), the Asynchronous switch with its ⓘ (its two lines behind it, ts-25; off at
//     each End expedition unless the GM sets it, SM2), and Cancel · End expedition as one button group (ts-24), End
//     expedition the accent. With no place picked End expedition stays tappable and says why (hard rule 10).
//   ArrivalCard: one row (87-D2): the settlement's name, then End expedition · Not now as one group. Not now keeps the
//     Scene and the pack's travel rules (ts-4); the card is the GM's alone.
// The screen (SceneTime) owns the picker, the command and the toast; these parts only draw and answer.
import { useState, type ReactNode } from 'react';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { InfoButton, StackedButton, Stepper, Switch } from '../ui/parts.tsx';
import './EndExpedition.css';

/** The most days Transit time steps to: a journey longer than this is played, or set by Advance by. */
export const TRANSIT_DAYS_MAX = 99;

/** "No time" at 0 (the travel skipped), "1 day", "2 days". */
export const transitWords = (days: number): string => (days === 0 ? 'No time' : days === 1 ? '1 day' : `${days} days`);

/** The Asynchronous switch's two lines (87-D1, behind its ⓘ; ts-7). */
export const ASYNCHRONOUS_LINES = ['Off: one clock, the party moves together.', 'On: each character spends its own time.'] as const;

/** End expedition with no place picked: its pop-up's title and words (hard rule 10). */
export const PICK_WHERE_FIRST = { title: 'Pick where the party is first', words: 'The party ends the expedition in a settlement.' } as const;

export function EndExpeditionSheet({
  over,
  where,
  days,
  asynchronous,
  onWhere,
  onDays,
  onAsynchronous,
  onEnd,
  onClose,
  picker,
}: {
  /** The small line over the title (the band's heading). */
  over?: string;
  /** The place picked, in the picker's words; null before a pick. */
  where: string | null;
  /** Transit time, in whole days. */
  days: number;
  asynchronous: boolean;
  /** Opens the Place picker. */
  onWhere: () => void;
  onDays: (days: number) => void;
  onAsynchronous: (on: boolean) => void;
  /** End expedition with a place picked (the sheet says why without one). */
  onEnd: () => void;
  onClose: () => void;
  /** The Place picker, while open: drawn in its own pop-up (it keeps its own form). */
  picker?: ReactNode;
}) {
  const [about, setAbout] = useState(false);
  const [needPlace, setNeedPlace] = useState(false);
  return (
    <SheetScope.Provider value>
      <Dialog label="End expedition" over={over} onClose={onClose}>
        <div className="end-at">
          <div className="depart-sheet__field">
            <span className="label" aria-hidden="true">
              Where?
            </span>
            <button type="button" className="button-secondary depart-sheet__where" aria-label={`Where?: ${where ?? 'Pick a place'}`} onClick={onWhere}>
              <Icon name="knight-banner" size={24} />
              <span className="depart-sheet__where-words">
                <span className="depart-sheet__where-name">{where ?? 'Pick a place'}</span>
              </span>
              <Icon name="chevron" size={20} />
            </button>
          </div>
          <div className="end-at__row">
            <span className="end-at__name" id="end-at-transit">
              Transit time
            </span>
            <Stepper label="Transit time" value={days} min={0} max={TRANSIT_DAYS_MAX} figure={transitWords(days)} onChange={onDays} />
          </div>
          <div className="end-at__row end-at__row--switch">
            <Switch label="Asynchronous" on={asynchronous} onChange={onAsynchronous} />
            <InfoButton label="Asynchronous" onOpen={() => setAbout(true)} />
          </div>
          <div className="end-at__foot">
            <ButtonGroup>
              <StackedButton icon="cancel" label="Cancel" onClick={onClose} />
              <StackedButton icon="exit-door" label="End expedition" variant="primary" onClick={() => (where === null ? setNeedPlace(true) : onEnd())} />
            </ButtonGroup>
          </div>
        </div>
        {picker}
        {about && (
          // A pop-up opened from inside a sheet keeps its own form (CLAUDE.md, Things Claude gets wrong).
          <SheetScope.Provider value={false}>
            <Dialog label="Asynchronous" onClose={() => setAbout(false)} reading>
              {ASYNCHRONOUS_LINES.map((line) => (
                <p key={line} className="reading">
                  {line}
                </p>
              ))}
            </Dialog>
          </SheetScope.Provider>
        )}
        {needPlace && (
          <SheetScope.Provider value={false}>
            <Dialog label={PICK_WHERE_FIRST.title} onClose={() => setNeedPlace(false)}>
              <p className="reading">{PICK_WHERE_FIRST.words}</p>
              <div className="dialog__actions">
                <StackedButton icon="check-mark" label="Got it" onClick={() => setNeedPlace(false)} />
              </div>
            </Dialog>
          </SheetScope.Provider>
        )}
      </Dialog>
    </SheetScope.Provider>
  );
}

/** The arrival card (87-D2): one row, the settlement's name, then End expedition · Not now. The GM's alone. */
export function ArrivalCard({ name, onEnd, onNotNow }: { name: string; onEnd: () => void; onNotNow: () => void }) {
  return (
    <section className="arrival-card" aria-label={`Arrived at ${name}`}>
      <p className="arrival-card__name">{name}</p>
      <ButtonGroup className="arrival-card__group">
        <StackedButton icon="exit-door" label="End expedition" aria-label={`End expedition at ${name}`} onClick={onEnd} />
        <StackedButton icon="hourglass" label="Not now" onClick={onNotNow} />
      </ButtonGroup>
    </section>
  );
}
