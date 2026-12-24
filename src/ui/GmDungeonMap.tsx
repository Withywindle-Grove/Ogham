// The GM's map of a dungeon level (spec scene-build, SB20 and SB22; page 97, 97-G60 to G64, G100, G103, 97-H21 to H25,
// H50, H52, approved 2026-12-22; the phone by Claude; #1792). Pure; the wiring is src/app/DungeonMap.tsx.
//   * One line of levels, the level's eye and the ✕, no title. The map, the key with an eye a room, the switches the
//     caller gives; at the foot the feet, Clear and Next turn. On a phone the map and the key scroll between the two.
//   * What a finger on the map does is useMarkerDrag.tsx's: a drag from a marker draws its plan, a held one puts it down.
//   * Numbers, the S, circles, markers and lines keep one size on the screen at any zoom. A marker's tap area is 44 px;
//     where two meet, the nearer one wins.
//   * The caller's line is a guide: the warning colour, and the caller's circle at its end.
//   * A door takes a tap (or the keyboard, by a button of its own) and has a ring while its pop-up is open; the picture
//     moves up in its frame where the pop-up would stand over it (97-G63, 97-H24; #1793).
//   * Where a plan ends on a stair, a small group at the stair picks the level it leads to.
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { LevelNow } from '../modules/expedition/doorsStanding.ts';
import { doorBox } from '../modules/expedition/doorShape.ts';
import type { Square } from '../modules/expedition/dungeonMaps.ts';
import type { LevelRoom } from '../modules/expedition/levelMap.ts';
import type { Point } from '../modules/expedition/mapView.ts';
import type { DrawnLine } from '../modules/expedition/planLine.ts';
import { BIG_MAP_WORDS } from '../modules/expedition/bigMapWords.ts';
import { ButtonGroup } from './ButtonGroup.tsx';
import { Dialog } from './Dialog.tsx';
import { lookOf, MapGround, markerName, middleOf, screenAt, useMapFrame, type MapGrid, type MapMarker } from './DungeonMapFrame.tsx';
import { Icon, StepIcon } from './icons.tsx';
import { LevelTabs } from './LevelTabs.tsx';
import { beside, calloutSpot, discSize, numberSpot, wordSize, type Mark } from './mapMarks.ts';
import { DoorButtons, DoorRing, RING_REACH, useLift, type MapDoors } from './MapDoors.tsx';
import { FAILED_NOTE, MapWait, MapZoom, type MapSource } from './MapParts.tsx';
import { EyeToggle } from './parts.tsx';
import { PlaceRow, PlaceRows } from './PlaceRows.tsx';
import { useMarkerDrag } from './useMarkerDrag.tsx';
import './GmDungeonMap.css';

/** An eye: what is shown to the players, by a tap. */
export interface MapEye {
  label: string;
  shown: boolean;
  /** Its row's class, with the glow just after a tap. */
  className?: string;
  onTap: (button: Element | null) => void;
}

/** A group's plan as it is drawn. */
export interface DrawnPlan {
  group: number;
  /** The marker's square first. */
  squares: readonly Square[];
  /** How many squares of it, after the marker's, this turn takes. */
  now: number;
  /** It ends on a stair: the stair's square is outlined in place of the ring. */
  stair: boolean;
}

/** The caller's line: its squares, and the letter in the circle at its end. */
export interface GuideLine {
  squares: readonly Square[];
  letter: string;
}

export interface StairGroup {
  at: Square;
  ways: readonly { level: string; direction: 'up' | 'down'; chosen: boolean; onPick: (button: Element) => void }[];
}

export interface GmMapGrid extends MapGrid {
  rooms: readonly Pick<LevelRoom, 'key' | 'squares'>[];
}

function EyeButton({ eye }: { eye: MapEye }) {
  const ref = useRef<HTMLSpanElement>(null);
  return (
    <span ref={ref} className={eye.className ?? 'gm-map__eye'}>
      <EyeToggle label={eye.label} shown={eye.shown} onChange={() => eye.onTap(ref.current?.querySelector('button') ?? null)} />
    </span>
  );
}

const pointsOf = (points: readonly Point[]) => points.map((p) => `${p.x},${p.y}`).join(' ');

/** A line with the light edge that parts it from any ground. */
function EdgedLine({ points, className }: { points: readonly Point[]; className: string }) {
  if (points.length < 2) return null;
  return (
    <g className={`gm-map__line ${className}`}>
      <polyline className="gm-map__line-edge" points={pointsOf(points)} />
      <polyline className="gm-map__line-ink" points={pointsOf(points)} />
    </g>
  );
}

