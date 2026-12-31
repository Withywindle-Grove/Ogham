// What a character sells at a town's shop (#2263; docs/specs/town.md, TWN8; pictures M49 and M114, approved 2026-12-27): each
// thing that they carry, how many, what the shop gives for so many, and Sell; or Ask.
//   * Nothing here says why a thing is an Ask: a thing with hidden facts reads as any other one (L7).
//   * Every sum is the database's own for that count. A sale that finds another sum, or no such thing, changes nothing and
//     says so, and the list is read again.
//   * An ask waits, then has the GM's sum for all of it, which the player takes or not. It comes from the campaign store, as
//     the shop's orders do, and is this character's alone (L8).
import { useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadInventoryAsShown } from '../modules/expedition/magicItemRows.ts';
import type { Denomination } from '../modules/inventory/coinWords.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { shownName } from '../modules/inventory/packView.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { Buyer } from '../modules/requests/townShopBuy.ts';
import { askSale, bringsNothing, loadShopSale, salePrice, sellInShop, type SaleAsk, type SaleOutcome, type SaleRow } from '../modules/requests/townSell.ts';
import type { Coins } from '../modules/requests/townShops.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { Icon } from '../ui/icons.tsx';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { CounterTable, CounterWords, type CounterRow } from '../ui/TownCounter.tsx';
import { ASK_WORDS, SELL_WORDS, standsAt } from './askWords.ts';
import { useLogChanged } from './campaignLog.tsx';
import { NotRead } from './NotRead.tsx';
import { registry } from './services.ts';
import { priceShown, unbroken } from './serviceWords.ts';
import { ShopThing } from './ShopItemPopUp.tsx';
import { MOST_AT_ONCE, RowAct, StateWords } from './ShopTable.tsx';
import { usePlayersScene } from './useCampaignStore.ts';
import { useOpenRead } from './useOpenRead.tsx';
import { useSaleAsks } from './useSaleAsks.tsx';
import './ShopAsk.css';

/** What is on a thing, by name ("Bent"): its player reads the same in the pack. */
const marksOf = (line: InventoryLine | undefined) => (line?.conditions ?? []).map((mark) => mark.name).join(', ');

