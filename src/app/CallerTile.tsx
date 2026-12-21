// The Caller tile (GP4 #1388; pp93-1, F-051; frame 93-22, approved by Francis 2026-12-18; phone 93-P8 by Claude): at
// the top left of the GM's place page's right column, the caller's banner as a tile (CallerBanner's tile look): the
// mark centred, "Caller" under it, then the name, wrapping, never cut; "No caller" when none. A tap opens the party's
// circles under it, across the column (CallerPicker, the banner's own), and a pick changes the caller at once, its
// Undo in the log (#1342), as the banner does. The caller left the marching order card on this page (`callerApart`).
// The people and the caller come from what the Scene already holds (no read of its own).
import { useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { Tile } from '../ui/TileGrid.tsx';
import { CallerBanner, CallerPicker, type CallerChoice } from './CallerBanner.tsx';
import { changeCaller } from './callerChange.ts';
import { usePartRefusal } from './refusal.tsx';

export function CallerTile({
  db,
  user,
  campaignId,
  people,
  caller,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The party's characters who may be the caller (no hirelings, none retired). */
  people: readonly CallerChoice[];
  /** The caller now (a character's id), or null for none. */
  caller: string | null;
  /** After a change: the Scene reads again. */
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const refusal = usePartRefusal();
  async function choose(id: string | null) {
    setOpen(false);
    if (id === caller) return;
    const failed = await changeCaller(db, user, campaignId, caller, id);
    onChanged();
    // The tile shows the caller (92-7): no toast, its Undo in the log (#1342).
    if (failed) refusal.failed(failed);
  }
  return (
    <>
      <Tile cols={2} phone="full" flush className="caller-tile">
        <div className="caller-tile__in" onClickCapture={refusal.heard}>
          <CallerBanner db={db} campaignId={campaignId} people={people} caller={caller} open={open} look="tile" onPress={() => setOpen((on) => !on)} onClose={() => setOpen(false)} onChoose={(id) => void choose(id)} />
          {refusal.sheet}
        </div>
      </Tile>
      {open && (
        <Tile cols={4} phone="full" flush className="caller-tile__choose">
          <div className="caller-tile__in" onClickCapture={refusal.heard}>
            <CallerPicker db={db} campaignId={campaignId} people={people} caller={caller} onClose={() => setOpen(false)} onChoose={(id) => void choose(id)} />
          </div>
        </Tile>
      )}
    </>
  );
}
