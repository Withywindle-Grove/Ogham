// The GM's notices of what players ask at a town's services: for a line with no one price, or in their own words (#2680;
// docs/specs/town.md, TWN9; twn-85). As the asks at a shop (GmShopAskNotices.tsx): one tile each, never a pop-up by itself;
// the tap opens the answer. ✕ puts the tile away on this device until the campaign is opened again; the ask stays open.
import { useCallback, useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import { loadParty } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { loadGmServiceAsks } from '../modules/requests/townServiceAsks.ts';
import { ANSWER_WORDS, askName } from './askWords.ts';
import { AskWaits } from './AskWaits.tsx';
import { useVersionOf } from './campaignLog.tsx';
import { someone } from './GmLeftItem.tsx';
import { GmNoticeSource, type GmNotice } from './gmNotices.tsx';
import { GmServiceAnswer } from './GmServiceAnswer.tsx';
import { useLiveRead } from './liveRead.ts';

const asRead = <T,>(read: T) => read;

/** `active`: the GM's Scene shows. `unread`: the setting got no answer; reads it again. */
export function GmServiceAskNotices({ db, user, campaignId, active, setting, unread = null }: { db: Db; user: CurrentUser; campaignId: string; active: boolean; setting: CampaignSetting | null; unread?: (() => void) | null }) {
  const load = useCallback(async () => {
    const asks = await loadGmServiceAsks(db, campaignId);
    // The party's names only for an ask that waits: the GM's Scene opens with this read in every campaign (perf:count).
    const party = asks?.some((ask) => ask.state === 'waiting') ? await loadParty(db, campaignId) : [];
    return asks && party ? { asks, party } : null;
  }, [db, campaignId]);
  const { value } = useLiveRead({ load, hold: asRead, active, version: useVersionOf('shopAsks') });
  const [opened, setOpened] = useState<string | null>(null);
  const [away, setAway] = useState<ReadonlySet<string>>(new Set());
  const party = value?.party ?? [];
  const asks = (value?.asks ?? []).filter((ask) => ask.state === 'waiting');
  const notices = asks
    .filter(({ id }) => !away.has(id))
    .map((ask): GmNotice => {
      const who = someone(party, ask.actorId).name;
      return {
        id: ask.id,
        icon: 'quill-ink',
        words: ask.words === null ? ANSWER_WORDS.asksFor(who, ask.at.place, ask.name, 1) : ANSWER_WORDS.asksInWords(who, ask.at.place, ask.words),
        onTap: () => setOpened(ask.id),
        onClose: () => setAway((was) => new Set([...was, ask.id])),
      };
    });
  const ask = asks.find(({ id }) => id === opened);
  return (
    <>
      <GmNoticeSource source="serviceAsk" notices={notices} />
      {active && !setting && ask && <AskWaits title={askName(ask)} unread={unread} onClose={() => setOpened(null)} />}
      {active && setting && ask && <GmServiceAnswer key={ask.id} db={db} user={user} campaignId={campaignId} ask={ask} who={someone(party, ask.actorId)} coins={denominationsOf(setting.rulesSets)} onClose={() => setOpened(null)} />}
    </>
  );
}
