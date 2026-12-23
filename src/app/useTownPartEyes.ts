// The eyes on a place's sheet, as the GM's town parts wire them (loop 5b piece I, TC5; spec docs/specs/town-rest.md
// "Piece I"; tri-2, tri-4). A tap shows a part through `showTownPart` (its row too when hidden, the town too when players
// don't see it yet, the place made from its pack when never made) or hides it (`town.hidePiece`), at once, one at a
// time; the sheet reads its words and eyes again after each write and each Undo. Toasts (page 92 part 2, nfg-7g): a part
// shown or hidden alone has no toast (on/off, 92-6), its Undo the log's; a show that also shows its row or the town
// keeps its toast with Undo (a change elsewhere, 92-9). Only a
// pack's place in town (`place:<entry id>`) with the group's visit there has eyes.
import { useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { GroupPlace, Place } from '../modules/expedition/placePlay.ts';
import { townPlaceName, type TownPlace } from '../modules/expedition/town.ts';
import { showTownPart, undoTownPart } from '../modules/expedition/townPartShow.ts';
import { hideTownPiece } from '../modules/expedition/townParts.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { registry } from './services.ts';
import { useOneAtATime } from './useOneAtATime.ts';
import { partOfPlace, type EyePart, type SheetEyes } from './TownPlaceSheet.tsx';

export interface TownPartEyesInput {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The town (its places row, with its list as read). */
  town: Place;
  /** The group's visit to the town; null: no eyes. */
  visit: Pick<GroupPlace, 'id'> | null;
  packId: string;
  /** Players see the town now. */
  townShown: boolean;
  /** The town's description on the visit (it shows the town with its first place); null when it has none. */
  townDescriptionId: string | null;
  underWay: boolean;
  /** The setting's regional tables, for a place a part's eye makes (#2085). */
  regionalTables: Record<string, unknown> | undefined;
  onChanged: () => void;
}

/** The sheet's eyes for a row of the town's list, or null where it has none. */
export function useTownPartEyes({ db, user, campaignId, town, visit, packId, townShown, townDescriptionId, underWay, regionalTables, onChanged }: TownPartEyesInput): (entry: TownPlace) => SheetEyes | null {
  const show = useToast();
  const [version, setVersion] = useState(0);
  const changed = () => {
    setVersion((n) => n + 1);
    onChanged();
  };
  // One tap at a time: a second before the first lands would be saved from an old copy (and refused). A tap ignored so
  // answers false, as a refused one does: the sheet glows only a row whose change landed (#1393).
  const once = useOneAtATime();

  function flip(entry: TownPlace, visitId: string, part: EyePart, on: boolean) {
    return once(async () => {
      if (!on) {
        const done = await runCommand(registry, db, user, hideTownPiece, { campaignId, visitId, pieceId: part.id });
        changed();
        if (!done.ok) show({ text: done.message, error: true });
        return done.ok;
      }
      const done = await showTownPart(registry, db, user, { campaignId, town, visitId, entry, packId, pieceId: part.id, index: part.index, townShown, townDescriptionId, regionalTables });
      changed();
      if (!done.ok) {
        show({ text: done.message, error: true });
        return false;
      }
      if (!done.withTown && !done.rowOpened) return true;
      const name = townPlaceName(entry);
      show({
        text: done.withTown ? `Shown: ${town.name}, ${name} and ${partOfPlace(part)}` : `Shown: ${name} and ${partOfPlace(part)}`,
        onUndo: () =>
          void undoTownPart(registry, db, user, campaignId, done).then((notUndone) => {
            changed();
            if (notUndone) show({ text: notUndone, error: true });
          }),
      });
      return true;
    });
  }

  return (entry) => (visit && entry.key.startsWith('place:') ? { visitId: visit.id, between: !underWay, version, onFlip: (part, on) => flip(entry, visit.id, part, on).then((landed) => landed === true) } : null);
}
