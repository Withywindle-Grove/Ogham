// The two small pop-ups of the hit points box (HpInPlace.tsx): "Hit points", which types a value and steps the temporary
// ones (#2380; mockup page 107, approved 2026-12-28), and "Max hit points" (N24). Set keeps the pop-up open with the
// words of a refusal; Cancel keeps nothing. Each opens with the figures shown at the tap.
import { useState, type FormEvent, type ReactNode } from 'react';
import { readHpInput, typedHp } from '../modules/characters/hp.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { SmallName } from '../ui/SmallName.tsx';
import { Stepper } from '../ui/Stepper.tsx';

/** Temporary hit points that end on the campaign's clock, which could not be read: they may have ended, so none move. */
export const CLOCK_UNREAD = "Couldn't read the campaign's clock. Try again.";

/** Saves what was set: the words of a refusal, or null once it is kept. */
type Saving = Promise<string | null>;

/** One form's error and its one Set at a time; closes once the save is kept. */
function useSet(onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = async (save: () => Saving) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const refused = await save();
    setBusy(false);
    if (refused === null) onClose();
    else setError(refused);
  };
  return { error, setError, set };
}

export function SetHpPopUp({ hp, max, bonus, unread, name, onSet, onClose }: {
  /** The hit points shown; null with none set yet. */
  hp: number | null;
  max: number | null;
  /** The temporary hit points shown. */
  bonus: number;
  /** They end on the clock, and it is not read: the line moves nothing. */
  unread: boolean;
  /** The character's name, for − at 0. */
  name: string;
  /** `bonus` is null when it did not move, so a change made elsewhere meanwhile is not written over. */
  onSet: (hp: number, bonus: number | null) => Saving;
  onClose: () => void;
}) {
  const blocked = useBlockedSheet();
  const [opened] = useState(bonus);
  const [typed, setTyped] = useState(hp === null ? '' : String(hp));
  const [temporary, setTemporary] = useState(bonus);
  const { error, setError, set } = useSet(onClose);

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = readHpInput(typed);
    if (value === null) return setError('Type a whole number, like 7 or -2.');
    const next = typedHp(value, temporary, max);
    const moved = next.bonus !== opened;
    if (moved && unread) return setError(CLOCK_UNREAD);
    void set(() => onSet(next.hp, moved ? next.bonus : null));
  }

  return (
    <>
      {blocked.sheet}
      <Dialog
        label="Hit points"
        firstRow={
          <label htmlFor="hp-typed" /* No title, only the field's small name (prt-1). */>
            <SmallName>{max === null ? 'Current HP' : `Current HP (max ${max})`}</SmallName>
          </label>
        }
        onClose={onClose}
      >
        <HpForm onSubmit={submit} error={error} onCancel={onClose}>
          <input id="hp-typed" className="field__input hp__input" type="number" step={1} value={typed} onChange={(event) => setTyped(event.target.value)} />
          <div className="hp__temporary">
            <SmallName>Temporary</SmallName>
            <Stepper
              label="temporary hit points"
              value={temporary}
              min={unread ? temporary : 0}
              max={unread ? temporary : Infinity}
              onChange={setTemporary}
              onLimit={() => blocked.explain(unread ? CLOCK_UNREAD : `${name} has no temporary hit points`, '', tappedButton())}
            />
          </div>
        </HpForm>
      </Dialog>
    </>
  );
}

export function SetMaxPopUp({ onSet, onClose }: { onSet: (most: number) => Saving; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const { error, setError, set } = useSet(onClose);

  function submit(event: FormEvent) {
    event.preventDefault();
    const most = readHpInput(typed);
    if (most === null || most < 1) return setError('Type a whole number of at least 1, like 8.');
    void set(() => onSet(most));
  }

  return (
    <Dialog label="Max hit points" onClose={onClose}>
      <HpForm onSubmit={submit} error={error} onCancel={onClose}>
        <label className="label" htmlFor="hp-max-typed">
          Max HP
        </label>
        <input id="hp-max-typed" className="field__input hp__input" type="number" step={1} min={1} value={typed} onChange={(event) => setTyped(event.target.value)} />
      </HpForm>
    </Dialog>
  );
}

/** The form both share: its fields, an error, then the foot: Cancel, then Set (page 105, 105-R3). */
function HpForm({ onSubmit, error, onCancel, children }: { onSubmit: (event: FormEvent) => void; error: string | null; onCancel: () => void; children: ReactNode }) {
  return (
    <form className="hp__keypad hp__keypad--fit" onSubmit={onSubmit} noValidate>
      {children}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions dialog__actions--near">
        {/* #1133 C-26 (Francis, 2026-12-19): the cross and the tick at the left of the words. */}
        <button type="button" className="button-secondary" onClick={onCancel}>
          <Icon name="cancel" size={20} />
          Cancel
        </button>
        <button type="submit" className="button-primary">
          <Icon name="check-mark" size={20} />
          Set
        </button>
      </div>
    </form>
  );
}
