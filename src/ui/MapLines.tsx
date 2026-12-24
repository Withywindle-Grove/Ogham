// The lines and markers on the maps of a dungeon level: the GM's (GmDungeonMap.tsx) and the players'
// (DungeonMapParts.tsx). Spec scene-build, SB20 and SB23; page 97, 97-G60, 97-G61, 97-P32 to P34. They keep one size on the
// screen at any zoom, and each line has a light edge that parts it from any ground. A plan has the accent; a line that
// somebody suggests has the warning colour, and their letter in the circle at its end.
import type { Point } from '../modules/expedition/mapView.ts';
import { markerName, type MapMarker } from './DungeonMapFrame.tsx';
import { StepIcon } from './icons.tsx';
import { discSize } from './mapMarks.ts';

const pointsOf = (points: readonly Point[]) => points.map((p) => `${p.x},${p.y}`).join(' ');

/** A line with the light edge that parts it from any ground. */
export function EdgedLine({ points, className }: { points: readonly Point[]; className: string }) {
  if (points.length < 2) return null;
  return (
    <g className={`gm-map__line ${className}`}>
      <polyline className="gm-map__line-edge" points={pointsOf(points)} />
      <polyline className="gm-map__line-ink" points={pointsOf(points)} />
    </g>
  );
}

/** A line in its two parts: what this turn takes, `now` squares after the first, and the grey rest. */
export function TurnLine({ points, now, suggested = false }: { points: readonly Point[]; now: number; suggested?: boolean }) {
  return (
    <>
      <EdgedLine points={points.slice(now)} className="gm-map__line--rest" />
      <EdgedLine points={points.slice(0, now + 1)} className={suggested ? 'gm-map__line--guide' : 'gm-map__line--now'} />
    </>
  );
}

/** The ring where this turn ends, and the grey one at the line's end when that is further on. */
export function TurnRings({ points, now, r, end = true, here = true, suggested = false }: { points: readonly Point[]; now: number; r: number; end?: boolean; here?: boolean; suggested?: boolean }) {
  const last = points.length - 1;
  return (
    <>
      {end && last > now && <circle className="gm-map__ring gm-map__ring--rest" cx={points[last]!.x} cy={points[last]!.y} r={r} />}
      {here && now > 0 && <circle className={`gm-map__ring${suggested ? ' gm-map__ring--suggested' : ''}`} cx={points[now]!.x} cy={points[now]!.y} r={r} />}
    </>
  );
}

/** Whose line it is: their letter in a circle at its end, as large as the map's other words (`words`, mapMarks.ts). */
export function LineOwner({ at, letter, words }: { at: Point | undefined; letter: string; words: number }) {
  if (!at) return null;
  return (
    <g className="gm-map__caller">
      <circle cx={at.x} cy={at.y} r={discSize(words)} />
      <text x={at.x} y={at.y} fontSize={words} textAnchor="middle" dominantBaseline="central">
        {letter}
      </text>
    </g>
  );
}

/** A group's marker at a point of the frame. `drags`: what a drag of it does, for its spoken name. */
export function MarkerDisc({ marker, at, own, up = false, drags }: { marker: MapMarker; at: Point; own: boolean; up?: boolean; drags?: string | undefined }) {
  const name = markerName(marker.group);
  return (
    <span
      data-group={marker.group}
      role="img"
      aria-label={drags ? `${name}: ${drags}` : name}
      className={`gm-map__marker${own ? ' gm-map__marker--own' : ''}${up ? ' gm-map__marker--up' : ''}`}
      style={{ insetInlineStart: at.x, insetBlockStart: at.y }}
    >
      <StepIcon name="travel" size={20} />
      {marker.group > 1 && <b className="big-map__marker-number">{marker.group}</b>}
    </span>
  );
}
