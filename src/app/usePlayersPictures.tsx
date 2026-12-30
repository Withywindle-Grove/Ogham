// The pictures shown to a player's groups (scene-build SB4, "Pictures"; #1673): the read, the put away and its Undo.
import { useEffect, useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { loadShownPictures, putPictureAway, type ShownPicture } from '../modules/expedition/pictureShows.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { usePicturesVersion } from './campaignLog.tsx';
import { usePlayerOnly } from './playerOnly.tsx';
import type { PlayersPicturesView } from './playersPictures.ts';
import { registry } from './services.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import { useOwnTaps } from './useOwnTaps.tsx';

/**
 * The player's pictures, read while `active` (the Scene shows) and again when one is shown, hidden or put away
 * (`usePicturesVersion`): Next turn alone reads nothing.
 */
export function usePlayersPictures({
  db,
  user,
  campaignId,
  playerId,
  active,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** Whose pictures: the signed-in player, or in the GM's view the character's player. */
  playerId: string;
  active: boolean;
}): { view: PlayersPicturesView; sheet: ReactNode } {
  const show = useToast();
  const { blocked, sheet } = usePlayerOnly();
  const version = usePicturesVersion();
  const inView = playerId !== user.id;
  const whose = `${campaignId} ${playerId}`;
  const [read, setRead] = useState<{ whose: string; byGroup: ReadonlyMap<number, readonly ShownPicture[]> } | null>(null);
  const { tapped, again, reading, tap } = useOwnTaps();

  useEffect(() => {
    if (!active) return;
    let current = true;
    const answered = reading();
    // A read that failed keeps the last good one.
    void loadShownPictures(db, campaignId, inView ? playerId : undefined).then((byGroup) => {
      if (!current || !byGroup) return;
      setRead({ whose, byGroup });
      answered();
    });
    return () => {
      current = false;
    };
  }, [db, campaignId, playerId, whose, inView, active, version, again, reading]);

  const byGroup = read?.whose === whose ? read.byGroup : null;
  // One brought back stands again at once, before the read that finds it: where it stood, from what this device put away.
  const [putBack, setPutBack] = useState<ReadonlyMap<string, { group: number; at: number; picture: ShownPicture }>>(new Map());
  const of = (group: number) => {
    const now = (byGroup?.get(group) ?? []).filter((p) => tapped.get(p.copyId) !== true);
    for (const [key, was] of putBack) if (was.group === group && tapped.get(key) === false && !now.some((p) => p.copyId === key)) now.splice(was.at, 0, was.picture);
    return now;
  };

  const putAway = (picture: ShownPicture) => {
    if (blocked('putNoticeAway')) return;
    const key = picture.copyId;
    if (tapped.get(key) === true) return;
    let row: ChangeTarget | null = null;
    const stood = [...(byGroup ?? [])].map(([group, pictures]) => ({ group, at: pictures.findIndex((p) => p.copyId === key), picture })).find(({ at }) => at >= 0);
    // An earlier put away's copy goes: only this one's own, once it is done, may stand again.
    setPutBack((was) => new Map([...was].filter(([copy]) => copy !== key)));
    void tap(key, true, async () => {
      const result = await runCommand(registry, db, user, putPictureAway, { campaignId, copyId: key });
      row = answeredRow(result);
      return result.ok ? null : result.message;
    }).then((done) => {
      // Only for the Undo: a refused tap may be of a picture the GM has hidden since, so the read alone says if it stands.
      if (!done) return;
      if (stood) setPutBack((was) => new Map(was).set(key, stood));
      show({
        text: 'Picture put away',
        onUndo: () => void tap(key, false, async () => whyNotUndone(await undoAnswered((on) => undoLatest(registry, db, user, campaignId, putPictureAway.name, on), row))),
      });
    });
  };

  return { view: { db, of, putAway }, sheet };
}
