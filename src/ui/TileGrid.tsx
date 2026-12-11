// The tile grid (la-5, la-7 to la-11; LA4 of docs/specs/look-of-the-app.md; page 79, frames 79-7 B1 and 79-11,
// approved 2026-12-09): a column's facts as tiles on a grid of four columns (two under 600 px), 12 px apart, each with
// the card corner. A tile spans one to four columns and one or two rows. Two looks: a static tile (the surface tint, no
// edge) and an outlined tile (the control's edge) for a tile that holds a button. A tile's parts: a small label, the
// figure and an optional muted line; long words wrap inside the tile and nothing is cut. Lists never go in tiles.
// On a phone the tiles fall into two columns in reading order: a `full` tile across, any other one column, one row.
// A tile with nothing in it (a slot another part fills, still empty) takes no room.
import type { ReactNode, Ref } from 'react';
import './TileGrid.css';

/** The grid: its children are `Tile`s. `label` names it for a screen reader (a group), when it has no heading. */
export function TileGrid({ label, className, children }: { label?: string; className?: string; children: ReactNode }) {
  return (
    <div className={className ? `tile-grid ${className}` : 'tile-grid'} {...(label ? { role: 'group', 'aria-label': label } : {})}>
      {children}
    </div>
  );
}

export type TileLook = 'static' | 'outlined';

/**
 * One tile. `cols` (1 to 4) and `rows` (1 or 2) on the four-column grid; `phone` "full" spans the phone's two columns,
 * "half" takes one. `label`, `figure` and `line` are the tile's own parts; `children` follow them (a part that draws
 * its own figure, or buttons). `flush`: no padding of its own, for a part that brings its own (the hit points box, a
 * Stat tile), so its tap reaches the tile's edge.
 */
export function Tile({
  look = 'static',
  cols = 1,
  rows = 1,
  phone = 'half',
  flush = false,
  label,
  figure,
  line,
  className,
  ref,
  children,
}: {
  look?: TileLook;
  cols?: 1 | 2 | 3 | 4;
  rows?: 1 | 2;
  phone?: 'half' | 'full';
  flush?: boolean;
  label?: ReactNode;
  figure?: ReactNode;
  line?: ReactNode;
  className?: string;
  ref?: Ref<HTMLDivElement>;
  children?: ReactNode;
}) {
  const classes = [
    'tile',
    look === 'outlined' && 'tile--outlined',
    cols > 1 && `tile--cols-${cols}`,
    rows > 1 && 'tile--rows-2',
    phone === 'full' && 'tile--phone-full',
    flush && 'tile--flush',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div ref={ref} className={classes}>
      {label !== undefined && <span className="tile__label">{label}</span>}
      {figure !== undefined && <span className="tile__figure">{figure}</span>}
      {line !== undefined && <span className="tile__line">{line}</span>}
      {children}
    </div>
  );
}
