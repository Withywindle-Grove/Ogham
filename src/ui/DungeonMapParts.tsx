// The GM's big map on a dungeon level (dungeon-maps DM9, DM4, DM5; P-2, dxa-16, dxa-19, dxa-22, dxa-23; frames 82-2,
// 82-2 W, 82-2 D, 82-2 K and 82-12 of december/82, redrawn 17 Dec 2026 and approved by Francis 14:47 UTC; #957, #958).
// The map pop-up's dungeon variant (`MapPopup`'s Picture pop-up with the level's grid): pure parts, the wiring is
// src/app/DungeonMap.tsx.
//   * The head: the dungeon's name over the level's; the levels as buttons, the one shown pressed; at the right, in line
//     with the map's right edge, the icon buttons the caller gives (Key, and #959's Reveal: `tools`).
//   * The map: the level's picture moved and zoomed as the map pop-up's (mapView.ts); over it, in the picture's own
//     pixels, the grid, the dim over squares players don't see, the doors (an unfound secret door dashed with "S" in the
//     warning colour), the rooms' numbers, the last move's path; the groups' markers at a tap's size (one a group,
//     numbered from the second, 82-12).
//   * Touch: drag a marker and it walks the shortest open path to where it is let go (`onDrop`); hold it still first
//     (HOLD_MS) and it is put down where it is let go, no path (`onPlace`, 82-9); drag elsewhere to move the map; when
//     zoomed in (or at any zoom with `tapAnyZoom`), a tap on a square goes to `onTap`. The wheel zooms about the
//     pointer. While a marker is dragged, the path it would walk shows (`pathTo`); while held, none.
//   * Take the stairs? (82-5, `TakeStairs`): a way between levels, one button a far level, up or down.
//   * The foot: the foot line (a warning past the turn's distance, never a block), the legend, the caller's `footSlot`
//     (#959's Players' view switch stands there), then zoom and Fit.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { GridDoor, Square } from '../modules/expedition/dungeonMaps.ts';
import type { DimRun } from '../modules/expedition/bigMap.ts';
import { doorMiddle } from '../modules/expedition/doorTies.ts';
import { TAP_MAX_DISTANCE, wheelFactor, type Point } from '../modules/expedition/mapView.ts';
import type { PatchGrid } from '../modules/expedition/wallPatches.ts';
import { Dialog } from './Dialog.tsx';
import { LevelButtons } from './DungeonMapHead.tsx';
import { StepIcon } from './icons.tsx';
import { FAILED_NOTE, MapWait, MapZoom, useLoad, useMapKeys, useMapView, type MapSource } from './MapParts.tsx';
import { PaintedWalls } from './PaintedWalls.tsx';
import { WarningLine } from './parts.tsx';
import './MapParts.css';
import './DungeonMapParts.css';

/** A group's marker on the level. */
export interface MapMarker {
  group: number;
  at: Square;
}

/** The level's grid as the big map draws it. */
export interface BigMapGrid {
  width: number;
  height: number;
  /** The picture's pixels a square. */
  pixels: number;
  doors: readonly Pick<GridDoor, 'line' | 'closed'>[];
  /** The indexes of the doors still secret and unfound. */
  unfound: ReadonlySet<number>;
  rooms: readonly { key: string; at: { x: number; y: number } | null }[];
  dim: readonly DimRun[];
  /** How the squares players don't see are drawn: dimmed for the GM (DM5), or dark as players see them (82-2 P, 82-6). */
  fog?: 'dim' | 'dark';
  /** The Players' view: secret doors not found yet, painted over with wall as in the players' copy (#1593). */
  painted?: { doors: PatchGrid['doors']; grid: PatchGrid & { pixels: number } };
}

/** The square under a point of the frame, or null off the grid. Pure. */
export function squareAt(point: Point, view: { scale: number; x: number; y: number }, pixels: number, width: number, height: number): Square | null {
  if (!(view.scale > 0) || !(pixels > 0)) return null;
  const x = Math.floor((point.x - view.x) / view.scale / pixels);
  const y = Math.floor((point.y - view.y) / view.scale / pixels);
  return x >= 0 && y >= 0 && x < width && y < height ? [x, y] : null;
}

/** How long a marker is held still before a drag puts it down anywhere (82-9) rather than walking a path. */
export const HOLD_MS = 500;

