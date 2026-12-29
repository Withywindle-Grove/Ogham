// Making a character reads no slice of the campaign store, so nothing there would say that the GM removed the player
// (#2453). This listens for the person's own tick (their membership changed) and for the device coming back, asks for
// their memberships, and shows the emptied screen once they are out. The campaign's own ticks ask nothing.
import { useEffect, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import { loadCurrentUser } from '../core/currentUser.ts';
import { storeCopy } from '../core/storeCopy.ts';
import { listenToCampaign, Settle } from '../core/storeTicks.ts';
import type { Db } from '../core/supabase.ts';
import { CampaignGone } from './player/PlayerStates.tsx';

export function StillIn({ db, user, campaignId, onGo, children }: { db: Db; user: CurrentUser; campaignId: string; onGo: () => void; children: ReactNode }) {
  const [out, setOut] = useState(false);
  const userId = user.id;
  useEffect(() => {
    let current = true;
    const ask = () => {
      // A read with no answer says nothing: the page stays, and the database still refuses every write.
      void loadCurrentUser(db)
        .catch(() => null)
        .then((now) => {
          if (!current || now?.id !== userId) return;
          const gone = now.roles[campaignId] === undefined;
          setOut(gone);
          if (gone) void storeCopy()?.dropCampaign(userId, campaignId).catch(() => undefined);
        });
    };
    const settle = new Settle(ask);
    const stop = listenToCampaign(db, campaignId, (upTo) => upTo === Infinity && settle.heard(upTo), ask);
    return () => {
      current = false;
      settle.stop();
      stop();
    };
  }, [db, userId, campaignId]);
  return out ? <CampaignGone onGo={onGo} /> : children;
}
