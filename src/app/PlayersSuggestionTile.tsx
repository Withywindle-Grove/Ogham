// The caller's tile for a player's suggestion (scene-build SB16; #1690; page 97, 97-P17, approved 2026-12-21): the
// player's circle and their words, on the notices' one-line tile, and ✕. The tap opens the sheet it came from, with its
// row marked. PlayersNotices.tsx places it; what a tap does is PlayersSuggestions.tsx's.
import { useContext } from 'react';
import { PlayersSuggestionsContext, type AskedOfCaller } from './playersSuggestions.ts';

export function SuggestionTile({ asked: { by, circle, words }, onLook, onPutAway }: { asked: AskedOfCaller; onLook: () => void; onPutAway: () => void }) {
  return (
    <div className="notice-tile raised-tile--glowing notice-tile--line" role="group" aria-label={`${by}: ${words}`}>
      <button type="button" className="notice-tile__open" onClick={onLook}>
        {circle}
        <span className="visually-hidden">{`${by}: `}</span>
        <span className="notice-tile__title">{words}</span>
      </button>
      <button type="button" className="close-button notice-tile__away" aria-label={`Put away: ${by}, ${words}`} onClick={onPutAway}>
        <span aria-hidden="true">✕</span>
      </button>
    </div>
  );
}

/** Every one with the caller, the newest first. `onGone`: one is on its way out. */
export function SuggestionTiles({ onGone }: { onGone: () => void }) {
  const view = useContext(PlayersSuggestionsContext);
  if (!view) return null;
  return view.asked.map((asked) => (
    <SuggestionTile
      key={asked.suggestion.id}
      asked={asked}
      onLook={() => view.look(asked)}
      onPutAway={() => {
        if (view.putAway(asked)) onGone();
      }}
    />
  ));
}
