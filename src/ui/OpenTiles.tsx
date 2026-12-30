// The small tiles of a raised tile that is open (99-P4, 100-P2), under its row: they come into view as they open, and a
// screen reader hears them as the open tile's group. The tile that opens them is the caller's (`RaisedTile`'s `open`).
// A caller that shows one group after another gives each its own key.
import { useEffect, useRef, type ReactNode } from 'react';
import { scrollIntoViewOwn } from './ownScroll.ts';
import { RaisedTiles } from './RaisedTile.tsx';
import './OpenTiles.css';

export function OpenTiles({ label, columns = 3, children }: { label: string; columns?: 2 | 3; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => scrollIntoViewOwn(ref.current, { block: 'nearest' }), []);
  return (
    <div ref={ref} className="open-tiles">
      <RaisedTiles columns={columns} label={label}>
        {children}
      </RaisedTiles>
    </div>
  );
}
