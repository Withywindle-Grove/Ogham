// The money changer for a player (#2266; docs/specs/town.md, TWN10; M79, approved 2026-12-27; ts-58, ts-60): from which
// coin, how many, into which coin; what goes, the fee and what comes; one button. The sum is `changeSum`'s, and the
// database works it out again: with another fee nothing changes, and the lines show the new one. It reads its data when it
// opens, and again after each tap. A change is no purchase, so its button keeps its word (twn-64).
// Where the setting stores coins too, the pop-up has a second tab, Stored coins (#2268; StoredCoins.tsx); with one of the
// two there are no tabs.
import { useCallback, useState } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { readClock } from '../modules/expedition/clock.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { coinLine, denominationsOf, type Denomination } from '../modules/inventory/coinWords.ts';
import { loadPurse, type Coins } from '../modules/inventory/purse.ts';
import { percent } from '../modules/library/percent.ts';
import { changeCoins, changeSum, loadMoneyChanger, type MoneyChanger, type NoChange } from '../modules/requests/moneyChanger.ts';
import { loadStoredCoins, type CoinStore } from '../modules/requests/storedCoins.ts';
import type { Buyer } from '../modules/requests/townShopBuy.ts';
import { ButtonRow } from '../ui/ButtonRow.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { Icon } from '../ui/icons.tsx';
import { useVersionOf } from './campaignLog.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { useLiveRead } from './liveRead.ts';
import { amountOf, ChangerDialog, CoinCount, CoinPick, coinsWith, countStops, NotRead, PurseLine, readCount, SumRow, SumRows, useCoinTap } from './moneyChangerParts.tsx';
import { registry } from './services.ts';
import { StoredCoins, type StoreStep } from './StoredCoins.tsx';

export interface MoneyChangerProps {
  db: Db;
  user: CurrentUser;
  /** The character whose coins they are, in the town where they are. */
  who: Buyer;
  /** The money changer's key in the town's names (`TownName.key`), and its name there. */
  changerKey: string;
  name: string;
  /** The GM's view as this player. */
  asPlayer?: string;
  onClose: () => void;
}
interface Read {
  changer: MoneyChanger | null;
  store: CoinStore | null;
  dayOf: (seconds: number) => number;
  purse: Coins;
  denominations: Denomination[];
}
const same = <T,>(value: T): T => value;

type Tab = 'change' | 'stored';
const TABS = [
  { value: 'change', label: 'Change coins', icon: 'two-coins' },
  { value: 'stored', label: 'Stored coins', icon: 'swap-bag' },
] as const;

export function MoneyChangerPopUp({ db, user, who, changerKey, name, asPlayer, onClose }: MoneyChangerProps) {
  const { campaignId, id } = who;
  const load = useCallback(async (): Promise<Read | null> => {
    const at = { campaignId, who: id, key: changerKey };
    const [read, stored, purse, setting, settings] = await Promise.all([
      loadMoneyChanger(db, at, asPlayer), loadStoredCoins(db, at, asPlayer), loadPurse(db, campaignId, id), loadCampaignSetting(db, user.id, campaignId), loadCampaignSettings(db, campaignId),
    ]).catch(() => [null, null, null, null, null]);
    if (!read || !stored || !purse || !setting || !settings) return null;
    const units = campaignUnits(settings, setting.rulesSets);
    return { changer: read.changer, store: stored.store, dayOf: (seconds) => readClock(seconds, units).day, purse, denominations: denominationsOf(setting.rulesSets) };
  }, [db, user.id, campaignId, id, changerKey, asPlayer]);
  const { value, failed, read } = useLiveRead({ load, hold: same<Read>, active: true, version: useVersionOf('storedCoins') });
  const [picked, setPicked] = useState<Tab>('change');
  const [step, setStep] = useState<StoreStep | null>(null);

  const changer = value?.changer?.changing ? value.changer : null;
  const store = value?.store ?? null;
  const tab = changer && store ? picked : store ? 'stored' : 'change';
  const shared = { db, user, who, changerKey, read };
  return (
    <ChangerDialog title={value?.changer?.name || name} onBack={tab === 'stored' && store && step && !store.request ? () => setStep(null) : undefined} onClose={onClose}>
      {changer && store && <ButtonRow label="Money changer" options={TABS} value={tab} onChange={(next) => (setPicked(next), setStep(null))} />}
      {!value ? (
        <NotRead what="the money changer" failed={failed} onAgain={read} />
      ) : tab === 'stored' && store ? (
        <StoredCoins {...shared} store={store} purse={value.purse} denominations={value.denominations} dayOf={value.dayOf} step={step} onStep={setStep} />
      ) : changer ? (
        <ChangeCoins {...shared} changer={changer} purse={value.purse} denominations={value.denominations} />
      ) : (
        <p className="money-changer__quiet">Nobody changes coins here now.</p>
      )}
    </ChangerDialog>
  );
}

