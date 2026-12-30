// What a character does with a room at an inn, under the list of rooms (#2269, #2270, #2273; docs/specs/town.md, TWN11;
// pictures M90 and M92): Share, for one who has a room of two beds or more; Rest here; Leave the room, for one who shares
// it. Each opens its own pop-up or asks Lodgings and food to send the request. Only for a room in the inn that is open,
// but for Leave: a room in another inn is left from here too.
import { useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import { possessive } from '../core/nameWords.ts';
import type { PartyMember } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import type { OpenInn } from '../modules/requests/townInn.ts';
import type { Buyer } from '../modules/requests/townShopBuy.ts';
import { SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { RestHere } from './RestHere.tsx';
import { ShareRoom } from './ShareRoom.tsx';

export function InnActs({ db, user, guest, asPlayer, inn, payer, busy, onShare, onLeave }: {
  db: Db;
  user: CurrentUser;
  guest: Buyer;
  /** The GM's view as this player; undefined on a player's own screen. */
  asPlayer: string | undefined;
  inn: OpenInn;
  /** The name of the one who pays for the room that the guest shares. */
  payer: string;
  /** The request on its way. */
  busy: string | null;
  /** `close` puts the pop-up away, once the room is shared. */
  onShare: (mine: NonNullable<OpenInn['mine']>, sharers: PartyMember[], close: () => void) => void;
  onLeave: (roomId: string, name: string) => void;
}) {
  const [open, setOpen] = useState<'share' | 'rest' | null>(null);
  const close = () => setOpen(null);
  const { mine, shared } = inn;
  const beds = (mine?.here && inn.rooms.find((row) => row.ref === mine.ref)?.sleeps) || 0;
  const shares = mine !== null && beds > 1;
  const rests = mine?.here || shared?.here;
  if (!shares && !rests && !shared) return null;
  return (
    <div className="inn__acts">
      {shares && (
        <button type="button" className="button-secondary" onClick={() => setOpen('share')}>
          <Icon name="three-friends" size={24} />
          Share
        </button>
      )}
      {rests && (
        <button type="button" className="button-secondary" onClick={() => setOpen('rest')}>
          <Icon name="night-sleep" size={24} />
          Rest here
        </button>
      )}
      {shared && (
        <button type="button" className="button-secondary" aria-busy={busy === 'leave' || undefined} onClick={() => onLeave(shared.id, shared.here && shared.name ? shared.name : `${possessive(payer)} room`)}>
          <Icon name="exit-door" size={24} />
          Leave the room
        </button>
      )}
      {/* Each a pop-up of its own over the sheet that it opens from. */}
      <SheetScope.Provider value={false}>
        {open === 'share' && shares && (
          <ShareRoom db={db} campaignId={guest.campaignId} asPlayer={asPlayer} payerId={guest.id} sharerIds={mine.sharerIds} beds={beds} busy={busy === 'share'} onShare={(sharers) => onShare(mine, sharers, close)} onClose={close} />
        )}
        {open === 'rest' && <RestHere db={db} user={user} campaignId={guest.campaignId} character={guest} {...(asPlayer ? { player: asPlayer } : {})} onClose={close} />}
      </SheetScope.Provider>
    </div>
  );
}
