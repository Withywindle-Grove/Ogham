// One door on a dungeon map, the GM's and the players' (06, Components, Door on a map; SB21; 97-G101, 97-G102, 97-P31;
// #1793), drawn in the picture's own pixels. Its shape is doorShape.ts's; the artwork is the approved page's, on a square
// of 40. Its strokes grow with the square, and keep a least width on the screen where the squares are small.
import { DOOR_THICK, doorLeaves, type DoorLook } from '../modules/expedition/doorShape.ts';
import type { GridDoor } from '../modules/expedition/dungeonMaps.ts';
import './DoorMark.css';

/** The artwork's square. */
const UNIT = 40;
const round = (n: number) => Math.round(n * 1000) / 1000;
/** A width of the artwork, at least `least` pixels on the screen, where a square is `squarePx` (0: not measured yet). */
const wideAt = (squarePx: number) => (width: number, least: number) => round(squarePx > 0 ? Math.max(width, (least * UNIT) / squarePx) : width);

/** The doorway of a door that stands open: the wall under it, opened. Drawn under the dim, so that it is no brighter than
 *  the floor beside it. */
export function DoorGap({ line, pixels, squarePx, unseen = false }: { line: GridDoor['line']; pixels: number; squarePx: number; /** On a level that the app draws: beside floor the party hasn't explored. */ unseen?: boolean | undefined }) {
  const [from, to] = [line[0], line[line.length - 1]];
  if (!from || !to) return null;
  return <line className={`door-mark__gap${unseen ? ' door-mark__gap--unseen' : ''}`} x1={from[0] * pixels} y1={from[1] * pixels} x2={to[0] * pixels} y2={to[1] * pixels} strokeWidth={round((wideAt(squarePx)(8, 2.5) * pixels) / UNIT)} />;
}

export function DoorMark({ line, look, columns, pixels, squarePx }: {
  line: GridDoor['line'];
  look: DoorLook;
  /** How many squares wide the map is. */
  columns: number;
  /** The picture's pixels a square. */
  pixels: number;
  /** A square's size on the screen. */
  squarePx: number;
}) {
  const wide = wideAt(squarePx);
  const thick = wide(DOOR_THICK * UNIT, 5);
  return (
    <g className={`door-mark door-mark--${look}`}>
      {doorLeaves(line, columns).map(({ hinge, along, out, length }, i) => {
        const k = pixels / UNIT;
        const long = round(length * UNIT);
        const leaf = round(long - 2);
        // The artwork's x is the way the leaf swings, its y the way to the other jamb.
        const placed = `matrix(${[out.x * k, out.y * k, along.x * k, along.y * k, hinge.x * pixels, hinge.y * pixels].map(round).join(' ')})`;
        if (look === 'shut' || look === 'secret')
          return <rect key={i} className="door-mark__leaf" transform={placed} x={-thick / 2} y={0} width={thick} height={long} strokeWidth={wide(3, 1.25)} />;
        const edge = wide(9, 3);
        return (
          <g key={i} transform={placed}>
            {look === 'open' ? (
              <>
                <path className="door-mark__arc" d={`M${leaf} 1A${leaf} ${leaf} 0 0 1 1 ${leaf}`} strokeWidth={wide(2, 1.25)} />
                <path className="door-mark__edge" d={`M0 1H${leaf}`} strokeWidth={edge} />
                <path className="door-mark__wood" d={`M1 1H${round(leaf - 1)}`} strokeWidth={round((edge * 5) / 9)} />
              </>
            ) : (
              <g className="door-mark__leaf" transform={`scale(${round(length)})`} strokeWidth={round(wide(1.8, 1.25) / length)}>
                <path d="M0-4.5H15L20-1.5L14 1L19 4.5H0Z" />
                <path d="M22-1.5L27 2L21 4.5L26 8H41V-1H27Z" transform="rotate(16 24 3)" />
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}
