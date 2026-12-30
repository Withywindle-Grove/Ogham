// The Stored coins tab of the money changer's pop-up (#2268; docs/specs/town.md, TWN10, "Stored", "Deposit", "Withdraw";
// M80, M135, M136, M142; twn-42, twn-49, twn-68, twn-77): what is stored, coin by coin; Deposit and Withdraw change these
// rows in place, and Back brings them again. With no fee due the coins move at the tap. With one the GM is asked, and until
// they confirm "Waiting for the GM" stands here, with Cancel. The sums are `takeOutSum`'s, and the database works each out
// again. Only the character's player and the GM read any of it (L9).
import { useState } from 'react';
import { runCommand } from '../core/commands.ts';
import { coinLine, type Denomination } from '../modules/inventory/coinWords.ts';
import type { Coins } from '../modules/inventory/purse.ts';
import { percent } from '../modules/library/percent.ts';
import { askCoins, cancelCoins, storeCoins, takeCoins, takeOutSum, type CoinStore, type StoredDeposit, type StoredFee, type StoredRequest, type StoreOutcome } from '../modules/requests/storedCoins.ts';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { Icon } from '../ui/icons.tsx';
import type { MoneyChangerProps } from './MoneyChangerPopUp.tsx';
import { amountOf, CoinCount, coinsWith, countStops, PurseLine, readCount, SumRow, SumRows, useCoinTap } from './moneyChangerParts.tsx';
import { registry } from './services.ts';

export type StoreStep = 'deposit' | 'withdraw';
/** "The fee, 10%"; an amount has no percent. */
export const feeWords = (fee: StoredFee, words = 'The fee') => (fee && 'share' in fee ? `${words}, ${percent(fee.share)}` : words);
const total = (deposits: readonly StoredDeposit[] = []) => deposits.reduce((all, deposit) => all + deposit.count, 0);
const anyOf = (coins: Coins) => Object.values(coins).some((n) => n > 0);

interface Props extends Pick<MoneyChangerProps, 'db' | 'user' | 'who' | 'changerKey'> {
  store: CoinStore;
  purse: Coins;
  denominations: readonly Denomination[];
  /** The clock's seconds as the campaign's day. */
  dayOf: (seconds: number) => number;
  read: () => void;
}

export function StoredCoins({ step, onStep, ...props }: Props & { step: StoreStep | null; onStep: (step: StoreStep | null) => void }) {
  const { request } = props.store;
  if (request) return <Waiting {...props} request={request} />;
  if (step) return <Move key={step} {...props} step={step} onDone={() => onStep(null)} />;
  return <Held {...props} onStep={onStep} />;
}

function Held({ store, purse, denominations, dayOf, onStep }: Props & { onStep: (step: StoreStep) => void }) {
  const held = coinsWith(denominations, store.worths).filter((coin) => total(store.coins[coin.key]) > 0);
  return (
    <>
      {held.length === 0 && <p className="money-changer__quiet">No coins stored.</p>}
      {held.map((coin) => {
        const deposits = store.coins[coin.key]!;
        const all = total(deposits);
        const now = takeOutSum(store, coin.key, all);
        const fee = 'fee' in now ? now.fee : {};
        // The day from which all of them are free; null while one never is.
        const last = deposits.some((d) => d.freeAt === null) ? null : Math.max(...deposits.map((d) => d.freeAt!));
        return (
          <SumRows key={coin.key}>
            <SumRow words="Stored" strong>
              {amountOf(coin, all)}
            </SumRow>
            <SumRow words="Since">{`Day ${dayOf(Math.min(...deposits.map((d) => d.since)))}`}</SumRow>
            {anyOf(fee) && <SumRow words={feeWords(store.fee, 'The fee to take them out now')}>{coinLine(denominations, fee)}</SumRow>}
            {anyOf(fee) && last !== null && <SumRow words="No fee from">{`Day ${dayOf(last)}`}</SumRow>}
          </SumRows>
        );
      })}
      <PurseLine denominations={denominations} coins={purse} />
      <div className="dialog__actions">
        {held.length > 0 && (
          <button type="button" className="button-secondary" onClick={() => onStep('withdraw')}>
            Withdraw
          </button>
        )}
        <button type="button" className="button-primary" onClick={() => onStep('deposit')}>
          Deposit
        </button>
      </div>
    </>
  );
}