export function GmDungeonMap({
  levels,
  onLevel,
  levelEye,
  source,
  emptyWords,
  grid,
  level,
  markers,
  group,
  plans = [],
  guides = [],
  stair = null,
  onLine,
  onPlace,
  onTap,
  doors: taps = null,
  tapAnyZoom = false,
  keyRows,
  switches,
  foot,
  notes = [],
  onClear,
  nextLabel = BIG_MAP_WORDS.nextTurn,
  onNext,
  onClose,
  onRetry,
  preview = false,
}: {
  levels: readonly { name: string; current: boolean }[];
  onLevel: (index: number) => void;
  /** Null: the level keeps no map to show. */
  levelEye: MapEye | null;
  source: MapSource;
  /** In the map's place, one line: the level keeps no grid yet. */
  emptyWords?: string;
  grid: GmMapGrid | null;
  /** The level as the finger's line meets it; null: nothing is drawn (the Players' view). */
  level: LevelNow | null;
  markers: readonly MapMarker[];
  /** The page's group. */
  group: number;
  plans?: readonly DrawnPlan[];
  guides?: readonly GuideLine[];
  stair?: StairGroup | null;
  /** The line under the finger, and once more when it lets go (`done`); null: the drag was taken back. */
  onLine?: (group: number, line: DrawnLine | null, done: boolean) => void;
  onPlace?: (group: number, to: Square) => void;
  onTap?: (to: Square) => void;
  /** Null: the doors take no tap (the Players' view). */
  doors?: MapDoors | null;
  /** A tap goes to `onTap` at Fit too (the group has no marker here to drag). */
  tapAnyZoom?: boolean;
  keyRows: readonly { number: string | null; name: string; eye: MapEye | null }[];
  /** Players' view and Familiar ground, at the foot of the key's column. */
  switches?: ReactNode;
  foot: string | null;
  /** Quiet lines under it. */
  notes?: readonly string[];
  /** Absent: there is nothing to clear, and no button. */
  onClear?: () => void;
  nextLabel?: string;
  onNext: (button: Element) => void;
  onClose: () => void;
  onRetry?: () => void;
  preview?: boolean;
}) {
  const zoomRef = useRef<HTMLDivElement>(null);
  const frame = useMapFrame({ source, onRetry, preview, below: zoomRef });
  const { map, frameRef, shown, retry } = frame;
  const { picture } = map;
  const px = grid?.pixels ?? 1;
  const squarePx = px * map.view.scale;

  // The tapped door, clear of its pop-up: nothing under it takes a tap meanwhile, so only what is drawn moves.
  const doorBoxes = (grid?.doors ?? []).map((door, i) => doorBox(door.line, lookOf(grid!, i), grid!.width));
  const pickedBox = taps?.picked == null ? null : (doorBoxes[taps.picked] ?? null);
  const lift = useLift({ frameRef, foot: pickedBox && map.view.y + pickedBox.y1 * squarePx + RING_REACH, popUpTop: taps?.popUpTop ?? null });
  const view = { ...map.view, y: map.view.y - lift };

  const doorButtons = useRef(new Map<number, HTMLButtonElement>());
  const onDoor = (door: number) => {
    // Its button has the focus, so that the pop-up gives it back there.
    doorButtons.current.get(door)?.focus({ preventScroll: true });
    taps?.doors[door]?.pick();
  };
  const { carried, handlers } = useMarkerDrag({ frame, grid, level, markers, onLine, onPlace, onTap, onDoor: taps ? onDoor : undefined, tapAnyZoom });

  // What stands over the picture at one size.
  const screen = (p: Point) => screenAt(p, view, px);
  const line = (squares: readonly Square[]) => squares.map((s) => screen(middleOf(s)));
  const words = wordSize(squarePx);
  const disc = discSize(words);
  const ring = Math.max(5, Math.min(9, squarePx * 0.32));
  const drawn = plans.map((plan) => ({ ...plan, points: line(plan.squares), now: Math.min(plan.now, plan.squares.length - 1) }));
  // A guide runs beside the plan, so that both show where they share their squares.
  const led = guides.map((guide) => ({ ...guide, points: beside(line(guide.squares), drawn.length > 0 ? -5 : 0) }));
  const stretches = (points: readonly Point[]): Mark[] => points.slice(1).map((to, i) => ({ from: points[i]!, to, r: 4 }));
  // The S of a secret door: over it, or beside one that stands upright.
  const secrets = [...(grid?.unfound ?? [])].flatMap((i) => {
    const box = doorBoxes[i];
    if (!box) return [];
    const [from, to] = [screen({ x: box.x0, y: box.y0 }), screen({ x: box.x1, y: box.y1 })];
    const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    return [box.x1 - box.x0 >= box.y1 - box.y0 ? { i, x: middle.x, y: from.y - words * 0.25 } : { i, x: to.x + words * 0.55, y: middle.y + words * 0.35 }];
  });
  const marks: Mark[] = [
    ...secrets.map(({ x, y }) => ({ at: { x, y: y - words * 0.35 }, r: words * 0.45 })),
    ...markers.map((m) => ({ at: screen(middleOf(carried?.group === m.group ? carried.to : m.at)), r: 20 })),
    ...drawn.flatMap(({ points }) => [...stretches(points), ...(points.length > 1 ? [{ at: points[points.length - 1]!, r: ring + 2 }] : [])]),
    ...led.flatMap(({ points }) => [...stretches(points), ...(points.length > 0 ? [{ at: points[points.length - 1]!, r: disc + 2 }] : [])]),
  ];
  const stairAt = stair ? screen(middleOf(stair.at)) : null;
  const ready = shown === 'ready' && !!grid && picture.width > 0;

  const wait = emptyWords ? (
    <p className="gm-map__empty">{emptyWords}</p>
  ) : shown === 'failed' ? (
    <MapWait load="failed" onRetry={retry} failedNote={FAILED_NOTE} />
  ) : null;

  return (
    <Dialog label={BIG_MAP_WORDS.sheet} picture preview={preview} onClose={onClose} firstRow={<LevelTabs levels={levels} onLevel={onLevel} />} headAction={levelEye ? <EyeButton eye={levelEye} /> : undefined}>
      <div className="gm-map">
        <div className="gm-map__scroll" onScroll={(event) => event.currentTarget === event.target && event.currentTarget.parentElement?.toggleAttribute('data-scrolled', event.currentTarget.scrollTop > 0)}>
          <div className="map-popup__stage gm-map__stage">
            {wait ?? (
              <>
                <div
                  ref={frameRef}
                  className={`map-picture big-map__frame gm-map__frame${map.fitted ? ' map-picture--fitted' : ''}`}
                  {...handlers}
                >
                  <MapGround source={source} frame={lift > 0 ? { ...frame, map: { ...map, view } } : frame} grid={grid} />
                  {ready && (
                    <svg className="gm-map__marks" aria-hidden="true" focusable="false">
                      {stairAt && stair && (
                        <rect className="gm-map__stair" x={stairAt.x - squarePx / 2} y={stairAt.y - squarePx / 2} width={squarePx} height={squarePx} rx={3} />
                      )}
                      {led.map(({ points }, i) => (
                        <EdgedLine key={i} points={points} className="gm-map__line--guide" />
                      ))}
                      {drawn.map(({ group: g, points, now }) => (
                        <g key={g}>
                          <EdgedLine points={points.slice(now)} className="gm-map__line--rest" />
                          <EdgedLine points={points.slice(0, now + 1)} className="gm-map__line--now" />
                        </g>
                      ))}
                      {secrets.map(({ i, x, y }) => (
                        <text key={i} className="gm-map__secret" x={x} y={y} fontSize={words} textAnchor="middle">
                          S
                        </text>
                      ))}
                      {grid.rooms.map((room) => {
                        const at = numberSpot(room, marks, disc, screen);
                        return at ? (
                          <g key={room.key} className="gm-map__room">
                            <circle cx={at.x} cy={at.y} r={Math.max(disc, room.key.length * words * 0.36)} />
                            <text x={at.x} y={at.y} fontSize={words} textAnchor="middle" dominantBaseline="central">
                              {room.key}
                            </text>
                          </g>
                        ) : null;
                      })}
                      {drawn.map(({ group: g, points, now, stair: onStair }) => {
                        const last = points.length - 1;
                        return (
                          <g key={g}>
                            {last > now && !onStair && <circle className="gm-map__ring gm-map__ring--rest" cx={points[last]!.x} cy={points[last]!.y} r={ring} />}
                            {now > 0 && !(onStair && now === last) && <circle className="gm-map__ring" cx={points[now]!.x} cy={points[now]!.y} r={ring} />}
                          </g>
                        );
                      })}
                      {led.map(({ points, letter }, i) => {
                        const at = points[points.length - 1];
                        return at ? (
                          <g key={i} className="gm-map__caller">
                            <circle cx={at.x} cy={at.y} r={disc} />
                            <text x={at.x} y={at.y} fontSize={14} textAnchor="middle" dominantBaseline="central">
                              {letter}
                            </text>
                          </g>
                        ) : null;
                      })}
                      {pickedBox && <DoorRing from={screen({ x: pickedBox.x0, y: pickedBox.y0 })} to={screen({ x: pickedBox.x1, y: pickedBox.y1 })} />}
                    </svg>
                  )}
                  {ready && taps && <DoorButtons taps={taps} boxes={doorBoxes} screen={screen} frame={map.frame} buttons={doorButtons} />}
                  {ready &&
                    markers.map((m) => {
                      const up = carried?.group === m.group;
                      const at = screen(middleOf(up ? carried.to : m.at));
                      return (
                        <span
                          key={m.group}
                          data-group={m.group}
                          role="img"
                          aria-label={level ? `${markerName(m.group)}: drag it to draw a plan` : markerName(m.group)}
                          className={`gm-map__marker${m.group === group ? ' gm-map__marker--own' : ''}${up ? ' gm-map__marker--up' : ''}`}
                          style={{ insetInlineStart: at.x, insetBlockStart: at.y }}
                        >
                          <StepIcon name="travel" size={20} />
                          {m.group > 1 && <b className="big-map__marker-number">{m.group}</b>}
                        </span>
                      );
                    })}
                </div>
                {shown === 'loading' && <MapWait load="loading" onRetry={retry} failedNote={FAILED_NOTE} />}
                {ready && stair && stairAt && <StairPick stair={stair} at={stairAt} half={squarePx / 2} frame={map.frame} frameRef={frameRef} zoomRef={zoomRef} />}
                {shown === 'ready' && (
                  <div ref={zoomRef} className="map-popup__over gm-map__zoom">
                    <MapZoom map={map} />
                  </div>
                )}
              </>
            )}
          </div>
          <div className="gm-map__side">
            {/* Focusable, so the keyboard can scroll a long key (axe's scrollable-region-focusable). */}
            <section className="map-key gm-map__key" aria-label="Key" tabIndex={0}>
              <PlaceRows>
                {keyRows.map((row, at) => (
                  <PlaceRow key={`${row.number}:${at}`} number={row.number} name={row.name} end={row.eye ? <EyeButton eye={row.eye} /> : undefined} />
                ))}
              </PlaceRows>
            </section>
            {switches && <div className="gm-map__switches">{switches}</div>}
          </div>
        </div>
        <div className="gm-map__foot">
          <div className="gm-map__words">
            {foot && (
              <p className="gm-map__feet" role="status">
                {foot}
              </p>
            )}
            {notes.map((note) => (
              <p key={note} className="gm-map__note">
                {note}
              </p>
            ))}
          </div>
          <div className="gm-map__acts">
            {onClear && (
              <button type="button" className="button-secondary" onClick={onClear}>
                <Icon name="delete" size={24} />
                {BIG_MAP_WORDS.clear}
              </button>
            )}
            <button type="button" className="button-primary gm-map__next" onClick={(event) => onNext(event.currentTarget)}>
              <Icon name="hourglass" size={24} />
              {nextLabel}
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

/** The stair's levels, in a small group that points at the stair (97-G64, 97-H25). */
function StairPick({ stair, at, half, frame, frameRef, zoomRef }: { stair: StairGroup; at: Point; half: number; frame: { width: number; height: number }; frameRef: RefObject<HTMLDivElement | null>; zoomRef: RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [sizes, setSizes] = useState({ width: 0, height: 0, tall: 0, zoomWidth: 0, zoomHeight: 0 });
  // Measured after each draw; equal sizes keep the state, so it settles.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  useLayoutEffect(() => {
    const [el, zoom] = [ref.current, zoomRef.current];
    if (!el) return;
    const next = { width: el.offsetWidth, height: el.offsetHeight, tall: frameRef.current?.clientHeight ?? 0, zoomWidth: zoom?.offsetWidth ?? 0, zoomHeight: zoom?.offsetHeight ?? 0 };
    setSizes((was) => (Object.entries(next).every(([key, value]) => was[key as keyof typeof next] === value) ? was : next));
  });
  // A stair out of the frame has nothing to point from.
  if (at.x < 0 || at.y < 0 || at.x > frame.width || at.y > (sizes.tall || frame.height)) return null;
  const spot = calloutSpot({ stair: at, half, size: sizes, frame: { width: frame.width, height: sizes.tall || frame.height }, zoom: { width: sizes.zoomWidth, height: sizes.zoomHeight } });
  return (
    <div ref={ref} className={`gm-map__ways gm-map__ways--${spot.side}`} role="group" aria-label="Ways from here" style={{ insetInlineStart: spot.x, insetBlockStart: spot.y, ['--ways-arrow' as string]: `${spot.arrow}px` }}>
      <ButtonGroup variant="tabs">
        {stair.ways.map((way, i) => (
          <button key={`${i}:${way.level}`} type="button" className="button-secondary" aria-pressed={way.chosen} aria-label={`${way.direction === 'up' ? 'Up' : 'Down'} to ${way.level}`} onClick={(event) => way.onPick(event.currentTarget)}>
            <Icon name={way.direction === 'up' ? 'chevron-up' : 'chevron-down'} size={20} />
            {way.level}
          </button>
        ))}
      </ButtonGroup>
    </div>
  );
}