/** The marker's spoken name: the party's, or a group's when the party is split. */
export const markerName = (group: number) => (group === 1 ? 'The party’s marker' : `Group ${group}’s marker`);

export function BigMap({
  dungeon,
  level,
  levels,
  onLevel,
  tools,
  source,
  emptyWords,
  grid,
  markers,
  group,
  path,
  pathTo,
  onDrop,
  onPlace,
  onTap,
  tapAnyZoom = false,
  foot,
  notes = [],
  footSlot,
  legendSecret,
  legend = true,
  onClose,
  onRetry,
  preview = false,
}: {
  /** The dungeon's name, over the level's. */
  dungeon: string;
  level: string;
  levels: readonly { name: string; current: boolean }[];
  onLevel: (index: number) => void;
  /** The head's icon buttons at the right: Key, then #959's Reveal. */
  tools?: ReactNode;
  source: MapSource;
  /** In the map's place, one line: the level keeps no grid yet (its words). */
  emptyWords?: string;
  /** Null: no grid to draw (with `emptyWords`, nothing is drawn). */
  grid: BigMapGrid | null;
  markers: readonly MapMarker[];
  /** The page's group: a tap walks its marker. */
  group: number;
  /** The last move's path, start first (drawn dashed). */
  path?: readonly Square[] | null;
  /** The path a marker would walk to a square (null: none), drawn while it is dragged. */
  pathTo?: (group: number, to: Square) => readonly Square[] | null;
  onDrop?: (group: number, to: Square) => void;
  /** A marker held still, then dragged and let go: put down there, no path (82-9). */
  onPlace?: (group: number, to: Square) => void;
  onTap?: (to: Square) => void;
  /** A tap goes to `onTap` at any zoom, fitted too (the page's group has no marker on this level to drag). */
  tapAnyZoom?: boolean;
  /** The foot line (DM4): its words, and whether it is past the turn's distance (a warning). */
  foot: { words: string; past: boolean } | null;
  /** Quiet lines under it (82-12's no light; no marker yet). */
  notes?: readonly string[];
  /** Between the foot line and the zoom: #959's Players' view switch. */
  footSlot?: ReactNode;
  /** An unfound secret door is on the map: the legend names it. */
  legendSecret?: boolean;
  /** False: no legend (the players' map, 82-6, which shows only what players see). */
  legend?: boolean;
  onClose: () => void;
  onRetry?: () => void;
  preview?: boolean;
}) {
  const map = useMapView({});
  const { shown, setLoad, attempt, retry } = useLoad(source, onRetry);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const latest = useRef(map);
  useLayoutEffect(() => {
    latest.current = map;
  });
  const { setFrame, setPicture } = map;
  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => setFrame({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const watch = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    watch?.observe(el);
    return () => watch?.disconnect();
  }, [setFrame, shown]);

  // The keys, as the map pop-up's: + and −, the arrows, 0 for Fit (fix line 1). The marker moves by the ways list.
  useMapKeys(latest, !preview && shown === 'ready');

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

  // A gesture: a marker's drag (its group, where it would go), or the map's (where it started, whether it moved).
  // A marker's gesture walks once it moves before HOLD_MS; held still that long, it puts the marker down (82-9).
  const gesture = useRef<
    | { kind: 'marker'; group: number; pointer: number; start: Point; at: number; walking: boolean; held: boolean }
    | { kind: 'map'; start: Point; from: typeof map.view; moved: boolean; pointer: number }
    | null
  >(null);
  const [dragging, setDragging] = useState<{ group: number; to: Square | null; held: boolean } | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };
  useEffect(() => stopHold, []);
  /** Held long enough, not walking yet: the gesture puts the marker down. */
  const holdNow = (g: { kind: 'marker'; at: number; walking: boolean; held: boolean }) => {
    if (!onPlace || g.walking || g.held || performance.now() - g.at < HOLD_MS) return false;
    g.held = true;
    return true;
  };
  const local = (event: { clientX: number; clientY: number }): Point => {
    const box = frameRef.current?.getBoundingClientRect();
    return { x: event.clientX - (box?.left ?? 0), y: event.clientY - (box?.top ?? 0) };
  };
  const squareOf = (point: Point) => (grid ? squareAt(point, latest.current.view, grid.pixels, grid.width, grid.height) : null);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (shown !== 'ready' || gesture.current || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const marker = (event.target as HTMLElement).closest?.('[data-group]');
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (marker && (onDrop || onPlace) && grid) {
      const markerGroup = Number(marker.getAttribute('data-group'));
      const g = { kind: 'marker' as const, group: markerGroup, pointer: event.pointerId, start: local(event), at: performance.now(), walking: !onPlace, held: false };
      gesture.current = g;
      setDragging({ group: markerGroup, to: null, held: false });
      stopHold();
      if (onPlace)
        holdTimer.current = setTimeout(() => {
          if (gesture.current === g && holdNow(g)) setDragging((was) => (was ? { ...was, held: true } : was));
        }, HOLD_MS);
      return;
    }
    gesture.current = { kind: 'map', start: local(event), from: latest.current.view, moved: false, pointer: event.pointerId };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.pointer !== event.pointerId) return;
    const at = local(event);
    if (g.kind === 'marker') {
      if (!g.held && !g.walking) {
        if (holdNow(g)) setDragging((was) => (was ? { ...was, held: true } : was));
        else if (Math.hypot(at.x - g.start.x, at.y - g.start.y) > TAP_MAX_DISTANCE) {
          g.walking = true;
          stopHold();
        }
      }
      const to = squareOf(at);
      setDragging((was) => (was && (was.to?.[0] !== to?.[0] || was.to?.[1] !== to?.[1] || was.held !== g.held) ? { group: g.group, to, held: g.held } : was));
      return;
    }
    const dx = at.x - g.start.x;
    const dy = at.y - g.start.y;
    if (!g.moved && Math.hypot(dx, dy) <= TAP_MAX_DISTANCE) return;
    g.moved = true;
    latest.current.moveBy(dx, dy, g.from);
  };
  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.pointer !== event.pointerId) return;
    gesture.current = null;
    const cancelled = event.type === 'pointercancel';
    if (g.kind === 'marker') {
      stopHold();
      setDragging(null);
      const to = squareOf(local(event));
      holdNow(g);
      if (!cancelled && to) (g.held ? onPlace : onDrop)?.(g.group, to);
      return;
    }
    if (cancelled || g.moved || (latest.current.fitted && !tapAnyZoom)) return;
    const to = squareOf(local(event));
    if (to) onTap?.(to);
  };

  const { view, picture } = map;
  const placed: CSSProperties = picture.width > 0 ? { width: picture.width, height: picture.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` } : {};
  const px = grid?.pixels ?? 1;
  const shownPath = dragging ? (dragging.to && pathTo && !dragging.held ? pathTo(dragging.group, dragging.to) : null) : path;
  const centre = (s: Square): Point => ({ x: (s[0] + 0.5) * px, y: (s[1] + 0.5) * px });
  const screen = (s: Square): Point => ({ x: view.x + (s[0] + 0.5) * px * view.scale, y: view.y + (s[1] + 0.5) * px * view.scale });

  return (
    <Dialog label={level} over={dungeon || undefined} picture preview={preview} onClose={onClose}>
      <div className="big-map__head">
        <LevelButtons levels={levels} onLevel={onLevel} />
        {tools && <div className="big-map__tools">{tools}</div>}
      </div>
      <div className="map-popup__body">
        <div className="map-popup__stage">
          {emptyWords ? (
            <p className="big-map__empty">{emptyWords}</p>
          ) : shown === 'failed' ? (
            <MapWait load="failed" onRetry={retry} failedNote={FAILED_NOTE} />
          ) : (
            <>
              <div
                ref={frameRef}
                className={`map-picture big-map__frame${map.fitted ? ' map-picture--fitted' : ''}`}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerEnd}
                onPointerCancel={onPointerEnd}
              >
                {source.src !== null && !source.failed && (
                  <div className="big-map__placed" style={placed} data-ready={shown === 'ready' ? '' : undefined}>
                    <img
                      key={attempt}
                      className="big-map__img"
                      src={source.src}
                      alt={source.alt}
                      draggable={false}
                      onLoad={(event) => {
                        const img = event.currentTarget;
                        setPicture({ width: img.naturalWidth, height: img.naturalHeight });
                        setLoad('ready');
                      }}
                      onError={() => setLoad('failed')}
                    />
                    {grid && picture.width > 0 && (
                      <svg className="big-map__over" viewBox={`0 0 ${picture.width} ${picture.height}`} width={picture.width} height={picture.height} aria-hidden="true" focusable="false">
                        <defs>
                          <pattern id="big-map-grid" width={px} height={px} patternUnits="userSpaceOnUse">
                            <path className="big-map__grid" d={`M ${px} 0 L 0 0 0 ${px}`} fill="none" />
                          </pattern>
                        </defs>
                        {grid.painted && source.src && <PaintedWalls src={source.src} picture={picture} {...grid.painted} />}
                        <rect x={0} y={0} width={grid.width * px} height={grid.height * px} fill="url(#big-map-grid)" />
                        <path className={grid.fog === 'dark' ? 'big-map__dim big-map__dim--dark' : 'big-map__dim'} d={grid.dim.map((r) => `M${r.x * px} ${r.y * px}h${r.length * px}v${px}h${-r.length * px}z`).join('')} />
                        {grid.doors.map((door, i) => {
                          const unfound = grid.unfound.has(i);
                          const d = door.line.map(([x, y], k) => `${k ? 'L' : 'M'}${x * px} ${y * px}`).join('');
                          const mid = doorMiddle(door);
                          return (
                            <g key={i} className={unfound ? 'big-map__door big-map__door--secret' : door.closed ? 'big-map__door' : 'big-map__door big-map__door--open'}>
                              <path d={d} />
                              {unfound && (
                                <text className="big-map__secret" x={mid.x * px} y={mid.y * px - px * 0.35} fontSize={px * 0.7} textAnchor="middle">
                                  S
                                </text>
                              )}
                            </g>
                          );
                        })}
                        {grid.rooms.map((room) =>
                          room.at ? (
                            <g key={room.key} className="big-map__room">
                              <circle cx={room.at.x * px} cy={room.at.y * px} r={px * 0.55} />
                              <text x={room.at.x * px} y={room.at.y * px} fontSize={px * 0.7} textAnchor="middle" dominantBaseline="central">
                                {room.key}
                              </text>
                            </g>
                          ) : null,
                        )}
                        {shownPath && shownPath.length > 1 && (
                          <polyline className="big-map__path" points={shownPath.map((s) => `${centre(s).x},${centre(s).y}`).join(' ')} fill="none" />
                        )}
                      </svg>
                    )}
                  </div>
                )}
                {grid && shown === 'ready' &&
                  markers.map((m) => {
                    const at = dragging?.group === m.group && dragging.to ? screen(dragging.to) : screen(m.at);
                    return (
                      <span
                        key={m.group}
                        data-group={m.group}
                        role="img"
                        aria-label={onDrop ? `${markerName(m.group)}: drag it to move` : markerName(m.group)}
                        className={`big-map__marker${m.group === group ? ' big-map__marker--own' : ''}${dragging?.group === m.group ? ' big-map__marker--held' : ''}${dragging?.group === m.group && dragging.held ? ' big-map__marker--placing' : ''}`}
                        style={{ insetInlineStart: at.x, insetBlockStart: at.y }}
                      >
                        <StepIcon name="travel" size={20} />
                        {m.group > 1 && <b className="big-map__marker-number">{m.group}</b>}
                      </span>
                    );
                  })}
              </div>
              {shown === 'loading' && <MapWait load="loading" onRetry={retry} failedNote={FAILED_NOTE} />}
            </>
          )}
        </div>
      </div>
      {legend && !emptyWords && shown === 'ready' && grid && (
        <ul className="big-map__legend" aria-label="Legend">
          <li>
            <span className="big-map__legend-dim" aria-hidden="true" />
            Players don’t see
          </li>
          {legendSecret && (
            <li>
              <b className="big-map__legend-secret">S</b> Secret, not found
            </li>
          )}
        </ul>
      )}
      {!emptyWords && shown === 'ready' && (
        <div className="map-popup__foot big-map__foot">
          <div className="big-map__words">
            {foot && (
              <p className={`big-map__feet${foot.past ? ' big-map__feet--past' : ''}`} role="status">
                {foot.past ? <WarningLine>{foot.words}</WarningLine> : foot.words}
              </p>
            )}
            {notes.map((note) => (
              <p key={note} className="big-map__note">
                {note}
              </p>
            ))}
          </div>
          {footSlot && <div className="big-map__slot">{footSlot}</div>}
          <MapZoom map={map} />
        </div>
      )}
    </Dialog>
  );
}

export { BigMapKey, KeyButton, LevelButtons, TakeStairs } from './DungeonMapHead.tsx';
