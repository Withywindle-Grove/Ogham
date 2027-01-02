// What a player's tap on an ask to sell does (#2263; docs/specs/town.md, TWN8; picture M49): take the GM's sum, or keep the
// thing. Sell's list and the notice on the Scene have the same two.
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { Buyer } from '../modules/requests/townShopBuy.ts';
import { dropSale, sellInShop, type SaleAsk, type SaleOutcome } from '../modules/requests/townSell.ts';
import { SELL_WORDS } from './askWords.ts';
import type { Explain } from './eyeTaps.tsx';
import { registry } from './services.ts';
import { useServiceActs, type ServiceActs } from './useServiceActs.tsx';

export interface SaleAskActs extends ServiceActs {
  /** Sells for the sum that the GM named. */
  take: (ask: SaleAsk) => void;
  /** Keeps the thing: takes back an ask that waits, or leaves an answer. */
  keep: (ask: SaleAsk) => void;
  /** What a sale's answer says: a toast, or the refusal in the middle, as its row may be gone. */
  outcome: (name: string, count: number) => (done: SaleOutcome) => string | null;
}

/** `onDone`: something changed, or was found changed. */
export function useSaleAsks({ db, user, seller, explain, onDone }: { db: Db; user: CurrentUser; seller: Buyer; explain: Explain; onDone: () => void }): SaleAskActs {
  const { campaignId, ownerUserId } = seller;
  const { busy, act } = useServiceActs({ db, user, campaignId, explain, offline: SELL_WORDS.offline, onRefused: onDone });
  const outcome: SaleAskActs['outcome'] = (name, count) => (done) => {
    onDone();
    if (done.sold) return SELL_WORDS.sold(name, count);
    explain(done.message, '');
    return null;
  };
  return {
    busy,
    act,
    outcome,
    take: (ask) => {
      const price = ask.price;
      if (price) void act<SaleOutcome>(ask.id, sellInShop.name, () => runCommand(registry, db, user, sellInShop, { seller: { id: seller.id, campaignId, ownerUserId }, ask: ask.id, price }), outcome(ask.name, ask.count));
    },
    keep: (ask) =>
      void act(`keep ${ask.id}`, dropSale.name, () => runCommand(registry, db, user, dropSale, { ask: { id: ask.id, version: ask.version, campaignId, ownerUserId } }), () => {
        onDone();
        return ask.state === 'waiting' ? SELL_WORDS.tookBack : SELL_WORDS.kept(ask.name);
      }),
  };
}
