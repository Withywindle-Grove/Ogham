// The GM's answer to a player's ask for a service of a town (#2680; docs/specs/town.md, TWN9; twn-85; picture 3, approved
// 2026-12-30): who asks and where, the book's words of the line or the player's own, the price, Not available and Offer.
//   * It has no days: a service on an item has its day set after it is paid, where the item is (GmLeftItem.tsx).
//   * A price with two ends starts at its lower end; any other starts empty, and Offer then asks for a number. 0 is free.
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { Denomination } from '../modules/inventory/coinWords.ts';
import { answerServiceAsk, type GmServiceAsk } from '../modules/requests/townServiceAsks.ts';
import type { Coins } from '../modules/requests/townShops.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { ANSWER_WORDS, quoted } from './askWords.ts';
import type { Leaver } from './GmLeftItem.tsx';
import { Asker } from './GmShopAnswer.tsx';
import { LinkedNote, useLinkDetails } from './LinkedNote.tsx';
import { registry } from './services.ts';
import { askShown, SERVICE_WORDS } from './serviceWords.ts';
import { PriceFields, useTypedPrice } from './ShopAnswerForm.tsx';
import { useServiceActs } from './useServiceActs.tsx';
import './ShopAsk.css';

export function GmServiceAnswer({ db, user, campaignId, ask, who, coins, onClose }: { db: Db; user: CurrentUser; campaignId: string; ask: GmServiceAsk; who: Leaver; coins: readonly Denomination[]; onClose: () => void }) {
  const { sheet, explain } = useBlockedSheet();
  const links = useLinkDetails(db, campaignId);
  const { busy, act } = useServiceActs({ db, user, campaignId, explain, offline: ANSWER_WORDS.offline });
  const typed = useTypedPrice(coins, ask.startsAt);
  const answer = (key: string, price: Coins | null, said: string) =>
    void act(key, answerServiceAsk.name, () => runCommand(registry, db, user, answerServiceAsk, { ask: { id: ask.id, version: ask.version, campaignId, ownerUserId: null }, price }), () => (onClose(), said));
  const offer = () => {
    const read = typed.read();
    if ('problem' in read) return explain(read.problem, '', tappedButton());
    answer('offer', read.price, ANSWER_WORDS.offered(ask.name || SERVICE_WORDS.one, 1));
  };
  const bookPrice = askShown(coins, ask.bookPrice);
  const asks = ANSWER_WORDS.asks(who.name, ask.at.place);
  const asker = (
    <Asker db={db} campaignId={campaignId} who={who}>
      {asks}
    </Asker>
  );
  return (
    // The player's own words have no title: who asks stands in its place.
    <Dialog label={ask.name || asks} {...(ask.words === null ? {} : { firstRow: asker })} onClose={onClose}>
      <div className="gm-answer gm-answer--service">
        {ask.words === null ? asker : <p>{quoted(ask.words)}</p>}
        {ask.note && (
          <p>
            <LinkedNote text={ask.note} home={null} links={links} />
          </p>
        )}
        {bookPrice && <p className="shop-ask__purse">{SERVICE_WORDS.bookPrice(bookPrice)}</p>}
        <PriceFields coins={coins} price={typed} />
      </div>
      <div className="dialog__actions">
        <button type="button" className="button-secondary" aria-busy={busy === 'refuse' || undefined} onClick={() => answer('refuse', null, ANSWER_WORDS.refused(ask.name))}>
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
