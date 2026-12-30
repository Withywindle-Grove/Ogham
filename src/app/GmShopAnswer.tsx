// The GM's answer to an ask at a town's shop, for a thing of the shop or a thing that a player sells (#2261, #2263;
// docs/specs/town.md, TWN8; pictures M43 and M140, approved 2026-12-27 and 28): who asks and where, the book's words on the
// time, the price for all of it, when it is ready, Not available and Offer. An ask in words has a form of its own
// (GmMakesAsked.tsx). Only the GM reads what the thing is, when its players know it by its face.
import { useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { Denomination } from '../modules/inventory/coinWords.ts';
import { answerShopAsk, type GmShopAsk } from '../modules/requests/townOrders.ts';
import { answerSale, type GmSaleAsk } from '../modules/requests/townSell.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { ANSWER_WORDS } from './askWords.ts';
import type { Leaver } from './GmLeftItem.tsx';
import { LinkedNote, useLinkDetails } from './LinkedNote.tsx';
import { Portrait } from './Portrait.tsx';
import { registry } from './services.ts';
import { priceShown } from './serviceWords.ts';
import { PriceFields, ReadyFields, useTypedPrice } from './ShopAnswerForm.tsx';
import { useServiceActs } from './useServiceActs.tsx';
import './ShopAsk.css';

/** Who asks, with their picture, and what about. */
export function Asker({ db, campaignId, who, children }: { db: Db; campaignId: string; who: Leaver; children: ReactNode }) {
  return (
    <div className="gm-answer__who">
      <span aria-hidden="true">
        <Portrait db={db} campaignId={campaignId} assetId={who.portraitAssetId} name={who.name} size="small" />
      </span>
      <p>{children}</p>
    </div>
  );
}

export function GmShopAnswer({ db, user, campaignId, who, coins, onClose, ...asked }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  who: Leaver;
  coins: readonly Denomination[];
  onClose: () => void;
} & ({ ask: GmShopAsk; sale?: undefined } | { sale: GmSaleAsk; ask?: undefined })) {
  const { sheet, explain } = useBlockedSheet();
  const links = useLinkDetails(db, campaignId);
  const { busy, act } = useServiceActs({ db, user, campaignId, explain, offline: ANSWER_WORDS.offline });
  const { ask, sale } = asked;
  const { id, version, name, count, trueName, usualPrice, at } = ask ?? sale;
  const price = useTypedPrice(coins, usualPrice);
  const [days, setDays] = useState(0);
  const ref = { id, version, campaignId, ownerUserId: null };

  const answer = (key: string, given: Parameters<typeof answerShopAsk.run>[2]['answer'], said: string) =>
    ask
      ? act(key, answerShopAsk.name, () => runCommand(registry, db, user, answerShopAsk, { ask: ref, answer: given }), () => (onClose(), said))
      : act(key, answerSale.name, () => runCommand(registry, db, user, answerSale, { ask: ref, price: given?.price ?? null }), () => (onClose(), said));
  const offer = () => {
    const read = price.read();
    if ('problem' in read) return explain(read.problem, '', tappedButton());
    void answer('offer', { price: read.price, days: ask ? days : 0 }, ANSWER_WORDS.offered(name, count));
  };
  return (
    <Dialog label={count > 1 ? `${name} ×${count}` : name} onClose={onClose}>
      <div className="gm-answer">
        <Asker db={db} campaignId={campaignId} who={who}>
          {ask ? ANSWER_WORDS.asks(who.name, at.shop) : ANSWER_WORDS.sells(who.name, at.shop)}
        </Asker>
        {trueName && (
          <p>
            <strong className="gm-answer__label">In truth</strong> {trueName}
          </p>
        )}
        {ask?.make && (
          <p>
            <strong className="gm-answer__label">Make</strong> {ask.make.name}
          </p>
        )}
        {ask?.specialWork && (
          <p>
            <strong className="gm-answer__label">Time</strong> <LinkedNote text={ask.specialWork} home={null} links={links} />
          </p>
        )}
        {usualPrice && <p className="shop-ask__purse">{ANSWER_WORDS.usual(priceShown(coins, usualPrice))}</p>}
        <PriceFields coins={coins} price={price} />
        {ask && <ReadyFields days={days} onDays={setDays} />}
      </div>
      <div className="dialog__actions">
        <button type="button" className="button-secondary" aria-busy={busy === 'refuse' || undefined} onClick={() => void answer('refuse', null, ANSWER_WORDS.refused(name))}>
          <Icon name="cancel" size={24} />
          Not available
        </button>
        <button type="button" className="button-primary" aria-busy={busy === 'offer' || undefined} onClick={offer}>
          <Icon name="check-mark" size={24} />
          Offer
        </button>
      </div>
      {sheet}
    </Dialog>
  );
}
