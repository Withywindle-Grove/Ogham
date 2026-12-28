// The Rest sheet (scene-build SB26; #1805; page 97, 97-P45, 97-P46, 97-G98, approved 2026-12-22; the phone's 97-Q25 by
// Claude), for a player to suggest a rest and for the GM to start one: how long, the setting's rule for that length in
// the book's words, and one button. No title is drawn: the choices stand on the ✕'s line. Props and callbacks only;
// neither length moves the clock.
import { useId, useState, type ReactNode } from 'react';
import type { RestLength } from '../modules/expedition/sceneSuggestions.ts';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { Icon } from '../ui/icons.tsx';
import type { RestSheetChoice } from './nightView.ts';
import { RestRule } from './RestRule.tsx';
import './RestLengthSheet.css';

const ICONS: Record<RestLength, SetIconName> = { due: 'hourglass', morning: 'night-sleep' };

export function RestLengthSheet({
  choices,
  start = null,
  button,
  asked = null,
  countdown = null,
  onGo,
  onClose,
  preview = false,
}: {
  choices: readonly RestSheetChoice[];
  /** The length chosen as it opens; without it, or where it is not offered, the first. */
  start?: RestLength | null;
  /** "Rest", or "Suggest to the GM". */
  button: string;
  /** Who suggests which length: their circle stands on it. */
  asked?: { by: string; circle: ReactNode; rest: RestLength | null } | null;
  /** The GM's: when the next rest falls due, under the rule of the shorter rest. */
  countdown?: string | null;
  onGo: (length: RestLength) => void;
  onClose: () => void;
  /** In place, for the gallery (Dialog's preview). */
  preview?: boolean;
}) {
  const group = useId();
  const [picked, setPicked] = useState<RestLength | null>(start);
  const chosen = choices.find((c) => c.length === picked) ?? choices[0]!;
  const options = (
    <div className="rest-lengths" role="radiogroup" aria-label="How long">
      {choices.map(({ length, name, words }) => (
        <label key={length} className="rest-length">
          <input type="radio" className="visually-hidden" name={group} value={length} checked={length === chosen.length} onChange={() => setPicked(length)} />
          <span className={`rest-length__icon rest-length__icon--${length}`}>
            <Icon name={ICONS[length]} size={30} />
          </span>
          <span className="rest-length__text">
            <span className="rest-length__name">{name}</span> {words && <span className="rest-length__words">{words}</span>}
            {asked?.rest === length && <span className="visually-hidden">{` Asked by ${asked.by}.`}</span>}
          </span>
          {asked?.rest === length && asked.circle}
        </label>
      ))}
    </div>
  );
  return (
    <BookFacesScope.Provider value>
      <SheetScope.Provider value>
        <Dialog label="Rest" firstRow={options} onClose={onClose} preview={preview} wide>
          <div className="rest-length-sheet">
            {chosen.rule && <RestRule rule={chosen.rule} />}
            {countdown && chosen.length === 'due' && <p className="rest-length-sheet__countdown">{countdown}</p>}
            <div className="dialog__actions">
              <button type="button" className="button-primary" onClick={() => onGo(chosen.length)}>
                <Icon name="night-sleep" size={24} />
                {button}
              </button>
            </div>
          </div>
        </Dialog>
      </SheetScope.Provider>
    </BookFacesScope.Provider>
  );
}
