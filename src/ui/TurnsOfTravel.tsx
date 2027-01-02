// The pop-up "Turns of travel" (#2387; mbm-3, drawing R2, approved 2026-12-28): how many turns the way to a place read
// ahead takes, and the button that moves the party there. Pure: the caller suggests the number and makes the move.
import { useState } from 'react';
import { Dialog, SheetScope } from './Dialog.tsx';
import { StepIcon } from './icons.tsx';
import { LimitStepper } from './LimitStepper.tsx';
import './TurnsOfTravel.css';

export const TURNS_OF_TRAVEL = 'Turns of travel';

/** `suggested`: the number it opens on. `words`: the button's, as on the page ("Relocate party"). ✕ moves nobody. */
export function TurnsOfTravel({ suggested, most, words, onGo, onClose, preview = false }: { suggested: number; most: number; words: string; onGo: (turns: number) => void; onClose: () => void; preview?: boolean }) {
  const [turns, setTurns] = useState(suggested);
  return (
    <SheetScope.Provider value>
      <Dialog label={TURNS_OF_TRAVEL} onClose={onClose} preview={preview}>
        <div className="turns-of-travel">
          <LimitStepper
            label="turns of travel"
            value={turns}
            min={0}
            max={most}
            onChange={setTurns}
            atLeast={{ title: '0 turns at least.', why: 'With 0 turns the party is there at once and no time passes.' }}
            atMost={{ title: `${most} turns at most.` }}
          />
        </div>
        <div className="dialog__actions">
          <button type="button" className="button-primary" onClick={() => onGo(turns)}>
            <StepIcon name="travel" size={24} />
            {words}
          </button>
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}
