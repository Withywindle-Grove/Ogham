// The map tile of a level that the app draws (crosshatch-maps CM4; frame 98-4, approved 2026-12-22; #1864): the part of the
// level round the group's marker, as the GM's map draws it, at about 24 pixels a square. In a numbered room the marker
// holds the room's number. With no marker it is the part round the page's place, or else the whole level, with no numbers where
// they would cover the rooms. A player's tile (98-5, #1865) is the same part of what their group was sent, on the players'
// ground. Pure; the GM's reads are src/app/useDrawnTile.ts's, a player's src/app/usePlayersDrawing.ts's.
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { DrawnTileLevel } from '../modules/expedition/drawnViews.ts';
import { inRoom } from '../modules/expedition/levelMap.ts';
import type { Point } from '../modules/expedition/mapView.ts';
import { CrosshatchMap } from './CrosshatchMap.tsx';
import { DoorGap, DoorMark } from './DoorMark.tsx';
import { lookOf, middleOf } from './DungeonMapFrame.tsx';
import { StepIcon } from './icons.tsx';
import { featureMarks, numberSpot, TILE_DISC, TILE_NUMBERS_FROM, TILE_WORDS, tilePart, type Mark } from './mapMarks.ts';
import './MapParts.css';
import './GmDungeonMap.css';
import './DrawnLevel.css';

const Drawn = memo(CrosshatchMap);

export function DrawnTile({ level, onOpen, label: section = 'The map', opens = 'show the map whole' }: { level: DrawnTileLevel; onOpen: () => void; /** The part's name, and what a tap does, as `MapTile`'s. */ label?: string; opens?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize((was) => (was.width === el.clientWidth && was.height === el.clientHeight ? was : { width: el.clientWidth, height: el.clientHeight }));
    measure();
    const watch = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    watch?.observe(el);
    return () => watch?.disconnect();
  }, []);
  const { map, rooms, doors, markers, group } = level;
  const part = useMemo(() => (size.width > 0 && size.height > 0 ? tilePart(level, size) : null), [level, size]);
  const box = useMemo(() => part && ([part.x0, part.y0, part.x1, part.y1] as const), [part]);
  const at = (p: Point): Point => ({ x: (p.x - (part?.x0 ?? 0)) * (part?.square ?? 1), y: (p.y - (part?.y0 ?? 0)) * (part?.square ?? 1) });
  const kept: Mark[] = part ? [...featureMarks(map.drawing.features, at, part.square), ...markers.map((marker) => ({ at: at(middleOf(marker.at)), r: 16 }))] : [];
  const own = markers.find((marker) => marker.group === group);
  const ownRoom = own ? inRoom({ rooms: [...rooms] }, middleOf(own.at)) : null;
  const label = `${level.name}, the map`;
  return (
    <section className="map-tile" aria-label={section}>
      <button ref={ref} type="button" className={`tile-surface map-tile__open drawn-tile drawn-tile--${map.viewer.kind}`} aria-label={`${label}: ${opens}`} onClick={onOpen}>
        {part && box && (
          <>
            <Drawn drawing={map.drawing} viewer={map.viewer} box={box} square={part.square} label={label} />
            <svg className="gm-map__marks" aria-hidden="true" focusable="false">
              <g transform={`translate(${-part.x0 * part.square} ${-part.y0 * part.square})`}>
                {doors.doors.map((door, i) => (['open', 'broken'].includes(lookOf(doors, i)) ? <DoorGap key={i} line={door.line} unseen={door.unseen} pixels={part.square} squarePx={part.square} /> : null))}
                {doors.doors.map((door, i) => (
                  <DoorMark key={i} line={door.line} look={lookOf(doors, i)} columns={map.width} pixels={part.square} squarePx={part.square} />
                ))}
              </g>
              {part.square >= TILE_NUMBERS_FROM && rooms.map((room) => {
                if (room.key === ownRoom) return null;
                const spot = numberSpot(room, kept, TILE_DISC, at);
                return spot ? (
                  <g key={room.key} className="gm-map__room">
                    <circle cx={spot.x} cy={spot.y} r={Math.max(TILE_DISC, room.key.length * TILE_WORDS * 0.36)} />
                    <text x={spot.x} y={spot.y} fontSize={TILE_WORDS} textAnchor="middle" dominantBaseline="central">
                      {room.key}
                    </text>
                  </g>
                ) : null;
              })}
            </svg>
            {markers.map((marker) => {
              const { x, y } = at(middleOf(marker.at));
              return (
                <span key={marker.group} className={`gm-map__marker${marker.group === group ? ' gm-map__marker--own' : ''}`} style={{ insetInlineStart: x, insetBlockStart: y }}>
                  {marker.group === group && ownRoom ? ownRoom : <StepIcon name="travel" size={16} />}
                  {marker.group > 1 && <b className="big-map__marker-number">{marker.group}</b>}
                </span>
              );
            })}
          </>
        )}
      </button>
    </section>
  );
}
