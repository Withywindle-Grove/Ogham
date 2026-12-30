// The small name on a tile (docs/06, The standard look; std-4, prt-4; page 105, frame 105-5, approved 2026-12-27): what
// the tile's figure or words are. It shows its words as written, so the caller writes the first letter a capital.
import type { ReactNode } from 'react';
import './SmallName.css';

/** `id` is for a tile that takes its spoken name from it. */
export function SmallName({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <span className="small-name" id={id}>
      {children}
    </span>
  );
}
