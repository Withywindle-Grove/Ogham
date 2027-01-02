// The players' map of a dungeon level, whole (spec scene-build, SB23; page 97, 97-P31 to P34, approved 2026-12-22; the
// phone's 97-Q14 to Q16 by Claude; #959, #1794). Pure; the wiring is src/app/PlayersDungeonMap.tsx. The GM's is
// GmDungeonMap.tsx, whose frame, lines and foot it shares.
//   * One line of levels and the ✕, no title; under it the level's picture with what players see of it: no key, no
//     number, no name, and no door says more than open or shut.
//   * A drag from the group's marker draws a line to suggest. It never says that the line stopped, or at what (hard rule
//     5): what may stop it is playersLine.ts's.
//   * There is a foot only while there is a line, and it comes when the finger lets go: the map would move under it.
import { useRef, type ReactNode } from 'react';
import { BIG_MAP_WORDS } from '../modules/expedition/bigMapWords.ts';
import type { Square } from '../modules/expedition/dungeonMaps.ts';
import type { DrawnLine, LineLevel } from '../modules/expedition/planLine.ts';
import { PLAYERS_LINE_WORDS } from '../modules/expedition/playersLine.ts';
import { Dialog } from './Dialog.tsx';
import { MapGround, middleOf, screenAt, useMapFrame, type MapGrid, type MapMarker } from './DungeonMapFrame.tsx';
import { LevelTabs } from './LevelTabs.tsx';
import { LineOwner, MarkerDisc, TurnLine, TurnRings } from './MapLines.tsx';
import { ringSize, wordSize } from './mapMarks.ts';
import { FAILED_NOTE, MapWait, MapZoom, type MapSource } from './MapParts.tsx';
import { useMarkerDrag } from './useMarkerDrag.tsx';
import './GmDungeonMap.css';

/** The line on the map: the reader's own under their finger, or one that somebody suggested. */
export interface PlayersLine {
  /** The marker's square first. */
  squares: readonly Square[];
  /** How many squares of it, after the marker's, a turn takes. */
  now: number;
  /** Whose it is, once it is sent; null while the reader draws it. */
  letter: string | null;
}

export function BigMap({
  levels,
  onLevel,
  source,
  grid,
  level,
  markers,
  group,
  line,
  onLine,
  foot = null,
  onClose,
  onRetry,
  preview = false,
}: {
  levels: readonly { name: string; current: boolean }[];
  onLevel: (index: number) => void;
  source: MapSource;
  grid: MapGrid;
  /** The level as a finger's line meets it; null: nothing is drawn here. */
  level: LineLevel | null;
  markers: readonly MapMarker[];
  /** The page's group: its marker alone draws. */
  group: number;
  line: PlayersLine | null;
  /** The line under the finger, and once more when it lets go (`done`); null: the drag was taken back. */
  onLine?: (line: DrawnLine | null, done: boolean) => void;
  /** The line's words and its buttons. */
  foot?: { words: string; acts: ReactNode } | null;
  onClose: () => void;
  onRetry?: () => void;
  preview?: boolean;
}) {
  const zoomRef = useRef<HTMLDivElement>(null);
  const frame = useMapFrame({ source, onRetry, preview, below: zoomRef });
  const { map, frameRef, shown, retry } = frame;
  const own = markers.filter((m) => m.group === group);
  const { handlers } = useMarkerDrag({ frame, grid, level, markers: own, onLine: (_, drawn, done) => onLine?.(drawn, done), tapAnyZoom: false });
  const ready = shown === 'ready' && map.picture.width > 0;
  const screen = (square: Square) => screenAt(middleOf(square), map.view, grid.pixels);
  const squarePx = grid.pixels * map.view.scale;
  const points = (line?.squares ?? []).map(screen);
  const now = Math.min(line?.now ?? 0, points.length - 1);
  const suggested = line?.letter != null;

  return (
    <Dialog label={BIG_MAP_WORDS.sheet} picture preview={preview} onClose={onClose} firstRow={<LevelTabs levels={levels} onLevel={onLevel} />}>
      <div className="gm-map gm-map--players">
        <div className="gm-map__scroll">
          <div className="map-popup__stage gm-map__stage">
            {shown === 'failed' ? (
              <MapWait load="failed" onRetry={retry} failedNote={FAILED_NOTE} />
            ) : (
              <>
                <div ref={frameRef} className={`map-picture big-map__frame gm-map__frame${source.drawn ? ' gm-map__frame--drawn gm-map__frame--players' : ''}${map.fitted ? ' map-picture--fitted' : ''}`} {...handlers}>
                  <MapGround source={source} frame={frame} grid={grid} />
                  {ready && points.length > 1 && (
                    <svg className="gm-map__marks" aria-hidden="true" focusable="false">
                      <TurnLine points={points} now={now} suggested={suggested} />
                      <TurnRings points={points} now={now} r={ringSize(squarePx)} end={!suggested} here={!(suggested && now === points.length - 1)} suggested={suggested} />
                      {line?.letter != null && <LineOwner at={points.at(-1)} letter={line.letter} words={wordSize(squarePx)} />}
                    </svg>
                  )}
                  {ready && markers.map((m) => <MarkerDisc key={m.group} marker={m} at={screen(m.at)} own={m.group === group} drags={level && m.group === group ? PLAYERS_LINE_WORDS.drags : undefined} />)}
                </div>
                {shown === 'loading' && <MapWait load="loading" onRetry={retry} failedNote={FAILED_NOTE} />}
                {shown === 'ready' && (
                  <div ref={zoomRef} className="map-popup__over gm-map__zoom">
                    <MapZoom map={map} />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        {/* Said by a screen reader as it changes: it stands here before there is a foot. */}
        <p className="visually-hidden" role="status">
          {foot?.words}
        </p>
        {foot && (
          <div className="gm-map__foot">
            <div className="gm-map__words">
              <p className="gm-map__feet" aria-hidden="true">
                {foot.words}
              </p>
            </div>
            <div className="gm-map__acts">{foot.acts}</div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
