// The GM's notice of an item left at a service that waits for its day (#2265; docs/specs/town.md, TWN9; mockup M134): the
// player's character, the service and the item. A tap opens it. It has no ✕: it goes when the day is set, or when the
// service is not available. The town's page of the GM mounts it (#2256).
import { useCallback, useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import { loadParty } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import type { Denomination } from '../modules/inventory/coinWords.ts';
import { loadGmLeftItems } from '../modules/requests/townLeftItems.ts';
import { useVersionOf } from './campaignLog.tsx';
import { GmLeftItem, someone } from './GmLeftItem.tsx';
import { GmNoticeSource, type GmNotice } from './gmNotices.tsx';
import { useLiveRead } from './liveRead.ts';

const asRead = <T,>(read: T) => read;

/** `active`: the GM's page shows. `townId`: only what waits in that town; left out, in every town. */
export function GmLeftItemNotices({ db, user, campaignId, active, townId, coins }: { db: Db; user: CurrentUser; campaignId: string; active: boolean; townId?: string; coins: readonly Denomination[] }) {
  const load = useCallback(async () => {
    const [left, party] = await Promise.all([loadGmLeftItems(db, campaignId), loadParty(db, campaignId)]);
    return left && party ? { left, party } : null;
  }, [db, campaignId]);
  const { value } = useLiveRead({ load, hold: asRead, active, version: useVersionOf('leftItems') });
  const [opened, setOpened] = useState<string | null>(null);
  const party = value?.party ?? [];
  const left = (value?.left ?? []).filter((item) => townId === undefined || item.townId === townId);
  const open = left.find((item) => item.id === opened);
  const notices = left
    .filter((item) => item.readyAt === null)
    .map((item): GmNotice => ({ id: item.id, icon: 'sack', words: `${someone(party, item.actorId).name} leaves ${item.item} for ${item.service}.`, onTap: () => setOpened(item.id) }));
  return (
    <>
      <GmNoticeSource source="left" notices={notices} />
      {open && <GmLeftItem key={open.id} db={db} user={user} campaignId={campaignId} item={open} who={someone(party, open.actorId)} coins={coins} onClose={() => setOpened(null)} />}
    </>
  );
}
