// The GM's big map's head and its small pop-ups (dungeon-maps DM9, DM7; frames 82-2, 82-2 K and 82-5 of december/82,
// redrawn and approved 17 Dec 2026; #957, #960): the levels as buttons, Key and the key's pop-up, and Take the stairs?.
// Pure parts; BigMap (DungeonMapParts.tsx) draws the levels, src/app/DungeonMap.tsx and DungeonMapWays.tsx the rest.
import { BIG_MAP_WORDS } from '../modules/expedition/bigMap.ts';
import type { MapKeyRow } from '../modules/expedition/mapKey.ts';
import { ButtonGroup } from './ButtonGroup.tsx';
import { Dialog } from './Dialog.tsx';
import { Icon } from './icons.tsx';
import { MapKey } from './MapParts.tsx';
import './DungeonMapParts.css';

/** The levels as buttons: the one shown pressed; a long name wraps its button, never cut (82-12). */
export function LevelButtons({ levels, onLevel }: { levels: readonly { name: string; current: boolean }[]; onLevel: (index: number) => void }) {
  return (
    <div className="big-map__levels" role="group" aria-label="Levels">
      {levels.map((level, i) => (
        <button key={`${i}:${level.name}`} type="button" className="button-secondary big-map__level" aria-pressed={level.current} onClick={() => onLevel(i)}>
          {level.name}
        </button>
      ))}
    </div>
  );
}

/** Key (82-2 K): the map's key as a pop-up of its own, the level's name over "Key". */
export function BigMapKey({ level, rows, onClose }: { level: string; rows: readonly MapKeyRow[]; onClose: () => void }) {
  return (
    <Dialog label="Key" over={level} onClose={onClose}>
      <div className="big-map__key">
        <MapKey rows={rows} />
      </div>
    </Dialog>
  );
}

/** The Key button (82-2): the key icon at the left of its word. */
export function KeyButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" className="button-secondary big-map__tool" onClick={onOpen}>
      <Icon name="key" size={20} />
      Key
    </button>
  );
}

/** Take the stairs? (DM7; 82-5): over the room or level the marker stands in, one button a way, up or down. */
export function TakeStairs({
  over,
  ways,
  onTake,
  onClose,
  preview = false,
}: {
  over: string;
  ways: readonly { direction: 'up' | 'down'; level: string }[];
  onTake: (index: number) => void;
  onClose: () => void;
  preview?: boolean;
}) {
  return (
    <Dialog label={BIG_MAP_WORDS.stairsTitle} over={over} preview={preview} onClose={onClose}>
      <div className="dialog__actions">
        <ButtonGroup>
          {ways.map((way, i) => (
            <button key={`${i}:${way.level}`} type="button" className="button-secondary" onClick={() => onTake(i)}>
              <Icon name={way.direction === 'up' ? 'chevron-up' : 'chevron-down'} size={20} />
              {BIG_MAP_WORDS.way(way.direction, way.level)}
            </button>
          ))}
        </ButtonGroup>
      </div>
    </Dialog>
  );
}
