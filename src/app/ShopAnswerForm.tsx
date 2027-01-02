// What the GM fills in to answer an ask at a town's shop (#2261 to #2263; docs/specs/town.md, TWN8; pictures M43, M52 and
// M140): a price, with a number for each of the setting's coins as in the shop's own price form (GmShopForm.tsx), and when
// it is ready: Now, or Later and a number of days. The answers for a thing, for an ask in words and for a sale share it.
import { useId, useState } from 'react';
import type { Denomination } from '../modules/inventory/coinWords.ts';
import type { Coins } from '../modules/requests/townShops.ts';
import { ButtonRow } from '../ui/ButtonRow.tsx';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { TypedStepper } from '../ui/parts.tsx';
import { ANSWER_WORDS } from './askWords.ts';
import { daysWords } from './leftItemWords.ts';
import { bump } from './MakeItemSheet.tsx';
import './ShopAsk.css';

/** As the price in the GM's shop. */
const MOST_COINS = 999_999;
const MOST_DAYS = 999;
/** Four digits or more is a long number. */
const LONG = 1000;

export interface TypedPrice {
  typed: Readonly<Record<string, string>>;
  /** The coins whose number is long when the form opens: a plain box, without − and + (std-38). */
  long: ReadonlySet<string>;
  type: (coin: string, words: string) => void;
  /** The price as it stands, or what is wrong with it. */
  read: () => { price: Coins } | { problem: string };
}

/** `usual`: what the numbers start at; null: empty. */
export function useTypedPrice(coins: readonly Denomination[], usual: Coins | null, onType: () => void = () => undefined): TypedPrice {
  const [typed, setTyped] = useState<Record<string, string>>(() => Object.fromEntries(coins.map(({ key }) => [key, usual ? String(usual[key] ?? 0) : ''])));
  const [long] = useState(() => new Set(coins.flatMap(({ key }) => ((usual?.[key] ?? 0) >= LONG ? [key] : []))));
  return {
    typed,
    long,
    type: (coin, words) => {
      onType();
      setTyped((now) => ({ ...now, [coin]: words }));
    },
    read: () => {
      const words = coins.map(({ key }) => [key, (typed[key] ?? '').trim()] as const);
      if (words.every(([, word]) => word === '')) return { problem: ANSWER_WORDS.numberFirst };
      if (words.some(([, word]) => !/^\d*$/.test(word) || Number(word) > MOST_COINS)) return { problem: ANSWER_WORDS.wholeNumber(MOST_COINS) };
      const some = words.flatMap(([key, word]) => (Number(word) > 0 ? [[key, Number(word)] as const] : []));
      // Of no coins at all is free: the database takes no empty price.
      return { price: some.length > 0 ? Object.fromEntries(some) : { [coins[0]!.key]: 0 } };
    },
  };
}

export function PriceFields({ coins, price }: { coins: readonly Denomination[]; price: TypedPrice }) {
  const id = useId();
  return (
    <div className="answer-price" role="group" aria-label="Price">
      {coins.map((coin) => {
        const label = coin.pluralName ?? coin.label;
        return (
          <div key={coin.key} className="answer-price__row">
            <label htmlFor={`${id}-${coin.key}`}>{label}</label>
            {price.long.has(coin.key) ? (
              <input id={`${id}-${coin.key}`} className="field__input answer-price__long" inputMode="numeric" autoComplete="off" aria-label={label} placeholder="0" value={price.typed[coin.key] ?? ''} onChange={(event) => price.type(coin.key, event.target.value)} />
            ) : (
              <TypedStepper id={`${id}-${coin.key}`} label={label} placeholder="0" wide value={price.typed[coin.key] ?? ''} onChange={(words) => price.type(coin.key, words)} onStep={(by) => price.type(coin.key, bump(price.typed[coin.key] ?? '', by, 0, MOST_COINS))} />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** `days`: 0 is Now. */
export function ReadyFields({ days, onDays }: { days: number; onDays: (days: number) => void }) {
  // Later comes back with the days that stood.
  const [later, setLater] = useState(days || 7);
  const set = (next: number) => {
    setLater(next);
    onDays(next);
  };
  return (
    <div className="answer-ready">
      <span className="answer-ready__label" aria-hidden="true">
        Ready
      </span>
      <div className="answer-ready__when">
        <ButtonRow
          label="Ready"
          options={[
            { value: 'now', label: 'Now' },
            { value: 'later', label: 'Later' },
          ]}
          value={days === 0 ? 'now' : 'later'}
          onChange={(value) => onDays(value === 'now' ? 0 : later)}
        />
        {days > 0 && <LimitStepper label="days until it is ready" value={days} min={1} max={MOST_DAYS} figure={daysWords(days)} atLeast={{ title: '1 day at least.', why: 'For today, choose Now.' }} atMost={{ title: `${MOST_DAYS} days is the most.` }} onChange={set} />}
      </div>
    </div>
  );
}
