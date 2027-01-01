// What a shop gives for a thing that the player asked about, opened from its notice (#2263; docs/specs/town.md, TWN8; as
// the shop's other answers, M45): the sum for all of it, Keep and Sell; or that the shop does not buy it.
import type { Denomination } from '../modules/inventory/coinWords.ts';
import type { SaleAsk } from '../modules/requests/townSell.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { SELL_WORDS } from './askWords.ts';
import { priceShown } from './serviceWords.ts';
import { AskFigure } from './ShopAskPopUp.tsx';
import type { SaleAskActs } from './useSaleAsks.tsx';
import './ShopAsk.css';

export function SaleAnswerPopUp({ ask, coins, acts, onClose }: { ask: SaleAsk; coins: readonly Denomination[]; acts: Pick<SaleAskActs, 'busy' | 'take' | 'keep'>; onClose: () => void }) {
  const shop = ask.at?.shop || 'The shop';
  const price = ask.state === 'offer' ? ask.price : null;
  return (
    <Dialog label={ask.name} onClose={onClose}>
      <div className="shop-ask">
        <p>{price ? SELL_WORDS.buys(shop) : SELL_WORDS.buysNot(shop)}</p>
        {price && (
          <dl className="ask-figures">
            <AskFigure label={SELL_WORDS.youGet} figure={priceShown(coins, price)} words={ask.count > 1 ? `For ${ask.count}` : undefined} />
          </dl>
        )}
      </div>
      <div className="dialog__actions">
        <button type="button" className="button-secondary" aria-busy={acts.busy === `keep ${ask.id}` || undefined} onClick={() => acts.keep(ask)}>
          <Icon name="cancel" size={24} />
          Keep
        </button>
        {price && (
          <button type="button" className="button-primary" aria-busy={acts.busy === ask.id || undefined} onClick={() => acts.take(ask)}>
            <Icon name="two-coins" size={24} />
            {SELL_WORDS.sell}
          </button>
        )}
      </div>
    </Dialog>
  );
}
