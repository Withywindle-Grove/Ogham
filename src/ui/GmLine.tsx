// The GM's line (page 32, M3g, M3g2; pg32-4, approved 2026-11-21): on an item's sheet in the GM's view as the player,
// the one line only the GM sees, "Only you see this: …". The closed eye and the words carry it, not the colour; body
// size (16 px, fix 3 of the approval). It sits under the player's own words and never takes the place of a figure.
// Its **Mark** variant (`GmMark`; page 65, 65-8 and 65-9, approved 2026-12-05): "Only you" after a log line that is the
// GM's alone, the closed eye then the words, in the ink and bold, kept on one line (65-14: never colour alone).
import { Icon } from './icons.tsx';
import './GmLine.css';

export function GmLine({ children }: { children: string }) {
  return (
    <p className="gm-line">
      <span className="gm-line__eye" aria-hidden="true">
        <Icon name="eye-shut" size={20} />
      </span>
      <span>{children}</span>
    </p>
  );
}

/** The GM's line, Mark variant: "Only you" after a log line only the GM reads (65-9; 65-14). */
export function GmMark() {
  return (
    <span className="gm-mark">
      <Icon name="eye-shut" size={16} />
      Only you
    </span>
  );
}
