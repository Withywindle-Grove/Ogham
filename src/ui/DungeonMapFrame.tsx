// The frame of a dungeon level's map, shared by the GM's map (GmDungeonMap.tsx) and the players' (DungeonMapParts.tsx):
// the level's picture moved and zoomed as the map pop-up's (mapView.ts), and over it, in the picture's own pixels, the
// grid, the squares players don't see and the doors. What stands at one size at any zoom (numbers, markers, lines) is
// drawn over it by each map, at `screenAt`.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import type { DimRun } from '../modules/expedition/bigMap.ts';
import type { GridDoor, Square } from '../modules/expedition/dungeonMaps.ts';
import { wheelFactor, type Point } from '../modules/expedition/mapView.ts';
import type { PatchGrid } from '../modules/expedition/wallPatches.ts';
import type { DoorLook } from '../modules/expedition/doorShape.ts';
import type { DrawnMap } from '../modules/expedition/drawnViews.ts';
import { CrosshatchMap } from './CrosshatchMap.tsx';
import { DoorGap, DoorMark } from './DoorMark.tsx';
import { useLoad, useMapKeys, useMapView, type MapSource } from './MapParts.tsx';
import { PaintedWalls } from './PaintedWalls.tsx';
import './MapParts.css';
import './DungeonMapParts.css';
import './DrawnLevel.css';

/** A group's marker on the level. */
export interface MapMarker {
  group: number;
  at: Square;
}

/** The marker's spoken name: the party's, or a group's when the party is split. */
export const markerName = (group: number) => (group === 1 ? 'The party’s marker' : `Group ${group}’s marker`);

/** The level's grid as a map draws it. */
export interface MapGrid {
  width: number;
  height: number;
  /** The picture's pixels a square. */
  pixels: number;
  doors: readonly (Pick<GridDoor, 'line' | 'closed'> & { broken?: boolean; unseen?: boolean })[];
  /** The indexes of the doors drawn as secret: known to be so and not found yet (`walledDoors`). */
  unfound: ReadonlySet<number>;
  dim: readonly DimRun[];
  /** How the squares players don't see are drawn: dimmed for the GM, or dark as players see them. */
  fog: 'dim' | 'dark';
  /** The Players' view: secret doors not found yet, painted over with wall as in the players' copy (#1593). */
  painted?: { doors: PatchGrid['doors']; grid: PatchGrid & { pixels: number } };
}

/** How a door of the grid is drawn: players are never told of more than open or shut (pts-24). */
export const lookOf = ({ doors, unfound }: Pick<MapGrid, 'doors' | 'unfound'>, i: number): DoorLook =>
  unfound.has(i) ? 'secret' : doors[i]?.closed ? 'shut' : doors[i]?.broken ? 'broken' : 'open';

type View = { scale: number; x: number; y: number };

/** The point under a point of the frame, in squares. Pure. */
export const gridPoint = (point: Point, view: View, pixels: number): Point => ({ x: (point.x - view.x) / view.scale / pixels, y: (point.y - view.y) / view.scale / pixels });

/** The square under a point of the frame, or null off the grid. Pure. */
export function squareAt(point: Point, view: View, pixels: number, width: number, height: number): Square | null {
  if (!(view.scale > 0) || !(pixels > 0)) return null;
  const at = gridPoint(point, view, pixels);
  const [x, y] = [Math.floor(at.x), Math.floor(at.y)];
  return x >= 0 && y >= 0 && x < width && y < height ? [x, y] : null;
}

/** Where a point of the grid (in squares) stands in the frame. Pure. */
export const screenAt = (point: Point, view: View, pixels: number): Point => ({ x: view.x + point.x * pixels * view.scale, y: view.y + point.y * pixels * view.scale });

export const middleOf = (square: Square): Point => ({ x: square[0] + 0.5, y: square[1] + 0.5 });

/**
 * The view of a map: its picture's load, its frame measured, the wheel about the pointer and the keys. `below` stands
 * over the frame's foot; on a phone the level at Fit stands above it (97-H21).
 */
