// The GM's answer to an ask in a player's own words (#2262; docs/specs/town.md, TWN8; picture M52, approved 2026-12-27): the
// words, then the Pack tab's own item form (CustomItem.tsx), then the price and when it is ready. The thing goes with the
// offer, and lands in the pack when the player has paid. What it hides of the thing is decided by the database (L7).
import { useState } from 'react';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { answerShopAsk, type GmShopAsk } from '../modules/requests/townOrders.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { SheetScope } from '../ui/Dialog.tsx';
import { ANSWER_WORDS, quoted } from './askWords.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { CustomItem } from './CustomItem.tsx';
import type { Leaver } from './GmLeftItem.tsx';
import { Asker } from './GmShopAnswer.tsx';
import { registry } from './services.ts';
import { PriceFields, ReadyFields, useTypedPrice } from './ShopAnswerForm.tsx';
import { useServiceActs } from './useServiceActs.tsx';

/** The head of the form stays while the form scrolls, so longer words stand in the form. */
const MOST_IN_HEAD = 160;

export function GmMakesAsked({ db, user, campaign, ask, who, setting, mode, onClose }: {
  db: Db;
  user: CurrentUser;
  campaign: Pick<OpenCampaign, 'id' | 'name'>;
  ask: GmShopAsk;
  who: Leaver;
  setting: CampaignSetting;
  mode: EncumbranceMode;
  onClose: () => void;
}) {
  const { sheet, explain } = useBlockedSheet();
  const { busy, act } = useServiceActs({ db, user, campaignId: campaign.id, explain, offline: ANSWER_WORDS.offline });
  const coins = denominationsOf(setting.rulesSets);
  const price = useTypedPrice(coins, null);
  const [days, setDays] = useState(0);
  const words = quoted(ask.words ?? '');
  const long = words.length > MOST_IN_HEAD;
  const ref = { id: ask.id, version: ask.version, campaignId: campaign.id, ownerUserId: null };
  return (
    <>
      <CustomItem
        db={db}
        user={user}
        campaign={campaign}
        setting={setting}
        mode={mode}
        lines={[]}
        onClose={onClose}
        asked={{
          head: (
            <Asker db={db} campaignId={campaign.id} who={who}>
              {long ? ANSWER_WORDS.asks(who.name, ask.at.shop) : words}
            </Asker>
          ),
          words: long && <p className="gm-answer__words">{words}</p>,
          answer: (
            <div className="tile-surface custom-item__panel gm-answer__panel">
              <PriceFields coins={coins} price={price} />
              <ReadyFields days={days} onDays={setDays} />
            </div>
          ),
          onRefuse: () => void act('refuse', answerShopAsk.name, () => runCommand(registry, db, user, answerShopAsk, { ask: ref, answer: null }), () => (onClose(), ANSWER_WORDS.refused(''))),
        }}
        onMake={async (made) => {
          const read = price.read();
          if ('problem' in read) return read.problem;
          await act('offer', answerShopAsk.name, () => runCommand(registry, db, user, answerShopAsk, { ask: ref, answer: { price: read.price, days, made } }), () => (onClose(), ANSWER_WORDS.offered(made.name, 1)));
          return null;
        }}
      />
      <SheetScope.Provider value={false}>{busy === null && sheet}</SheetScope.Provider>
    </>
  );
}
