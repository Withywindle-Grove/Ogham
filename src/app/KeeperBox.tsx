// The keeper's box (loop 5b piece H, TC4; spec docs/specs/town-rest.md "Piece H"; page 19 TW2, TW3, approved
// 2026-11-14, ap-8; the short form np-1, ap-15; people stacked ap-22, from the built screen; l5-3). Each person of a
// place in a box of their own on its sheet, in the left column under the picture (last on a phone), one under the
// other at every width: "Name—Role" with the dash kept on the name's line, the description, then the pack's lines,
// the alignment after "Demeanour" only. The box is the watch's box (`.place-facts__watch`), not a new look. No eye
// (TC6, after 5 December: the GM reads the lines aloud), no "Carries" line and no send (TC15), and the name is not a
// link (a person's own sheet waits for TC15). All the GM's: a person is a GM-only entry, never sent to a player.
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { loadTownPlacePeople, type Keeper } from '../modules/expedition/townPlacePeople.ts';
import './PlaceFacts.css';
import './KeeperBox.css';

/** A place's people, or null while they come; 'failed' when they couldn't be read. Read again on `tries`. */
export function usePlacePeople(db: Db, packId: string, entryId: string | null, tries: number): Keeper[] | 'failed' | null {
  const at = `${packId}/${entryId ?? ''}#${tries}`;
  const [read, setRead] = useState<{ at: string; people: Keeper[] | 'failed' } | null>(null);
  useEffect(() => {
    if (!entryId || !packId) return;
    let live = true;
    void loadTownPlacePeople(db, packId, entryId).then(
      (people) => live && setRead({ at, people: people ?? 'failed' }),
      () => live && setRead({ at, people: 'failed' }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `at` names the pack, the entry and the try
  }, [db, at]);
  if (!entryId || !packId) return [];
  return read?.at === at ? read.people : null;
}

/** One person in the short form: the heading, the description, then each of the pack's lines with its bold label. */
export function KeeperBox({ keeper }: { keeper: Keeper }) {
  return (
    <div className="place-facts__watch keeper-box" role="group" aria-label={keeper.heading.replace('⁠', '')}>
      <h4 className="keeper-box__heading">{keeper.heading}</h4>
      {keeper.description && <p className="keeper-box__line">{keeper.description}</p>}
      {keeper.lines.map((line, i) => (
        <p key={`${i}:${line.label}`} className="keeper-box__line">
          <strong>{line.label}</strong> {line.text}
        </p>
      ))}
    </div>
  );
}

/** A place's people, stacked; a failed read says so with Try again (the rest of the sheet stays as it is). */
export function PlacePeople({ people, placeName, onTryAgain }: { people: Keeper[] | 'failed'; placeName: string; onTryAgain: () => void }) {
  if (people === 'failed') {
    return (
      <div className="town-sheet__people town-sheet__failed" role="alert">
        <p className="place-page__hint">{`Couldn't read the people of ${placeName}. Check your connection and try again.`}</p>
        <button type="button" className="button-secondary button-secondary--small" onClick={onTryAgain}>
          Try again
        </button>
      </div>
    );
  }
  if (people.length === 0) return null;
  return (
    <div className="town-sheet__people" role="group" aria-label="People">
      {people.map((keeper) => (
        <KeeperBox key={keeper.id} keeper={keeper} />
      ))}
    </div>
  );
}
