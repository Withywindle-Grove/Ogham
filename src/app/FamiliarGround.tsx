// Familiar ground on the GM's dungeon map, at the foot of the key's column (tsr-55, #2454): the words, the ⓘ that says
// what the switch does, then the switch, in line with Players' view's. The words are no part of the switch's tap, so a
// tap that misses the ⓘ marks nothing. DungeonMap.tsx reads the mark and sends it.
import { useState } from 'react';
import { BIG_MAP_WORDS } from '../modules/expedition/bigMapWords.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { InfoButton, Switch } from '../ui/parts.tsx';

export function FamiliarGround({ on, unread, figure, onChange }: {
  on: boolean;
  /** The turn's mark couldn't be read: a quiet line says so. */
  unread: boolean;
  /** The faster pace, "200 ft a turn"; null where there is no figure. */
  figure: string | null;
  onChange: (on: boolean) => void;
}) {
  const [about, setAbout] = useState(false);
  return (
    <>
      <div className="gm-map__familiar">
        <span>{BIG_MAP_WORDS.familiar}</span>
        <InfoButton label={BIG_MAP_WORDS.familiar} onOpen={() => setAbout(true)} />
        <Switch bare label={BIG_MAP_WORDS.familiar} on={on} onChange={onChange} />
      </div>
      {unread && <p className="gm-map__note">{BIG_MAP_WORDS.familiarNotRead}</p>}
      {about && (
        // Opened from inside the map's sheet, it keeps its own form.
        <SheetScope.Provider value={false}>
          <Dialog label={BIG_MAP_WORDS.familiar} onClose={() => setAbout(false)}>
            <p>{BIG_MAP_WORDS.aboutFamiliar(figure)}</p>
          </Dialog>
        </SheetScope.Provider>
      )}
    </>
  );
}
