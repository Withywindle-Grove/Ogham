// The players' map of a dungeon level, whole (dungeon-maps DM6; frame 82-6 of december/82, approved 17 Dec 2026; #959):
// the dungeon's levels as buttons, the level's picture with what players see of it, their markers, and where they are.
// Nothing in it moves but the picture. Pure; the wiring is src/app/PlayersDungeonMap.tsx. The GM's is GmDungeonMap.tsx.
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { TAP_MAX_DISTANCE, type Point } from '../modules/expedition/mapView.ts';
import { Dialog } from './Dialog.tsx';
import { MapGround, markerName, middleOf, screenAt, useMapFrame, type MapGrid, type MapMarker } from './DungeonMapFrame.tsx';
import { StepIcon } from './icons.tsx';
import { FAILED_NOTE, MapWait, MapZoom, type MapSource } from './MapParts.tsx';

export function BigMap({
  level,
  levels,
  onLevel,
  source,
  grid,
  markers,
  group,
  foot,
  onClose,
  onRetry,
  preview = false,
}: {
  level: string;
  levels: readonly { name: string; current: boolean }[];
  onLevel: (index: number) => void;
  source: MapSource;
  grid: MapGrid;
  markers: readonly MapMarker[];
  /** The reader's own group: its marker stands out. */
  group: number;
  /** Where the group is (82-6). */
  foot: string | null;
  onClose: () => void;
  onRetry?: () => void;
  preview?: boolean;
}) {
  const frame = useMapFrame({ source, onRetry, preview });
  const { map, latest, frameRef, shown, retry, local } = frame;
  const gesture = useRef<{ start: Point; from: typeof map.view; moved: boolean; pointer: number } | null>(null);
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (shown !== 'ready' || gesture.current || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    gesture.current = { start: local(event), from: latest.current.view, moved: false, pointer: event.pointerId };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.pointer !== event.pointerId) return;
    const at = local(event);
    const [dx, dy] = [at.x - g.start.x, at.y - g.start.y];
    if (!g.moved && Math.hypot(dx, dy) <= TAP_MAX_DISTANCE) return;
    g.moved = true;
    latest.current.moveBy(dx, dy, g.from);
  };
  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (gesture.current?.pointer === event.pointerId) gesture.current = null;
  };

  return (
    <Dialog label={level} picture preview={preview} onClose={onClose}>
      <div className="big-map__head">
        <div className="big-map__levels" role="group" aria-label="Levels">
          {levels.map((l, i) => (
            <button key={`${i}:${l.name}`} type="button" className="button-secondary big-map__level" aria-pressed={l.current} onClick={() => onLevel(i)}>
              {l.name}
            </button>
          ))}
        </div>
      </div>
      <div className="map-popup__body">
        <div className="map-popup__stage">
          {shown === 'failed' ? (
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
                <MapGround source={source} frame={frame} grid={grid} />
                {shown === 'ready' &&
                  markers.map((m) => {
                    const at = screenAt(middleOf(m.at), map.view, grid.pixels);
                    return (
                      <span key={m.group} data-group={m.group} role="img" aria-label={markerName(m.group)} className={`big-map__marker${m.group === group ? ' big-map__marker--own' : ''}`} style={{ insetInlineStart: at.x, insetBlockStart: at.y }}>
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
      {shown === 'ready' && (
        <div className="map-popup__foot big-map__foot">
          <div className="big-map__words">
            {foot && (
              <p className="big-map__feet" role="status">
                {foot}
              </p>
            )}
          </div>
          <MapZoom map={map} />
        </div>
      )}
    </Dialog>
  );
}
