// Reveal (dungeon-maps DM6; frame 82-4 of december/82, redrawn and approved 17 Dec 2026; #959): the big map's Reveal
// button (the app's eye at the left of its word, in the head after Key) and its pop-up, "Reveal to the players" over
// the level's name: one row a room by its number, the whole level (a found map), and each other level with a grid; a
// row players see already says "shown" ("shown in part" when a secret door found since opens more of the level, #1785). Tick rows, then Reveal (the accent) shows those not shown yet, or Hide again
// takes back those shown. Neither is ever a dead button: with nothing to act on it says why under the list. Pure parts;
// the wiring is src/app/DungeonMapReveal.tsx.
import { useState } from 'react';
import { REVEAL_WORDS, type RevealChoice } from '../modules/expedition/playersMap.ts';
import { ButtonGroup } from './ButtonGroup.tsx';
import { Dialog } from './Dialog.tsx';
import { Icon } from './icons.tsx';
import { InfoButton } from './parts.tsx';
import './DungeonMapParts.css';

/** The head's Reveal button (82-2): the eye at the left of its word. */
export function RevealButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" className="button-secondary big-map__tool" onClick={onOpen}>
      <Icon name="eye" size={20} />
      Reveal
    </button>
  );
}

/** Reveal's pop-up (82-4). `onReveal` and `onHide` get the ticked rows each acts on; the pop-up closes after either. */
export function RevealPopup({
  level,
  choices,
  onReveal,
  onHide,
  onClose,
  preview = false,
}: {
  level: string;
  choices: readonly RevealChoice[];
  onReveal: (choices: RevealChoice[]) => void;
  onHide: (choices: RevealChoice[]) => void;
  onClose: () => void;
  preview?: boolean;
}) {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [why, setWhy] = useState<string | null>(null);
  const [info, setInfo] = useState(false);
  const picked = choices.filter((c) => ticked.has(c.id));
  const toReveal = picked.filter((c) => c.more);
  const toHide = picked.filter((c) => c.shown.length > 0);
  const blocked = toReveal.find((c) => c.why)?.why ?? null;
  const rooms = toReveal.filter((c) => c.kind === 'room').length;
  const tick = (id: string, on: boolean) => {
    setWhy(null);
    setTicked((was) => {
      const next = new Set(was);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  return (
    <Dialog label={REVEAL_WORDS.title} over={level} preview={preview} onClose={onClose}>
      <ul className="reveal__list" aria-label={REVEAL_WORDS.title}>
        {choices.map((choice) => {
          const note = [choice.note, choice.shown.length === 0 ? null : choice.more ? REVEAL_WORDS.partNote : REVEAL_WORDS.shownNote].filter(Boolean).join(', ');
          return (
            <li key={choice.id} className="reveal__row">
              <label className="check reveal__check">
                <input type="checkbox" checked={ticked.has(choice.id)} onChange={(event) => tick(choice.id, event.target.checked)} />
                <span className="reveal__words">
                  <span className="reveal__name">{choice.label}</span>
                  {note && <span className="reveal__note">{note}</span>}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <span className="reveal__info">
        <InfoButton label="Reveal" onOpen={() => setInfo(true)} />
      </span>
      {info && (
        <Dialog label="What Reveal shows" untitled onClose={() => setInfo(false)}>
          <p>{REVEAL_WORDS.about}</p>
        </Dialog>
      )}
      {why && (
        <p className="reveal__why" role="status">
          {why}
        </p>
      )}
      <div className="dialog__actions">
        <ButtonGroup>
          <button
            type="button"
            className="button-secondary"
            onClick={() => (toHide.length === 0 ? setWhy(REVEAL_WORDS.nothingToHide) : onHide(toHide))}
          >
            <Icon name="eye-shut" size={20} />
            {REVEAL_WORDS.hide}
          </button>
          <button
            type="button"
            className="button-primary"
            onClick={() => (toReveal.length === 0 ? setWhy(REVEAL_WORDS.nothingToReveal) : blocked ? setWhy(blocked) : onReveal(toReveal))}
          >
            <Icon name="eye" size={20} />
            {REVEAL_WORDS.reveal(rooms, toReveal.length - rooms)}
          </button>
        </ButtonGroup>
      </div>
    </Dialog>
  );
}
