// The GM's notices of what players ask at a town's shops: for a thing, in their own words, or to sell one (#2261 to #2263;
// docs/specs/town.md, TWN8; pictures M43, M52 and M140). One tile each, and never a pop-up by itself: the tap opens the
// answer. ✕ puts the tile away on this device until the campaign is opened again; the ask stays open.
import { useCallback, useState } from 'react';
import { encumbranceModeOf } from '../core/campaignSettings.ts';
import type { CurrentUser } from '../core/commands.ts';
import { loadParty } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { loadGmShopAsks } from '../modules/requests/townOrders.ts';
import { loadGmSaleAsks } from '../modules/requests/townSell.ts';
import { ANSWER_WORDS, askName } from './askWords.ts';
import { AskWaits } from './AskWaits.tsx';
import { useVersionOf } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { someone } from './GmLeftItem.tsx';
import { GmMakesAsked } from './GmMakesAsked.tsx';
import { GmNoticeSource, type GmNotice } from './gmNotices.tsx';
import { useGmSettings } from './gmSettings.tsx';
import { GmShopAnswer } from './GmShopAnswer.tsx';
import { useLiveRead } from './liveRead.ts';

const asRead = <T,>(read: T) => read;

/** `active`: the GM's Scene shows. `unread`: the setting got no answer; reads it again. */
export function GmShopAskNotices({ db, user, campaign, active, setting, unread = null }: { db: Db; user: CurrentUser; campaign: Pick<OpenCampaign, 'id' | 'name'>; active: boolean; setting: CampaignSetting | null; unread?: (() => void) | null }) {
  const campaignId = campaign.id;
  const load = useCallback(async () => {
    const [asks, sales, party] = await Promise.all([loadGmShopAsks(db, campaignId), loadGmSaleAsks(db, campaignId), loadParty(db, campaignId)]);
    return asks && sales && party ? { asks, sales, party } : null;
  }, [db, campaignId]);
  const { value } = useLiveRead({ load, hold: asRead, active, version: useVersionOf('shopAsks') });
  const [opened, setOpened] = useState<string | null>(null);
  const [away, setAway] = useState<ReadonlySet<string>>(new Set());
  const party = value?.party ?? [];
  const asks = (value?.asks ?? []).filter((ask) => ask.state === 'waiting');
  const sales = (value?.sales ?? []).filter((sale) => sale.state === 'waiting');
  const notice = (id: string, words: string): GmNotice[] => (away.has(id) ? [] : [{ id, icon: 'quill-ink', words, onTap: () => setOpened(id), onClose: () => setAway((was) => new Set([...was, id])) }]);
  const notices = [
    ...asks.flatMap((ask) => {
      const who = someone(party, ask.actorId).name;
      return notice(ask.id, ask.words === null ? ANSWER_WORDS.asksFor(who, ask.at.shop, ask.name, ask.count) : ANSWER_WORDS.asksInWords(who, ask.at.shop, ask.words));
    }),
    ...sales.flatMap((sale) => notice(sale.id, ANSWER_WORDS.sellsIt(someone(party, sale.actorId).name, sale.at.shop, sale.name, sale.count))),
  ];
  const ask = asks.find(({ id }) => id === opened);
  const settings = useGmSettings(db, campaignId, active && !!ask);
  const sale = sales.find(({ id }) => id === opened);
  const coins = denominationsOf(setting?.rulesSets ?? []);
  const shared = { db, user, onClose: () => setOpened(null) };
  return (
    <>
      <GmNoticeSource source="shopAsk" notices={notices} />
      {active && !setting && (ask ?? sale) && <AskWaits title={ask ? askName(ask) : sale!.name} unread={unread} onClose={shared.onClose} />}
      {active && setting && ask && ask.words === null && <GmShopAnswer key={ask.id} {...shared} campaignId={campaignId} ask={ask} who={someone(party, ask.actorId)} coins={coins} />}
      {active && setting && settings && ask && ask.words !== null && <GmMakesAsked key={ask.id} {...shared} campaign={campaign} ask={ask} who={someone(party, ask.actorId)} setting={setting} mode={encumbranceModeOf(settings.value)} />}
      {active && setting && sale && <GmShopAnswer key={sale.id} {...shared} campaignId={campaignId} sale={sale} who={someone(party, sale.actorId)} coins={coins} />}
    </>
  );
}