export function SellPopUp({ db, user, campaignId, shopKey, character, setting, coins, purse, onClose }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The shop's key in the town's names. */
  shopKey: string;
  character: Buyer;
  setting: CampaignSetting | null;
  coins: readonly Denomination[];
  /** The character's coins in words. */
  purse: string | null;
  onClose: () => void;
}) {
  const { sheet, explain } = useBlockedSheet();
  const logChanged = useLogChanged();
  const live = usePlayersScene(db, user.id, campaignId).value?.town.sales;
  const { value: read, failed, again } = useOpenRead(`${campaignId}|${character.id}|${shopKey}`, async () => {
    const [sale, pack] = await Promise.all([loadShopSale(db, { campaignId, who: character.id, key: shopKey }), loadInventoryAsShown(db, campaignId)]);
    if (!sale || !pack) return null;
    return { rows: sale.shop?.rows ?? [], asks: sale.shop?.asks ?? [], lines: new Map(pack.lines.filter((line) => line.actorId === character.id).map((line) => [line.id, line])) };
  });
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [opened, setOpened] = useState<string | null>(null);
  /** The thing that was asked about, over the asks that stood then: it waits until they are read again. */
  const [asked, setAsked] = useState<{ line: string; over: unknown } | null>(null);

  const seller = { id: character.id, campaignId, ownerUserId: character.ownerUserId };
  const asks = (live ?? read?.asks ?? []).filter((ask) => standsAt(ask, character.id, shopKey));
  const { busy, act, outcome, take, keep } = useSaleAsks({
    db,
    user,
    seller,
    explain,
    onDone: () => {
      logChanged();
      again();
    },
  });
  const sell = (row: SaleRow, count: number, price: Coins) =>
    act<SaleOutcome>(row.lineId, sellInShop.name, () => runCommand(registry, db, user, sellInShop, { seller, key: shopKey, lineId: row.lineId, count, price }), outcome(row.name, count));
  const askAbout = (row: SaleRow, count: number) =>
    act(row.lineId, askSale.name, () => runCommand(registry, db, user, askSale, { seller, key: shopKey, lineId: row.lineId, count }), () => {
      setAsked({ line: row.lineId, over: live });
      logChanged();
      return SELL_WORDS.asked(row.name, count);
    });

  const named = (lineId: string, name: string, count = 1): Pick<CounterRow, 'key' | 'name' | 'under' | 'onOpen'> => ({
    key: lineId,
    name,
    under: [count > 1 ? `×${count}` : '', marksOf(read?.lines.get(lineId))].filter(Boolean).join(', '),
    ...(read?.lines.has(lineId) ? { onOpen: () => setOpened(lineId) } : {}),
  });
  const sum = (price: Coins) => <CounterWords words="" price={unbroken(priceShown(coins, price))} />;
  const askRow = (ask: SaleAsk): CounterRow => {
    const letGo = (word: string) => <RowAct icon="cancel" word={word} label={`${word}: ${ask.name}`} busy={busy === `keep ${ask.id}`} onClick={() => keep(ask)} />;
    const price = ask.state === 'offer' ? ask.price : null;
    return {
      ...named(ask.lineId, ask.name, ask.count),
      ...(price
        ? { count: letGo('Keep'), beside: sum(price), act: <RowAct icon="two-coins" word={SELL_WORDS.sell} label={`Sell ${ask.name} ×${ask.count}, ${priceShown(coins, price)}`} busy={busy === ask.id} onClick={() => take(ask)} /> }
        : { beside: <StateWords words={ask.state === 'waiting' ? ASK_WORDS.waiting : ASK_WORDS.notAvailable} />, act: letGo(ask.state === 'waiting' ? 'Take back' : 'Keep') }),
    };
  };
  const saleRow = (row: SaleRow): CounterRow => {
    const most = Math.min(row.count, MOST_AT_ONCE);
    const count = Math.min(counts[row.lineId] ?? 1, most);
    const price = salePrice(row, count);
    const waits = asked?.line === row.lineId && asked.over === live;
    return {
      ...named(row.lineId, row.name),
      count: most > 1 && !waits && (
        <LimitStepper label={row.name} value={count} min={1} max={most} onChange={(next) => setCounts((now) => ({ ...now, [row.lineId]: next }))} atLeast={{ title: '1 at least.' }} atMost={{ title: `${most} at most.`, why: most === row.count ? 'That is all of them.' : 'Sell these, then sell more.' }} />
      ),
      beside: waits ? <StateWords words={ASK_WORDS.waiting} /> : price ? sum(price) : bringsNothing(row, count) && <StateWords words={SELL_WORDS.noCoin} />,
      act: waits ? null : price ? (
        <RowAct icon="two-coins" word={SELL_WORDS.sell} label={`Sell ${row.name} ×${count}, ${priceShown(coins, price)}`} busy={busy === row.lineId} onClick={() => void sell(row, count, price)} />
      ) : bringsNothing(row, count) ? (
        <RowAct icon="two-coins" word={SELL_WORDS.sell} label={`Sell ${row.name} ×${count}, ${SELL_WORDS.noCoin}`} busy={false} onClick={() => explain(SELL_WORDS.tooFew, count < most ? SELL_WORDS.pickMore : '', tappedButton())} />
      ) : (
        <RowAct icon="pointing" word={ASK_WORDS.ask} label={`Ask about ${row.name}${count > 1 ? ` ×${count}` : ''}`} busy={busy === row.lineId} onClick={() => void askAbout(row, count)} />
      ),
    };
  };
  const rows = (read?.rows ?? []).map((row) => {
    const ask = asks.find((one) => one.lineId === row.lineId);
    return ask ? askRow(ask) : saleRow(row);
  });
  // An ask whose thing is not carried any more can still be let go.
  const gone = read ? asks.filter((ask) => !read.rows.some((row) => row.lineId === ask.lineId)).map(askRow) : [];
  const line = opened === null ? undefined : read?.lines.get(opened);

  return (
    <Dialog label={SELL_WORDS.sell} titleIcon={<Icon name="swap-bag" size={24} />} onClose={onClose}>
      <div className="sell">
        {!read && !failed && <SkeletonRows rows={4} label={SELL_WORDS.reading} />}
        {failed && <NotRead what="what you carry" onRetry={again} />}
        {read && rows.length + gone.length === 0 && <p>{SELL_WORDS.nothing}</p>}
        {rows.length + gone.length > 0 && <CounterTable selling title={SELL_WORDS.sell} head={['Item', SELL_WORDS.youGet]} rows={[...rows, ...gone]} />}
        {rows.length + gone.length > 0 && purse !== null && <p className="shop-ask__purse">Purse: {purse}</p>}
      </div>
      <SheetScope.Provider value={false}>
        {line && (
          <ShopThing
            row={{ name: shownName(line.name), note: '', item: { name: line.name, data: { ...line.details, category: line.category, weightCoin: line.weightCoin, slots: line.slots }, ...(line.sourcePackId ? { packId: line.sourcePackId } : {}) }, makeLine: null }}
            setting={setting}
            more={marksOf(line) ? [{ label: 'Modifiers', value: marksOf(line) }] : []}
            onClose={() => setOpened(null)}
          />
        )}
        {sheet}
      </SheetScope.Provider>
    </Dialog>
  );
}
