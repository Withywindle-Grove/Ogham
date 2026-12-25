// The pictures of a place's book text on the GM's card (sfm-1, #2043; page 102, 102-G1 and 102-G2): each picture's file,
// read from the pack as the GM alone may, and its eye for the group on the page. An eye's tap makes the players' copy and
// shows it, or hides it (showEntryPicture.ts, picture.hide), as `useEyeTaps` says; one read tells all the eyes. A diagram
// (a `crop`) has no eye, and the database refuses one (hard rule 5); one that players still see, from when the pack had it
// as a picture, has an eye until it is hidden. Players keep a picture between expeditions, so its
// eye says so there too: `held` says why nothing new is shown from here, and hiding one that they still see works.
import { useEffect, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { packPicturePath } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import type { BookRowPicture } from '../modules/expedition/bookRows.ts';
import { hidePicture, loadPlacePictureEyes } from '../modules/expedition/pictureShows.ts';
import { readPackPicture } from '../modules/expedition/placeMap.ts';
import type { BookRowPictures } from '../ui/BookRowPictures.tsx';
import { useBookPicturesVersion } from './campaignLog.tsx';
import { useStoredEyes, type Explain } from './eyeTaps.tsx';
import { PictureFailed } from './PlaceCard.tsx';
import { registry } from './services.ts';
import { showEntryPicture } from './showEntryPicture.ts';

export interface PlacePicturesProps {
  db: Db;
  user: CurrentUser;
  at: { campaignId: string; group: number; packId: string };
  /** The place's pictures, each once. */
  pictures: readonly BookRowPicture[];
  held: (() => void) | null;
  explain: Explain;
}

export function usePlacePictures({ db, user, at, pictures, held, explain }: PlacePicturesProps): { pictures: BookRowPictures; eyesFailed: boolean; retryEyes: () => void } {
  const { campaignId, group, packId } = at;
  const files = usePackFiles(db, packId, pictures.flatMap(({ id, kept }) => (kept ? [id] : [])));
  const { shown, toggle, glowClass, failed, retry } = useStoredEyes({
    here: pictures.length > 0 ? `${campaignId}|${group}|${packId}` : null,
    version: useBookPicturesVersion(),
    load: () => loadPlacePictureEyes(db, at),
    explain,
  });
  return {
    pictures: {
      of: files.of,
      onBroken: files.onBroken,
      eyes: shown && {
        shown: (id) => shown.has(id),
        onToggle: (id) => {
          if (held && !shown.has(id)) return held();
          const input = { campaignId, group, entry: { packId, kind: 'image' as const, entryId: id } };
          toggle(id, (show) => (show ? showEntryPicture(registry, db, user, input) : runCommand(registry, db, user, hidePicture, input)));
        },
        glowClass,
      },
    },
    eyesFailed: failed,
    retryEyes: retry,
  };
}

/** The files of a pack's pictures, read once each and kept while the card is there. */
function usePackFiles(db: Db, packId: string, ids: readonly string[]): Pick<BookRowPictures, 'of' | 'onBroken'> {
  const key = `${packId}|${ids.join('|')}`;
  const [read, setRead] = useState<{ key: string; files: ReadonlyMap<string, { src: string } | 'missing' | 'failed'> }>({ key, files: new Map() });
  const [tries, setTries] = useState(0);
  const files = read.key === key ? read.files : new Map<string, never>();
  const keep = (id: string, file: { src: string } | 'missing' | 'failed') => setRead((was) => ({ key, files: new Map(was.key === key ? was.files : []).set(id, file) }));

  useEffect(() => {
    let live = true;
    const made: string[] = [];
    for (const id of ids) {
      void readPackPicture(db, packPicturePath(packId, id))
        .catch(() => 'failed' as const)
        .then((found) => {
          if (!live) return;
          if (typeof found !== 'string') made.push(URL.createObjectURL(found));
          keep(id, typeof found === 'string' ? found : { src: made[made.length - 1]! });
        });
    }
    return () => {
      live = false;
      made.forEach((src) => URL.revokeObjectURL(src));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` names the pack and the pictures
  }, [db, key, tries]);

  const retry = () => {
    setRead({ key, files: new Map() });
    setTries((n) => n + 1);
  };
  return {
    of: (id) => {
      const file = files.get(id);
      return file === 'failed' ? { line: <PictureFailed onRetry={retry} /> } : (file ?? null);
    },
    onBroken: (id) => keep(id, 'failed'),
  };
}
