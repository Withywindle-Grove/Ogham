// A finger on the GM's map of a dungeon level (spec scene-build, SB20; pts-9 to pts-12; #1792). A drag from a marker draws
// its plan: the finger's own line (planLine.ts), and the marker stays. A marker held still first is carried, and put down
// where it is let go. A drag elsewhere moves the map; a tap goes to `onTap` when zoomed in. A tap on a door opens its
// pop-up at any zoom (SB21; #1793). A marker's tap area, and a door's, is 44 px; where two meet, the nearer one wins. Where
// a tap also means a square, a door takes less of the squares beside it.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { LevelNow } from '../modules/expedition/doorsStanding.ts';
import type { Square } from '../modules/expedition/dungeonMaps.ts';
import { TAP_MAX_DISTANCE, type Point } from '../modules/expedition/mapView.ts';
import { drawOn, letGo, lineFrom, type DrawnLine } from '../modules/expedition/planLine.ts';
import { gridPoint, middleOf, screenAt, squareAt, type MapFrame, type MapGrid, type MapMarker } from './DungeonMapFrame.tsx';

/** How long a marker is held still before a drag puts it down anywhere (82-9) rather than drawing its plan. */
export const HOLD_MS = 500;
/** Half a tap's size: how far from its middle a marker, and from its line a door, still takes the finger. */
const TAP_REACH = 22;

/** The part of a square beside it that a door takes where a tap also means the square. */
const DOOR_SHARE = 0.4;

const clock = () => performance.now();

/** How far a point is from a door's line, all in squares. Pure. */
export function fromDoor(point: Point, line: readonly (readonly [number, number])[]): number {
  const [a, b] = [line[0], line[line.length - 1]];
  if (!a || !b) return Infinity;
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = dx * dx + dy * dy;
  const along = long > 0 ? Math.max(0, Math.min(1, ((point.x - a[0]) * dx + (point.y - a[1]) * dy) / long)) : 0;
  return Math.hypot(point.x - a[0] - along * dx, point.y - a[1] - along * dy);
}

