// Share the room, a player's (#2270; docs/specs/town.md, TWN11, L9 and L10; picture M93): the characters who are in the
// same town as circles, and Share, which sends the whole set of those who share from now on. It opens from Lodgings and
// food, which sends the request. It never counts the beds itself: with too few the database refuses, in its own words. Nor
// does it say that a character has a room of their own or shares another: the one who pays never learns that.
import { useMemo, useState } from 'react';
import { loadParty, type PartyMember } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import { loadWhereabouts } from '../modules/expedition/townWhere.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useOnline } from '../ui/creation.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { NotRead } from './NotRead.tsx';
import { circleInitials } from './partyCircles.ts';
import { PartyCircle } from './PartyCircle.tsx';
import { OFFLINE_AGAIN } from './shopRows.ts';
import './ShareRoom.css';
import { useOpenRead } from './useOpenRead.tsx';

export const SHARE_TITLE = 'Share the room';

export function ShareRoom({ db, campaignId, asPlayer, payerId, sharerIds, beds, busy, onShare, onClose }: {
  db: Db;
  campaignId: string;
  /** The GM's view as this player; undefined on a player's own screen. */
  asPlayer: string | undefined;
  /** The character who has the room. */
  payerId: string;
  /** Who shares it now. */
  sharerIds: readonly string[];
  beds: number;
  /** The request is on its way. */
  busy: boolean;
  /** Everyone who shares the room from now on. */
  onShare: (sharers: PartyMember[]) => void;
  onClose: () => void;
}) {
  const online = useOnline();
  const { explain, sheet } = useBlockedSheet();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set(sharerIds));
  const { value, failed, again } = useOpenRead(`${campaignId}|${payerId}|${online}`, async () => {
    const [party, where] = await Promise.all([loadParty(db, campaignId), loadWhereabouts(db, campaignId, asPlayer)]);
    return party && where && { party, where };
  });
  const people = useMemo(() => {
    const town = value?.where.get(payerId)?.townId;
    return value?.party.filter((one) => one.id !== payerId && (sharerIds.includes(one.id) || (town !== undefined && value.where.get(one.id)?.townId === town))) ?? null;
  }, [value, payerId, sharerIds]);
  const letters = useMemo(() => circleInitials(people ?? []), [people]);
  const picked = people?.filter((one) => chosen.has(one.id)) ?? [];

  function toggle(id: string) {
    setChosen((was) => {
      const next = new Set(was);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  return (
    <>
        <Dialog label={SHARE_TITLE} onClose={onClose}>
          {people ? (
            people.length > 0 ? (
              <div className="share-room" role="group" aria-label="Who shares it">
                {people.map((one) => (
                  <PartyCircle key={one.id} db={db} campaignId={campaignId} name={one.name} initials={letters.get(one.id) ?? '?'} portraitAssetId={one.portraitAssetId} light={null} label={one.name} toggle={{ chosen: chosen.has(one.id) }} onOpen={() => toggle(one.id)} />
                ))}
              </div>
            ) : (
              <p className="share-room__quiet">Nobody else is in this town now.</p>
            )
          ) : !online ? (
            <p className="share-room__quiet">{OFFLINE_AGAIN}</p>
          ) : failed ? (
            <NotRead what="who is in this town" onRetry={again} />
          ) : (
            <SkeletonRows rows={2} label="Reading who is in this town" />
          )}
          {people && people.length > 0 && (
            <div className="dialog__actions dialog__actions--switch">
              <span className="share-room__quiet">{`${beds} ${beds === 1 ? 'bed' : 'beds'}`}</span>
              <button
                type="button"
                className="button-primary"
                aria-busy={busy || undefined}
                onClick={(event) => (picked.length === 0 && sharerIds.length === 0 ? explain('Pick who shares the room first.', '', event.currentTarget) : onShare(picked))}
              >
                <Icon name="three-friends" size={24} />
                Share
              </button>
            </div>
          )}
        </Dialog>
      {sheet}
    </>
  );
}
