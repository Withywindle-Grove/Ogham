// A dungeon level that the app draws itself, in the crosshatch style (crosshatch-maps CM2, step 2; #1861; chm-1 to chm-4;
// frames 98-1 to 98-5, 98-P1 and 98-P2 of december/98, approved 2026-12-22). It takes a level's drawing
// (levelDrawing.ts), which holds only what the viewer may know, and draws the ground, the hatch, the walls, the floor,
// its grid, the dots at open ends, steps and features. It fills the box it is put in. What stands on the map (doors,
// room numbers, the marker, the plan) is the dungeon map's own and lies over this.
//   * The GM's ground is light in the light theme; the players' ground, and the Players' view's, is dark in both.
//   * Line widths grow with the map. Under 22 pixels a square they are set to the screen, and the hatch has larger patches.
import { memo, useId, useMemo } from 'react';
import { hatchGrain, hatchPaths, SMALL_SQUARE, type HatchBlock } from '../modules/expedition/crosshatchField.ts';
import { crosshatchShapes, outlineOf, type CrosshatchShapes } from '../modules/expedition/crosshatchShapes.ts';
import { placed, UNIT, type OpenEnd } from '../modules/expedition/crosshatchUnits.ts';
import type { LevelDrawing, SquareRun } from '../modules/expedition/levelDrawing.ts';
import './CrosshatchMap.css';

/** Whose map it is: the GM's, with the floor that the party has explored; or the players' (and the Players' view). */
export type CrosshatchViewer = { kind: 'gm'; explored: readonly SquareRun[] } | { kind: 'players' };

/** A line's width in the picture's units: its own on a large map, so many pixels of the screen on a small one. */
type LineWidth = (large: number, small: number) => number;

const Hatch = memo(function Hatch({ paths, width }: { paths: readonly HatchBlock[]; width: number }) {
  return (
    <g className="crosshatch__hatch" strokeWidth={width}>
      {paths.map(({ key, d }) => (
        <path key={key} d={d} />
      ))}
    </g>
  );
});

/** Two small dots past each side of an open end: the floor goes on. */
function Dots({ end: { x, y, half, out: [dx, dy] }, wall }: { end: OpenEnd; wall: number }) {
  const aside = half * UNIT + wall / 2;
  return [-1, 1].flatMap((side) =>
    [0.25, 0.5].map((past) => (
      <circle
        key={`${side},${past}`}
        className="crosshatch__dot"
        cx={(x + dx * past) * UNIT + Math.abs(dy) * side * aside}
        cy={(y + dy * past) * UNIT + Math.abs(dx) * side * aside}
        r={wall * (0.62 - past * 0.4)}
      />
    )),
  );
}

/** Steps: treads that grow shorter the way they go down; all as long when the drawing names no side. */
function Steps({ stair: { squares: r, down }, small, width }: { stair: LevelDrawing['stairs'][number]; small: boolean; width: LineWidth }) {
  const across = down === 'east' || down === 'west';
  const [long, wide] = across ? [r.x1 - r.x0, r.y1 - r.y0] : [r.y1 - r.y0, r.x1 - r.x0];
  const treads = Math.max(3, Math.round(long * (small ? 2 : 3.5)));
  const d = Array.from({ length: treads }, (_, i) => {
    const along = ((i + 0.6) * long) / treads;
    const half = wide * (0.5 - (down ? (0.3 * i) / (treads - 1) : 0.15));
    if (across) return `M${(down === 'east' ? r.x0 + along : r.x1 - along) * UNIT} ${((r.y0 + r.y1) / 2 - half) * UNIT}v${half * 2 * UNIT}`;
    return `M${((r.x0 + r.x1) / 2 - half) * UNIT} ${(down === 'north' ? r.y1 - along : r.y0 + along) * UNIT}h${half * 2 * UNIT}`;
  });
  return <path className="crosshatch__line" d={d.join('')} strokeWidth={width(2.6, 1.1)} />;
}

