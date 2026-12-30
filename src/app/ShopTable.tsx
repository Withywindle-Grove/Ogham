// The table of a town's shop (#2259; pictures M138 and sw-2259): the name opens the details, then the stock, the count
// and the button that pays. A row with no price to pay, or out of stock, has neither; its price stands small under the
// stock. One make's rows at a time: the caller picks them. Ask (#2261) takes the button's place in such a row.
import { priceWords, type Denomination } from '../modules/inventory/coinWords.ts';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { PriceButton } from '../ui/PriceButton.tsx';
import { CounterTable, CounterWords } from '../ui/TownCounter.tsx';
import { SHOP_WORDS, type ShopRow } from './shopRows.ts';

export const MOST_AT_ONCE = 99;

/** In stock, or not, and the price that no button shows. */
export function StockWords({ row, coins }: { row: ShopRow; coins: readonly Denomination[] }) {
  const price = row.price ? (row.inStock ? '' : priceWords(coins, row.price)) : row.bookPrice;
  return <CounterWords words={row.inStock ? SHOP_WORDS.inStock : SHOP_WORDS.notInStock} price={price} />;
}

/** How many to buy, 1 to 99. */
export function BuyCount({ name, value, onChange }: { name: string; value: number; onChange: (count: number) => void }) {
  return <LimitStepper label={name} value={value} min={1} max={MOST_AT_ONCE} onChange={onChange} atLeast={{ title: '1 at least.' }} atMost={{ title: `${MOST_AT_ONCE} at most.`, why: 'Buy these, then buy more.' }} />;
}

/** The price of the whole count; one of no coins at all has no coin words, and is free. */
export const priceOf = (coins: readonly Denomination[], row: ShopRow, count: number): string => priceWords(coins, row.price, count) || 'Free';

export function ShopTable({ title, rows, coins, countOf, onCount, onOpen, onBuy, paying }: {
  title: string;
  rows: readonly ShopRow[];
  coins: readonly Denomination[];
  countOf: (row: ShopRow) => number;
  onCount: (row: ShopRow, count: number) => void;
  onOpen: (row: ShopRow) => void;
  onBuy: (row: ShopRow) => void;
  /** The row whose purchase is on its way. */
  paying: string | null;
}) {
  return (
    <CounterTable
      title={title}
      head={['Item', 'Stock']}
      rows={rows.map((row) => {
        const pays = row.inStock && row.price !== null;
        const count = countOf(row);
        return {
          key: row.id,
          name: row.name,
          onOpen: () => onOpen(row),
          beside: <StockWords row={row} coins={coins} />,
          count: pays && <BuyCount name={row.name} value={count} onChange={(next) => onCount(row, next)} />,
          act: pays && <PriceButton wide name={row.name} count={count} price={priceOf(coins, row, count)} busy={paying === row.id} onClick={() => onBuy(row)} />,
        };
      })}
    />
  );
}