export function useMapFrame({ source, onRetry, preview = false, below }: { source: MapSource; onRetry?: () => void; preview?: boolean; below?: RefObject<HTMLElement | null> }) {
  const map = useMapView({});
  const { shown, setLoad, attempt, retry } = useLoad(source, onRetry);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const latest = useRef(map);
  useLayoutEffect(() => {
    latest.current = map;
  });
  const { setFrame } = map;
  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => {
      const under = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 599px)').matches ? below?.current : null;
      const taken = under ? el.getBoundingClientRect().bottom - under.getBoundingClientRect().top + 8 : 0;
      setFrame({ width: el.clientWidth, height: Math.max(0, el.clientHeight - taken) });
    };
    measure();
    const watch = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    watch?.observe(el);
    return () => watch?.disconnect();
  }, [setFrame, shown, below]);

  useMapKeys(latest, frameRef, !preview && shown === 'ready');

  // The wheel zooms about the pointer (not passive, so the page doesn't scroll under it).
  useEffect(() => {
    const el = frameRef.current;
    if (preview || !el || shown !== 'ready') return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = el.getBoundingClientRect();
      latest.current.zoomBy(wheelFactor(event.deltaY), { x: event.clientX - box.left, y: event.clientY - box.top });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [preview, shown]);

  /** An event's point in the frame. */
  const local = (event: { clientX: number; clientY: number }): Point => {
    const box = frameRef.current?.getBoundingClientRect();
    return { x: event.clientX - (box?.left ?? 0), y: event.clientY - (box?.top ?? 0) };
  };
  return { map, latest, frameRef, shown, setLoad, attempt, retry, local };
}
export type MapFrame = ReturnType<typeof useMapFrame>;

/** How long a drawn level must stand still before it is drawn anew for its size on the screen. */
const REST_MS = 150;
const Drawn = memo(CrosshatchMap);

/** A level that the app draws, in the picture's place (#1864). While it moves it is one picture, drawn anew once it rests. */
function DrawnGround({ level, label, map }: { level: DrawnMap; label: string; map: MapFrame['map'] }) {
  const { setPicture, view } = map;
  const { drawing, viewer, width, height, pixels } = level;
  useLayoutEffect(() => setPicture({ width: width * pixels, height: height * pixels }), [setPicture, width, height, pixels]);
  const [rest, setRest] = useState(view);
  const moving = rest.scale !== view.scale || rest.x !== view.x || rest.y !== view.y;
  useEffect(() => {
    if (!moving) return;
    const timer = setTimeout(() => setRest(view), rest.scale > 0 ? REST_MS : 0);
    return () => clearTimeout(timer);
  });
  const box = useMemo(() => [0, 0, width, height] as const, [width, height]);
  const square = pixels * (rest.scale || view.scale);
  return square > 0 ? <Drawn drawing={drawing} viewer={viewer} box={box} square={square} moving={moving} label={label} /> : null;
}

/** The picture and what is drawn in its own pixels. */
export function MapGround({ source, frame, grid }: { source: MapSource; frame: MapFrame; grid: MapGrid | null }) {
  const { map, shown, setLoad, attempt } = frame;
  const { view, picture } = map;
  const { drawn } = source;
  if ((source.src === null && !drawn) || source.failed) return null;
  const placed: CSSProperties = picture.width > 0 ? { width: picture.width, height: picture.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` } : {};
  const px = grid?.pixels ?? 1;
  return (
    <div className="big-map__placed" style={placed} data-ready={shown === 'ready' ? '' : undefined}>
      {drawn && <DrawnGround level={drawn} label={source.alt} map={map} />}
      {source.src !== null && !drawn && <img
        key={attempt}
        className="big-map__img"
        src={source.src}
        alt={source.alt}
        draggable={false}
        onLoad={(event) => {
          const img = event.currentTarget;
          map.setPicture({ width: img.naturalWidth, height: img.naturalHeight });
          setLoad('ready');
        }}
        onError={() => setLoad('failed')}
      />}
      {grid && picture.width > 0 && (
        <svg className="big-map__over" viewBox={`0 0 ${picture.width} ${picture.height}`} width={picture.width} height={picture.height} aria-hidden="true" focusable="false">
          <defs>
            <pattern id="big-map-grid" width={px} height={px} patternUnits="userSpaceOnUse">
              <path className="big-map__grid" d={`M ${px} 0 L 0 0 0 ${px}`} fill="none" />
            </pattern>
          </defs>
          {grid.painted && source.src !== null && <PaintedWalls src={source.src} picture={picture} {...grid.painted} />}
          {/* The app's drawing has its own grid, and its own floor for what was not explored; what players don't see is rock. */}
          {!drawn && <rect x={0} y={0} width={grid.width * px} height={grid.height * px} fill="url(#big-map-grid)" />}
          {grid.doors.map((door, i) => (lookOf(grid, i) === 'open' || lookOf(grid, i) === 'broken' ? <DoorGap key={i} line={door.line} unseen={door.unseen} pixels={px} squarePx={px * view.scale} /> : null))}
          {!drawn && <path className={grid.fog === 'dark' ? 'big-map__dim big-map__dim--dark' : 'big-map__dim'} d={grid.dim.map((r) => `M${r.x * px} ${r.y * px}h${r.length * px}v${px}h${-r.length * px}z`).join('')} />}
          {grid.doors.map((door, i) => (
            <DoorMark key={i} line={door.line} look={lookOf(grid, i)} columns={grid.width} pixels={px} squarePx={px * view.scale} />
          ))}
        </svg>
      )}
    </div>
  );
}