/** A pool in a rectangle: a round with an edge that comes from its place alone, and small waves on a large map. */
function Water({ x, y, rx, ry, small, width }: { x: number; y: number; rx: number; ry: number; small: boolean; width: LineWidth }) {
  const edge = Array.from({ length: 12 }, (_, i): [number, number] => {
    const far = 0.8 + 0.2 * placed(x * 8 + i, y * 8, 9);
    return [(x + Math.cos((i * Math.PI) / 6) * rx * far) * UNIT, (y + Math.sin((i * Math.PI) / 6) * ry * far) * UNIT];
  });
  const mid = (i: number) => {
    const [a, b] = [edge[i % 12]!, edge[(i + 1) % 12]!];
    return `${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}`;
  };
  const rows = Math.max(1, Math.round(ry * 2));
  const waves = Array.from({ length: rows }, (_, row) => {
    const down = rows === 1 ? 0 : (row / (rows - 1) - 0.5) * 1.1;
    const count = Math.max(1, Math.round(rx * 1.3 * Math.sqrt(1 - down * down)));
    return Array.from({ length: count }, (_wave, i) => `M${(x + (i + 0.5 - count / 2 + (row % 2) * 0.2) * 0.9) * UNIT - 10} ${(y + down * ry + (i % 2 ? 0.12 : -0.08) * ry) * UNIT}q5 -5 10 0t10 0`).join('');
  });
  return (
    <>
      <path className="crosshatch__water" d={`M${mid(11)}${edge.map((at, i) => `Q${at.join(' ')} ${mid(i)}`).join('')}Z`} strokeWidth={width(2, 1)} />
      {!small && <path className="crosshatch__wave" d={waves.join('')} strokeWidth={1.6} />}
    </>
  );
}

function Feature({ feature, small, width }: { feature: LevelDrawing['features'][number]; small: boolean; width: LineWidth }) {
  const r = 'squares' in feature ? feature.squares : null;
  const [x, y] = 'at' in feature ? [feature.at.x, feature.at.y] : [(feature.squares.x0 + feature.squares.x1) / 2, (feature.squares.y0 + feature.squares.y1) / 2];
  // At a point: about as wide as page 98 draws it.
  const [rx, ry] = r ? [(r.x1 - r.x0) / 2, (r.y1 - r.y0) / 2] : [0.5, 0.5];
  const box = { x: (x - rx) * UNIT, y: (y - ry) * UNIT, width: rx * 2 * UNIT, height: ry * 2 * UNIT };
  switch (feature.kind) {
    case 'pillar':
      return r ? <rect className="crosshatch__solid" {...box} /> : <circle className="crosshatch__solid" cx={x * UNIT} cy={y * UNIT} r={0.24 * UNIT} />;
    case 'water':
      return <Water x={x} y={y} rx={rx} ry={ry} small={small} width={width} />;
    case 'well': {
      const rim = r ? Math.min(rx, ry) : 0.62;
      return (
        <>
          <circle className="crosshatch__well crosshatch__well--rim" cx={x * UNIT} cy={y * UNIT} r={rim * UNIT} strokeWidth={width(2.2, 1.1)} />
          <circle className="crosshatch__well" cx={x * UNIT} cy={y * UNIT} r={rim * 0.65 * UNIT} strokeWidth={width(2.2, 1.1)} />
        </>
      );
    }
    case 'pit': {
      const [left, top, right, foot] = [box.x, box.y, box.x + box.width, box.y + box.height];
      return (
        <>
          <rect className="crosshatch__pit" {...box} strokeWidth={width(2.2, 1.1)} />
          <path
            className="crosshatch__pit-edge"
            d={`M${left} ${top}l10 10M${right} ${top}l-10 10M${left} ${foot}l10 -10M${right} ${foot}l-10 -10M${left + 10} ${top + 10}H${right - 10}V${foot - 10}H${left + 10}Z`}
            strokeWidth={width(1.3, 0.65)}
          />
        </>
      );
    }
  }
}

/** The grid on the floor: broken lines, plain ones on a small map. */
function GridTile({ id, small, width }: { id: string; small: boolean; width: LineWidth }) {
  return (
    <pattern id={id} width={UNIT} height={UNIT} patternUnits="userSpaceOnUse">
      <path className="crosshatch__grid" d={`M0 0H${UNIT}M0 ${UNIT}H${UNIT}M0 0V${UNIT}M${UNIT} 0V${UNIT}`} strokeWidth={width(1.3, 0.8)} strokeDasharray={small ? undefined : '15 3 6 3 10 3'} />
    </pattern>
  );
}

