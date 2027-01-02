// The table of a town's shop (#2259; pictures M138 and sw-2259): the name opens the details, then the stock, the count
// and the button that pays. A row with no price to pay, or out of stock, has no count, and Ask in the button's place
// (#2261); its price stands small under the stock. One make's rows at a time: the caller picks them. What the reader's
// character asked for or ordered here stands first (L8: their own alone).
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { priceWords, type Denomination } from '../modules/inventory/coinWords.ts';
import type { ShopAsk } from '../modules/requests/townOrders.ts';
import { Icon } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { PriceButton } from '../ui/PriceButton.tsx';
import { CounterTable, CounterWords, type CounterRow } from '../ui/TownCounter.tsx';
import { ASK_WORDS, askName, paysNow, readyLine } from './askWords.ts';
import { unbroken } from './serviceWords.ts';
import { SHOP_WORDS, type ShopRow } from './shopRows.ts';
import type { ShopAskActs } from './useShopAsks.tsx';

export const MOST_AT_ONCE = 99;

/** In stock, or not, and the price that no button shows. */
export function StockWords({ row, coins }: { row: ShopRow; coins: readonly Denomination[] }) {
  const price = row.price ? (row.inStock ? '' : priceWords(coins, row.price)) : row.bookPrice;
  return <CounterWords words={row.inStock ? SHOP_WORDS.inStock : SHOP_WORDS.notInStock} price={unbroken(price)} />;
}

/** How many to buy, 1 to 99. */
export function BuyCount({ name, value, onChange }: { name: string; value: number; onChange: (count: number) => void }) {
  return <LimitStepper label={name} value={value} min={1} max={MOST_AT_ONCE} onChange={onChange} atLeast={{ title: '1 at least.' }} atMost={{ title: `${MOST_AT_ONCE} at most.`, why: 'Buy these, then buy more.' }} />;
}

/** The price of the whole count; one of no coins at all has no coin words, and is free. */
export const priceOf = (coins: readonly Denomination[], row: ShopRow, count: number): string => priceWords(coins, row.price, count) || 'Free';

/** A button of a counter's table that pays nothing: Ask, Order. As wide as those that pay. `label`: what a screen reader hears. */
export function RowAct({ icon, word, label, busy = false, main = false, onClick }: { icon: SetIconName; word: string; label: string; busy?: boolean; main?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={main ? 'button-primary shop-row__main' : 'button-secondary shop-row__act'} aria-label={label} aria-busy={busy || undefined} onClick={onClick}>
      <Icon name={icon} size={24} />
      {word}
    </button>
  );
}

/** A state in place of the stock; its words may wrap. */
export const StateWords = ({ words, price }: { words: string; price?: string }) => (
  <span className="shop-row__state">
    <CounterWords words={words} price={price ?? ''} />
  </span>
);

export function ShopTable({ title, rows, orders, coins, units, countOf, onCount, onOpen, onBuy, onAsk, onOpenAsk, asks, asked, paying }: {
  title: string;
  rows: readonly ShopRow[];
  /** The character's own asks and orders of this table, the first asked first. */
  orders: readonly ShopAsk[];
  coins: readonly Denomination[];
  units: TimeUnits | null;
  countOf: (row: ShopRow) => number;
  onCount: (row: ShopRow, count: number) => void;
  onOpen: (row: ShopRow) => void;
  onBuy: (row: ShopRow) => void;
  onAsk: (row: ShopRow) => void;
  onOpenAsk: (ask: ShopAsk) => void;
  asks: ShopAskActs;
  /** The row that was asked for a moment ago, until its ask is read. */
  asked: string | null;
  /** The row whose purchase, or whose ask, is on its way. */
  paying: string | null;
}) {
  const orderRow = (ask: ShopAsk): CounterRow => {
    const pays = paysNow(ask);
    const name = askName(ask);
    const price = priceWords(coins, ask.price) || (ask.price ? 'Free' : '');
    const state = ask.state === 'waiting' ? ASK_WORDS.waiting : ask.state === 'notAvailable' ? ASK_WORDS.notAvailable : readyLine(ask, units);
    return {
      key: ask.id,
      name,
      under: [ask.make?.name, ask.count > 1 ? `×${ask.count}` : ''].filter(Boolean).join(', '),
      onOpen: () => onOpenAsk(ask),
      beside: <StateWords words={state} price={pays ? '' : price} />,
      act: pays ? (
        <PriceButton wide name={name} count={ask.count} price={price} busy={asks.busy === ask.id} onClick={() => asks.buy(ask)} />
      ) : ask.state === 'offer' ? (
        <RowAct icon="check-mark" word="Order" label={`Order ${name}`} onClick={() => onOpenAsk(ask)} />
      ) : ask.state === 'notAvailable' ? (
        <RowAct icon="cancel" word="Leave it" label={`Leave ${name}`} busy={asks.busy === `drop ${ask.id}`} onClick={() => asks.drop(ask)} />
      ) : null,
    };
  };
  const shopRow = (row: ShopRow): CounterRow => {
    const pays = row.inStock && row.price !== null;
    const count = countOf(row);
    return {
      key: row.id,
      name: row.name,
      onOpen: () => onOpen(row),
      beside: asked === row.id ? <StateWords words={ASK_WORDS.waiting} /> : <StockWords row={row} coins={coins} />,
      count: pays && <BuyCount name={row.name} value={count} onChange={(next) => onCount(row, next)} />,
      act: pays ? (
        <PriceButton wide name={row.name} count={count} price={priceOf(coins, row, count)} busy={paying === row.id} onClick={() => onBuy(row)} />
      ) : asked === row.id ? null : (
        <RowAct icon="pointing" word={ASK_WORDS.ask} label={`Ask for ${row.name}`} busy={paying === row.id} onClick={() => onAsk(row)} />
      ),
    };
  };
  return <CounterTable title={title} head={['Item', 'Stock']} rows={[...orders.map(orderRow), ...rows.map(shopRow)]} />;
}