function Move({ db, user, who, changerKey, store, purse, denominations, read, step, onDone }: Props & { step: StoreStep; onDone: () => void }) {
  const out = step === 'withdraw';
  const coins = coinsWith(denominations, store.worths);
  const coinOf = (key: string) => coins.find((coin) => coin.key === key);
  const storedOf = (key: string) => total(store.coins[key]);
  const [coin, setCoin] = useState(() => coins.find((c) => (out ? storedOf(c.key) : (purse[c.key] ?? 0)) > 0)?.key ?? coins[0]?.key ?? '');
  // A withdrawal starts at all of that coin, a deposit at 0.
  const [text, setText] = useState(() => String(out ? storedOf(coin) : 0));
  const [refused, setRefused] = useState<string | null>(null);
  const { tap, saving, sheet } = useCoinTap({ db, user, campaignId: who.campaignId, read });

  const stored = storedOf(coin);
  const has = out ? stored : (purse[coin] ?? 0);
  const haveWords = (n: number) => `You have ${amountOf(coinOf(coin), n)}${out ? ' stored' : ''}.`;
  const most = { count: has, words: haveWords(has) };
  const count = readCount(text);
  const sum = out && count ? takeOutSum(store, coin, count) : null;
  const made = sum && !('no' in sum) ? sum : null;
  const fee = made?.fee ?? {};
  const stops = countStops(count, most) ?? (sum && 'no' in sum ? 'No coins make the rest of that. Change another number.' : null);
  const typed = (next: string) => (setText(next), setRefused(null));

  async function move(button: Element) {
    const input = { who, key: changerKey, coin, count: count! };
    const words = amountOf(coinOf(coin), count ?? 0);
    const command = !out ? storeCoins : anyOf(fee) ? askCoins : takeCoins;
    const said = (outcome: StoreOutcome) => (!outcome.done || command === askCoins ? null : out ? `Took out ${words}.` : `Stored ${words}.`);
    const send = () => (!out ? runCommand(registry, db, user, storeCoins, input) : anyOf(fee) ? runCommand(registry, db, user, askCoins, { ...input, seen: fee }) : runCommand(registry, db, user, takeCoins, input));
    const outcome = await tap(command.name, button, stops, send, said, setRefused);
    if (!outcome) return;
    if (outcome.done) return onDone();
    setRefused(outcome.why === 'coins' ? haveWords(outcome.has) : outcome.message);
  }

  return (
    <>
      <CoinCount word={out ? 'Withdraw' : 'Deposit'} coins={coins} coin={coin} onCoin={(key) => (setCoin(key), typed(out ? String(storedOf(key)) : text))} text={text} onText={typed} most={most} />
      <SumRows>
        <SumRow words="Stored now">{amountOf(coinOf(coin), stored)}</SumRow>
        {out && anyOf(fee) && <SumRow words={feeWords(store.fee)}>{coinLine(denominations, fee)}</SumRow>}
        <SumRow words={out ? 'You get' : 'Stored after'} strong>
          {out ? (made && anyOf(made.get) ? coinLine(denominations, made.get) : amountOf(coinOf(coin), 0)) : amountOf(coinOf(coin), stored + (count ?? 0))}
        </SumRow>
      </SumRows>
      <PurseLine denominations={denominations} coins={purse} />
      {refused && <ErrorLine>{refused}</ErrorLine>}
      <div className="dialog__actions">
        <button type="button" className="button-primary" aria-busy={saving} onClick={(event) => void move(event.currentTarget)}>
          {out ? 'Withdraw' : 'Deposit'}
        </button>
      </div>
      {sheet}
    </>
  );
}

function Waiting({ db, user, who, store, purse, denominations, read, request }: Props & { request: StoredRequest }) {
  const [refused, setRefused] = useState<string | null>(null);
  const { tap, saving, sheet } = useCoinTap({ db, user, campaignId: who.campaignId, read });
  const { sum } = request;
  const words = amountOf(denominations.find((coin) => coin.key === request.coin), request.count);
  const cancel = (button: Element) =>
    tap(
      cancelCoins.name, button, null,
      () => runCommand(registry, db, user, cancelCoins, { request: { id: request.id, campaignId: who.campaignId, ownerUserId: who.ownerUserId } }),
      () => `Cancelled. ${words} ${request.count === 1 ? 'stays' : 'stay'} stored.`,
      setRefused,
    );
  return (
    <>
      <SumRows>
        <SumRow words="You take out">{words}</SumRow>
        {sum && anyOf(sum.fee) && <SumRow words={feeWords(store.fee)}>{coinLine(denominations, sum.fee)}</SumRow>}
        {sum && (
          <SumRow words="You get" strong>
            {anyOf(sum.get) ? coinLine(denominations, sum.get) : '0'}
          </SumRow>
        )}
      </SumRows>
      {!sum && <p>{FEWER}</p>}
      <p className="money-changer__waits">
        <Icon name="hourglass" size={24} />
        Waiting for the GM
      </p>
      <PurseLine denominations={denominations} coins={purse} />
      {refused && <ErrorLine>{refused}</ErrorLine>}
      <div className="dialog__actions">
        <button type="button" className="button-secondary" aria-busy={saving} onClick={(event) => void cancel(event.currentTarget)}>
          <Icon name="cancel" size={20} />
          Cancel
        </button>
      </div>
      {sheet}
    </>
  );
}
/** A request that the coins there no longer cover. */
const FEWER = 'Fewer coins are stored now than that. Cancel, and ask again.';