export function useMarkerDrag({
  frame,
  grid,
  level,
  markers,
  onLine,
  onPlace,
  onTap,
  onDoor,
  tapAnyZoom,
}: {
  frame: MapFrame;
  grid: Pick<MapGrid, 'width' | 'height' | 'pixels' | 'doors'> | null;
  /** Null: nothing is drawn or put down. */
  level: LevelNow | null;
  markers: readonly MapMarker[];
  /** The line under the finger, and once more when it lets go (`done`); null: the drag was taken back. */
  onLine?: (group: number, line: DrawnLine | null, done: boolean) => void;
  onPlace?: (group: number, to: Square) => void;
  onTap?: (to: Square) => void;
  /** A tap on a door, by its number; left out: the doors take no tap (the Players' view). */
  onDoor?: (door: number) => void;
  /** A tap goes to `onTap` at Fit too. */
  tapAnyZoom: boolean;
}) {
  const { latest, local } = frame;
  const px = grid?.pixels ?? 1;
  // A gesture: a marker's (a line drawn, or, held still first, the marker carried), or the map's.
  const gesture = useRef<
    | { kind: 'marker'; group: number; pointer: number; start: Point; last: Point; at: number; from: Square; line: DrawnLine | null; held: boolean }
    | { kind: 'map'; start: Point; from: typeof latest.current.view; moved: boolean; pointer: number }
    | null
  >(null);
  /** The marker held up to be put down, and the square under it. */
  const [carried, setCarried] = useState<{ group: number; to: Square } | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };
  useEffect(() => stopHold, []);

  const squareOf = (point: Point) => (grid ? squareAt(point, latest.current.view, px, grid.width, grid.height) : null);
  const inGrid = (point: Point) => gridPoint(point, latest.current.view, px);
  const markerNear = (point: Point): MapMarker | null => {
    const near = markers
      .map((m) => ({ m, far: Math.hypot(screenAt(middleOf(m.at), latest.current.view, px).x - point.x, screenAt(middleOf(m.at), latest.current.view, px).y - point.y) }))
      .filter((one) => one.far <= TAP_REACH)
      .sort((a, b) => a.far - b.far);
    return near[0]?.m ?? null;
  };

  /** The door a tap at `point` means, if one is nearer than `reach` pixels. */
  const doorNear = (point: Point, reach: number): number | null => {
    const squarePx = px * latest.current.view.scale;
    if (!onDoor || !grid || !(squarePx > 0)) return null;
    const near = grid.doors.map((door, i) => ({ i, far: fromDoor(inGrid(point), door.line) * squarePx })).sort((a, b) => a.far - b.far)[0];
    return near && near.far <= reach ? near.i : null;
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (frame.shown !== 'ready' || gesture.current || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const start = local(event);
    const marker = level ? markerNear(start) : null;
    if (marker) {
      const g = { kind: 'marker' as const, group: marker.group, pointer: event.pointerId, start, last: start, at: clock(), from: marker.at, line: null, held: false };
      gesture.current = g;
      stopHold();
      holdTimer.current = setTimeout(() => {
        if (gesture.current === g) holdNow(g);
      }, HOLD_MS);
      return;
    }
    gesture.current = { kind: 'map', start, from: latest.current.view, moved: false, pointer: event.pointerId };
  };
  /** Held still long enough: the gesture carries the marker, and draws nothing. */
  const holdNow = (g: { group: number; at: number; from: Square; line: DrawnLine | null; held: boolean }) => {
    if (!onPlace || g.line || g.held || clock() - g.at < HOLD_MS) return;
    g.held = true;
    setCarried({ group: g.group, to: g.from });
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.pointer !== event.pointerId) return;
    const at = local(event);
    if (g.kind === 'map') {
      const [dx, dy] = [at.x - g.start.x, at.y - g.start.y];
      if (!g.moved && Math.hypot(dx, dy) <= TAP_MAX_DISTANCE) return;
      g.moved = true;
      latest.current.moveBy(dx, dy, g.from);
      return;
    }
    holdNow(g);
    if (g.held) {
      const to = squareOf(at);
      if (to) setCarried((was) => (was && was.to[0] === to[0] && was.to[1] === to[1] ? was : { group: g.group, to }));
      return;
    }
    if (!level || (!g.line && Math.hypot(at.x - g.start.x, at.y - g.start.y) <= TAP_MAX_DISTANCE)) return;
    stopHold();
    const line = drawOn(g.line ?? lineFrom(g.from), inGrid(g.last), inGrid(at), level);
    g.last = at;
    if (line !== g.line) {
      g.line = line;
      onLine?.(g.group, line, false);
    }
  };
  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.pointer !== event.pointerId) return;
    gesture.current = null;
    const cancelled = event.type === 'pointercancel';
    const at = local(event);
    if (g.kind === 'marker') {
      stopHold();
      holdNow(g);
      setCarried(null);
      if (g.held) {
        const to = squareOf(at);
        if (!cancelled && to && (to[0] !== g.from[0] || to[1] !== g.from[1])) onPlace?.(g.group, to);
      } else if (g.line && level) onLine?.(g.group, cancelled ? null : letGo(g.line, inGrid(at), level), true);
      else if (!cancelled && Math.hypot(at.x - g.start.x, at.y - g.start.y) <= TAP_MAX_DISTANCE) {
        // A tap on a marker does nothing, so one that a door is nearer to is the door's.
        const own = screenAt(middleOf(g.from), latest.current.view, px);
        const door = doorNear(g.start, Math.min(TAP_REACH, Math.hypot(own.x - g.start.x, own.y - g.start.y)));
        if (door !== null) onDoor?.(door);
      }
      return;
    }
    if (cancelled || g.moved) return;
    const squares = tapAnyZoom || !latest.current.fitted;
    const door = doorNear(at, squares ? Math.min(TAP_REACH, DOOR_SHARE * px * latest.current.view.scale) : TAP_REACH);
    if (door !== null) return onDoor?.(door);
    if (!squares) return;
    const to = squareOf(at);
    if (to) onTap?.(to);
  };
  return { carried, handlers: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd } };
}
