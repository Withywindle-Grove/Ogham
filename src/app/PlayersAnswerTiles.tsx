// A shop's answer among a player's notices (#2261 to #2263; docs/specs/town.md, TWN8; picture M45, approved 2026-12-27), on
// the notices' one-line tile. The tap opens the answer. It is the character's own player's alone (L8).
import { useContext } from 'react';
import { Icon } from '../ui/icons.tsx';
import { PlayersAnswersContext } from './playersAnswers.ts';

/** `onGone`: one is on its way out. */
export function AnswerTiles({ onGone }: { onGone: () => void }) {
  return useContext(PlayersAnswersContext)?.map(({ key, words, open, putAway }) => (
    <div key={key} className="notice-tile raised-tile--glowing notice-tile--line" role="group" aria-label={words}>
      <button type="button" className="notice-tile__open" aria-haspopup="dialog" onClick={open}>
        <span className="notice-mark" aria-hidden="true">
          <Icon name="quill-ink" size={32} />
        </span>
        <span className="notice-tile__title">{words}</span>
      </button>
      <button
        type="button"
        className="close-button notice-tile__away"
        aria-label={`Put away: ${words}`}
        onClick={() => {
          onGone();
          putAway();
        }}
      >
        <span aria-hidden="true">✕</span>
      </button>
    </div>
  ));
}