/** The floor that the party has explored, over the rest; in a cave or a round room it is cut to the room's shape. */
function Explored({ explored, shapes, clip }: { explored: readonly SquareRun[]; shapes: CrosshatchShapes; clip: string }) {
  const [plain, curved] = useMemo(() => {
    const squares = explored.flatMap(([x, y, length]) => Array.from({ length }, (_, i): SquareRun => [x + i, y, 1]));
    const isPlain = ([x, y]: SquareRun) => shapes.plainSquares.has(x, y);
    // A wavy wall may stand a little outside its square: there the square is painted past its edge, up to the wall.
    const past = (x: number, y: number) => (shapes.floorSquares.has(x, y) ? 0 : 0.2);
    const toTheWall = ([x, y]: SquareRun) => {
      const [left, top, right, foot] = [x - past(x - 1, y), y - past(x, y - 1), x + 1 + past(x + 1, y), y + 1 + past(x, y + 1)].map((n) => n * UNIT);
      return `M${left} ${top}H${right}V${foot}H${left}Z`;
    };
    return [outlineOf(squares.filter(isPlain)), squares.filter((square) => !isPlain(square)).map(toTheWall).join('')];
  }, [explored, shapes]);
  return (
    <>
      <clipPath id={clip}>
        <path d={shapes.curved} />
      </clipPath>
      <path className="crosshatch__floor" d={plain} />
      <path className="crosshatch__floor" d={curved} clipPath={`url(#${clip})`} />
    </>
  );
}

export function CrosshatchMap({
  drawing,
  viewer,
  box: [x0, y0, x1, y1],
  square,
  moving = false,
  label,
}: {
  drawing: LevelDrawing;
  viewer: CrosshatchViewer;
  /** The part of the level shown, in squares from the grid's top left; past the grid's edge there is rock. */
  box: readonly [x0: number, y0: number, x1: number, y1: number];
  /** How many pixels wide a square is on the screen: small squares get larger patches of hatch. */
  square: number;
  /** While it is dragged or zoomed: it moves as one picture, drawn anew once it rests. A large level drops frames without. */
  moving?: boolean;
  /** Its spoken name, as a source map's. */
  label: string;
}) {
  const id = useId();
  const small = square < SMALL_SQUARE;
  const width: LineWidth = (large, pixels) => (small ? (pixels * UNIT) / square : large);
  const shapes = useMemo(() => crosshatchShapes(drawing), [drawing]);
  const { cell, reach, strokes } = hatchGrain(square);
  const hatch = useMemo(() => hatchPaths(shapes.floorSquares, shapes.plainSquares, shapes.ends, { cell, reach, strokes }), [shapes, cell, reach, strokes]);
  const wall = width(5, 2.4);
  return (
    <svg className={`crosshatch crosshatch--${viewer.kind}${moving ? ' crosshatch--moving' : ''}`} viewBox={`${x0 * UNIT} ${y0 * UNIT} ${(x1 - x0) * UNIT} ${(y1 - y0) * UNIT}`} role="img" aria-label={label} focusable="false">
      <defs>
        <GridTile id={`${id}grid`} small={small} width={width} />
      </defs>
      <Hatch paths={hatch} width={width(1.7, 0.95)} />
      <path className="crosshatch__line" d={shapes.outer} strokeWidth={wall * 2} />
      <path className="crosshatch__line crosshatch__line--capped" d={shapes.corners} strokeWidth={wall * 2} />
      <path className={viewer.kind === 'gm' ? 'crosshatch__floor crosshatch__floor--unexplored' : 'crosshatch__floor'} d={shapes.floor} />
      {viewer.kind === 'gm' && <Explored explored={viewer.explored} shapes={shapes} clip={`${id}floor`} />}
      {drawing.features.map((feature, i) => (feature.kind === 'water' ? <Feature key={i} feature={feature} small={small} width={width} /> : null))}
      <path d={shapes.floor} fill={`url(#${id}grid)`} />
      <path className="crosshatch__line crosshatch__line--capped crosshatch__line--inner" d={shapes.inner} strokeWidth={wall} />
      {drawing.features.map((feature, i) => (feature.kind === 'water' ? null : <Feature key={i} feature={feature} small={small} width={width} />))}
      {drawing.stairs.map((stair, i) => (
        <Steps key={i} stair={stair} small={small} width={width} />
      ))}
      {shapes.ends.map((end, i) => (
        <Dots key={i} end={end} wall={wall} />
      ))}
    </svg>
  );
}
