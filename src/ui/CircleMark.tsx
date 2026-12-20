// A number or a character's letters in a small ring (STL6, #1144; page 87, 87-A1, 87-B1, 87-P1, approved 2026-12-11):
// a place's map number at the start of its row in the Settlement tab's Places, and the letters of the characters at a
// place. `own`: the reader's own character, the ring filled with the accent and its letters in the accent's ink, so it
// is told apart by its fill and never by colour alone (the pin beside the place says it too). Decorative: the row's
// words say what it marks, so a screen reader hears them once.
import './CircleMark.css';

export function CircleMark({ mark, own = false, small = false }: { mark: string; own?: boolean; small?: boolean }) {
  return (
    <span className={`circle-mark${own ? ' circle-mark--own' : ''}${small ? ' circle-mark--small' : ''}`} aria-hidden="true">
      {mark}
    </span>
  );
}
