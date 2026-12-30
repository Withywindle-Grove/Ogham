// What a player's tap on an ask at a town's shop does (#2261; docs/specs/town.md, TWN8; pictures M45, M48 and M53): order it,
// let it go, or buy it at the agreed price; and a new ask. The shop's table, its pop-up and the notice on the Scene share it.
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { priceWords, type Denomination } from '../modules/inventory/coinWords.ts';
import { askInShop, dropShopAsk, orderShopAsk, type ShopAsk, type ShopAsking, type ShopAskingInWords } from '../modules/requests/townOrders.ts';
import { buyInShop, type Buyer, type PurchaseOutcome } from '../modules/requests/townShopBuy.ts';
import { ASK_WORDS, askName } from './askWords.ts';
import { useLogChanged } from './campaignLog.tsx';
import type { Explain } from './eyeTaps.tsx';
import { registry } from './services.ts';
import { SHOP_WORDS } from './shopRows.ts';
import { useServiceActs } from './useServiceActs.tsx';

export interface ShopAskActs {
  /** The ask whose tap waits for its answer. */
  busy: string | null;
  /** A new ask; `key`: the tapped row's. `name`: '' for one in words. */
  ask: (key: string, asked: ShopAsking | ShopAskingInWords, name: string, after: () => void) => void;
  order: (ask: ShopAsk) => void;
  drop: (ask: ShopAsk) => void;
  buy: (ask: ShopAsk) => void;
}

/** `onDone`: the tap changed the ask, or found it changed: a pop-up of it closes. */
export function useShopAsks({ db, user, character, coins, explain, onDone }: { db: Db; user: CurrentUser; character: Buyer; coins: readonly Denomination[]; explain: Explain; onDone: () => void }): ShopAskActs {
  const logChanged = useLogChanged();
  const { campaignId, ownerUserId } = character;
  const { busy, act } = useServiceActs({ db, user, campaignId, explain, offline: ASK_WORDS.offline, onRefused: logChanged });
  const refTo = ({ id, version }: ShopAsk) => ({ id, version, campaignId, ownerUserId });
  const done = (words: string | null) => {
    logChanged();
    onDone();
    return words;
  };
  return {
    busy,
    ask: (key, asked, name, after) =>
      void act(key, askInShop.name, () => runCommand(registry, db, user, askInShop, asked), () => {
        after();
        return done(ASK_WORDS.asked(name));
      }),
    order: (ask) => void act(ask.id, orderShopAsk.name, () => runCommand(registry, db, user, orderShopAsk, { ask: refTo(ask) }), () => done(ASK_WORDS.ordered(ask.name))),
    drop: (ask) => void act(`drop ${ask.id}`, dropShopAsk.name, () => runCommand(registry, db, user, dropShopAsk, { ask: refTo(ask) }), () => done(ASK_WORDS.dropped(ask.state, askName(ask)))),
    buy: (ask) => {
      const price = ask.price;
      if (!price) return;
      void act<PurchaseOutcome>(
        ask.id,
        buyInShop.name,
        () => runCommand(registry, db, user, buyInShop, { buyer: { id: character.id, campaignId, ownerUserId }, ask: ask.id, price }),
        (bought, button) => {
          if (bought.bought) return done(SHOP_WORDS.bought(ask.name, ask.count));
          if (bought.why === 'coins') {
            explain(SHOP_WORDS.missing(priceWords(coins, bought.missing)), '', button);
            return null;
          }
          explain(bought.message, '');
          return done(null);
        },
      );
    },
  };
}