const NO_SUM: Record<Exclude<NoChange, 'small'>, string> = { coin: 'Pick another coin.', rest: 'No coins make the rest of that. Change another number.' };

export function ChangeCoins({ db, user, who, changerKey, changer, purse, denominations, read }: Pick<MoneyChangerProps, 'db' | 'user' | 'who' | 'changerKey'> & { changer: MoneyChanger; purse: Coins; denominations: readonly Denomination[]; read: () => void }) {
  const coins = coinsWith(denominations, changer.worths);
  const coinOf = (key: string) => coins.find((coin) => coin.key === key);
  // It opens on the least coin in the purse: small coins are what a purse has too many of.
  const [from, setFrom] = useState(() => [...coins].sort((a, b) => changer.worths[a.key]! - changer.worths[b.key]!).find((coin) => (purse[coin.key] ?? 0) > 0)?.key ?? coins[0]?.key ?? '');
  const [wanted, setWanted] = useState('');
  const [text, setText] = useState('0');
  const [refused, setRefused] = useState<string | null>(null);
  /** The fee of a refusal, until the next read is in. */
  const [told, setTold] = useState<{ on: MoneyChanger; share: number } | null>(null);
  const { tap, saving, sheet } = useCoinTap({ db, user, campaignId: who.campaignId, read });

  const others = coins.filter((coin) => coin.key !== from);
  // Into the next coin of the setting's list, until one is picked.
  const into = others.some((coin) => coin.key === wanted) ? wanted : ((others.find((coin) => coins.indexOf(coin) > coins.findIndex((c) => c.key === from)) ?? others.at(-1))?.key ?? '');
  const share = told?.on === changer ? told.share : changer.fee;
  const has = purse[from] ?? 0;
  const most = { count: has, words: `You have ${amountOf(coinOf(from), has)}.` };
  const count = readCount(text);
  const sum = count ? changeSum(changer.worths, from, count, into, share) : null;
  const made = sum && !('no' in sum) ? sum : null;
  const said = (sumOf: Coins, coin: string) => (Object.values(sumOf).some((n) => n > 0) ? coinLine(denominations, sumOf) : amountOf(coinOf(coin), 0));
  const stops = countStops(count, most) ?? (sum && 'no' in sum ? (sum.no === 'small' ? `That is less than ${amountOf(coinOf(into), 1)}.` : NO_SUM[sum.no]) : null);
  const typed = (next: string) => {
    setText(next);
    setRefused(null);
  };

  async function change(button: Element) {
    const give = said({ [from]: count ?? 0 }, from);
    const done = await tap(
      changeCoins.name, button, stops,
      () => runCommand(registry, db, user, changeCoins, { who, key: changerKey, from, count: count!, into, seen: made! }),
      (value) => (value.changed ? `Changed ${give} into ${said(made!.get, into)}.` : null),
      setRefused,
    );
    if (!done) return;
    if (done.changed) return setText('0');
    if (done.why === 'fee') setTold({ on: changer, share: done.share });
    setRefused(done.why === 'coins' ? `You have ${amountOf(coinOf(from), done.has)}.` : done.message);
  }

  return (
    <>
      <CoinCount word="Change" coins={coins} coin={from} onCoin={(key) => (setFrom(key), typed(text))} text={text} onText={typed} most={most} />
      <div className="money-changer__into">
        <span className="money-changer__word" aria-hidden="true">
          Into
        </span>
        <CoinPick label="Into which coin" coins={others} value={into} onChange={(key) => (setWanted(key), setRefused(null))} />
      </div>
      <SumRows>
        <SumRow words="You give">{said({ [from]: count ?? 0 }, from)}</SumRow>
        {share > 0 && <SumRow words={`The fee, ${percent(share)}`}>{said(made?.fee ?? {}, into)}</SumRow>}
        <SumRow words="You get" strong>
          {said(made?.get ?? {}, into)}
        </SumRow>
      </SumRows>
      <PurseLine denominations={denominations} coins={purse} />
      {refused && <ErrorLine>{refused}</ErrorLine>}
      <div className="dialog__actions">
        <button type="button" className="button-primary" aria-label={made ? `Change coins: ${said(made.give, from)} into ${said(made.get, into)}` : undefined} aria-busy={saving} onClick={(event) => void change(event.currentTarget)}>
          <Icon name="two-coins" size={24} />
          Change coins
        </button>
      </div>
      {sheet}
    </>
  );
}
