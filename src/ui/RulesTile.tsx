// The rules tile (std-40, Francis 2026-12-29; #2492): a book's rule or note on a step of character creation, a pale blue
// tile with its name in ink, no icon and no button in it. The whole tile is the button: a tap opens the book's whole text,
// a pop-up to read, with no button at its foot. The tiles to pick beside it are white.
import { useState, type ReactNode } from 'react';
import { Dialog } from './Dialog.tsx';
import './RulesTile.css';

/** A row of rules tiles: two across from 700 px, one under the other on a phone, 12 px apart. */
export function RulesTiles({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul className="rules-tiles" aria-label={label}>
      {children}
    </ul>
  );
}

/** One rule: `name` on the tile and as the pop-up's title, `children` the book's text. */
export function RulesTile({ name, children }: { name: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <button type="button" className="rules-tile tile-surface" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {name}
      </button>
      {open && (
        <Dialog label={name} onClose={() => setOpen(false)}>
          {children}
        </Dialog>
      )}
    </li>
  );
}
