// A shop of a town as a player's character stands in it (#2259; docs/specs/town.md, TWN7 and TWN8; twn-44; mockups M42,
// M44, M81, M89, M113, M121 to M123 and M138, approved 2026-12-27 and 28; the look: sw-2259 of 28 Dec): the place's shown
// words, who is here, the makes, the table with the count and the button that pays, the purse, Leave.
//   * The shop is read when the pop-up opens. A place's words, who is here and the purse come from the campaign store.
//   * Every price is the database's; the device words it, that many times over (`priceWords`), and never works one out.
//   * A purchase that the database refuses changes nothing: the row takes the price or the stock of the answer.
//   * Nothing here is kept on the device after the pop-up closes, and nothing says that more exists (L6, L7).
//   * A row with no price, or out of stock, has Ask (#2261). What this character asked for or ordered stands first in its
//     table, from the campaign store, so the GM's answer comes in by itself; nobody else's is in that read (L8).
//   * At the foot: Sell (#2263) and Ask for another item, in the player's own words (#2262).
import { useEffect, useMemo, useState } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { playersBookOf } from '../modules/expedition/playersBook.ts';
import { coinLine, denominationsOf, priceWords } from '../modules/inventory/coinWords.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { ShopAsk } from '../modules/requests/townOrders.ts';
import { buyInShop, type Buyer } from '../modules/requests/townShopBuy.ts';
import { loadOpenShop, type OpenShop } from '../modules/requests/townShops.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { PlayersBookRows } from '../ui/BookRows.tsx';
import { BookTable } from '../ui/BookTable.tsx';
import { ButtonRow } from '../ui/ButtonRow.tsx';
import { useOnline } from '../ui/creation.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { Icon } from '../ui/icons.tsx';
import { isSetIconName } from '../ui/iconSet.ts';
import { tappedButton } from '../ui/onScreen.ts';
import { SkeletonRows } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { TownCounter } from '../ui/TownCounter.tsx';
import { AskInWords } from './AskInWords.tsx';
import { ASK_WORDS, SELL_WORDS, standsAt } from './askWords.ts';
import { useLogChanged } from './campaignLog.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { SellPopUp } from './SellPopUp.tsx';
import { registry } from './services.ts';
import { ShopAskPopUp } from './ShopAskPopUp.tsx';
import { ShopItemPopUp } from './ShopItemPopUp.tsx';
import { rowAfter, SHOP_WORDS, shopRows, whoIsHere, type ShopRow } from './shopRows.ts';
import { ShopTable } from './ShopTable.tsx';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import { usePack, usePlayersScene } from './useCampaignStore.ts';
import { useOneAtATime } from './useOneAtATime.ts';
import { useShopAsks } from './useShopAsks.tsx';
import './TownShopPopUp.css';

export interface TownShopPopUpProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The town's place in the campaign, and the shop's key in its names (`TownName.key`). */
  townId: string;
  shopKey: string;
  /** Its name as the page has it, for where the town's names don't (an expedition). */
  name?: string;
  /** The reader's character: who reads the shop, and whose coins pay. */
  character: Buyer & { name: string };
  /** In the GM's view as a player: that player's id, who reads the shop. */
  asPlayer?: string;
  onClose: () => void;
}

interface Read {
  shop: OpenShop | null;
  setting: CampaignSetting | null;
  settings: Record<string, unknown> | null;
}

export function TownShopPopUp({ db, user, campaignId, townId, shopKey, name: called = '', character, asPlayer, onClose }: TownShopPopUpProps) {
  const [read, setRead] = useState<Read | 'failed' | null>(null);
  const [again, setAgain] = useState(0);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [opened, setOpened] = useState<string | null>(null);
  /** What the last tap on a row's button came to; it goes with the next change of the row. */
  const [said, setSaid] = useState<{ row: string; words: string } | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  /** The ask that is open; and the pop-up that a button of the foot opened. */
  const [askOpen, setAskOpen] = useState<string | null>(null);
  const [foot, setFoot] = useState<'words' | 'sell' | null>(null);
  /** The row that was asked for, over the asks that stood then: it waits until they are read again. */
  const [asked, setAsked] = useState<{ row: string; over: unknown } | null>(null);
  const once = useOneAtATime();
  const online = useOnline();
  const show = useToast();
  const logChanged = useLogChanged();
  const blocked = useBlockedSheet();
  const scene = usePlayersScene(db, user.id, campaignId).value;
  const purse = usePack(db, user.id, campaignId).value?.purses.get(character.id) ?? null;

  useEffect(() => {
    let live = true;
    void Promise.all([loadOpenShop(db, { campaignId, who: character.id, key: shopKey }, asPlayer), loadCampaignSetting(db, user.id, campaignId), loadCampaignSettings(db, campaignId)]).then(
      ([found, setting, settings]) => live && setRead(found ? { shop: found.shop, setting, settings } : 'failed'),
      () => live && setRead('failed'),
    );
    return () => {
      live = false;
    };
  }, [db, user.id, campaignId, character.id, shopKey, asPlayer, again]);

  const shop = read && read !== 'failed' ? read.shop : null;
  const setting = read && read !== 'failed' ? read.setting : null;
  const units = read && read !== 'failed' && setting ? campaignUnits(read.settings, setting.rulesSets) : null;
  const coins = useMemo(() => denominationsOf(setting?.rulesSets ?? []), [setting]);

  const town = scene?.town;
  const name = town?.names?.get(townId)?.find((n) => n.key === shopKey);
  const common = shopKey.startsWith('service:');
  const rows = useMemo(() => shopRows(shop, setting, coins, common), [shop, setting, coins, common]);
  // The words are of the place where the character stands: a common shop has none, wherever it is opened from.
  const stands = !!name && !common && town?.where?.get(character.id)?.at?.key === shopKey;
  const placeId = stands ? (town?.here.get(character.id)?.placeId ?? null) : null;
  const placeRows = placeId ? scene?.bookRows.find((place) => place.placeId === placeId)?.rows : undefined;
  const book = useMemo(() => playersBookOf(placeRows ?? []), [placeRows]);
  const here = stands ? whoIsHere(town?.where ?? new Map(), townId, shopKey, scene?.shared?.characters ?? [], character.id) : '';

  const townAsks = town?.orders;
  const orders = (townAsks ?? shop?.orders ?? []).filter((ask) => standsAt(ask, character.id, shopKey));
  const openAsk = orders.find((ask) => ask.id === askOpen);
  const asks = useShopAsks({ db, user, character, coins, explain: blocked.explain, onDone: () => setAskOpen(null) });
  const buyer = { id: character.id, campaignId, ownerUserId: character.ownerUserId };
  const askFor = (row: ShopRow) =>
    asks.ask(row.id, { buyer, key: shopKey, trade: row.trade, make: row.make, ref: row.ref, count: 1 }, row.name, () => {
      setAsked({ row: row.id, over: townAsks });
      setOpened(null);
    });
  /** The row of the shop that an ask is for. */
  const rowOf = (ask: ShopAsk) => rows.find((row) => row.trade === ask.at?.trade && row.ref === ask.at.ref && row.make === (ask.make?.id ?? ''));

  const countOf = (row: ShopRow) => counts[row.id] ?? 1;
  const setCount = (row: ShopRow, count: number) => {
    setCounts((now) => ({ ...now, [row.id]: count }));
    setSaid(null);
  };

  /** One tap pays once. `inDetails`: what is missing stands over the button; from the table it is a pop-up at the button. */
  const buy = (row: ShopRow, inDetails: boolean) => {
    const button = tappedButton();
    const count = countOf(row);
    const answer = (words: string) => {
      if (inDetails) setSaid({ row: row.id, words });
      else blocked.explain(words, '', button);
    };
    if (!row.price) return;
    const price = row.price;
    if (!online) return answer(SHOP_WORDS.offline);
    void once(async () => {
      setPaying(row.id);
      setSaid(null);
      try {
        const result = await runCommand(registry, db, user, buyInShop, { buyer, key: shopKey, trade: row.trade, make: row.make, ref: row.ref, count, price });
        if (!result.ok) return answer(result.message);
        const done = result.value;
        if (!done.bought) {
          setRead((now) => (now && now !== 'failed' && now.shop ? { ...now, shop: rowAfter(now.shop, row, done) } : now));
          return answer(done.why === 'coins' ? SHOP_WORDS.missing(priceWords(coins, done.missing)) : done.message);
        }
        logChanged();
        setOpened(null);
        setCounts((now) => ({ ...now, [row.id]: 1 }));
        show({
          text: SHOP_WORDS.bought(row.name, count),
          onUndo: () =>
            void undoAnswered((on) => undoLatest(registry, db, user, campaignId, buyInShop.name, on), answeredRow(result)).then((undone) => {
              logChanged();
              const why = whyNotUndone(undone);
              if (why) show({ text: why, error: true });
            }),
        });
      } finally {
        setPaying(null);
      }
    });
  };

  const icon = shop?.trades.map((trade) => trade.icon).find(isSetIconName) ?? 'swap-bag';
  // An ask whose trade is not here, or that names none (in words), stands in the first table.
  const sold = (shop?.trades ?? []).filter((trade) => rows.some((row) => row.trade === trade.id));
  const tradeOf = (ask: ShopAsk) => (sold.find((trade) => trade.id === ask.at?.trade) ?? sold[0])?.id;
  const atRows = new Set(orders.flatMap((ask) => rowOf(ask)?.id ?? []));
  const tableOf = (title: string, shown: readonly ShopRow[], own: readonly ShopAsk[]) => (
    <ShopTable
      title={title}
      // A thing that is asked for has its ask's row alone; one that can be bought now keeps its own beside it.
      rows={shown.filter((row) => !atRows.has(row.id) || (row.inStock && row.price !== null))}
      orders={own}
      coins={coins}
      units={units}
      countOf={countOf}
      onCount={setCount}
      onOpen={(row) => (setSaid(null), setOpened(row.id))}
      onBuy={(row) => buy(row, false)}
      onAsk={askFor}
      onOpenAsk={(ask) => setAskOpen(ask.id)}
      asks={asks}
      asked={asked?.over === townAsks ? (asked?.row ?? null) : null}
      paying={paying ?? asks.busy}
    />
  );
  const tables = sold.map((trade) => {
    const makes = trade.makes;
    const make = makes.find((m) => m.id === picked[trade.id])?.id ?? makes[0]?.id ?? '';
    const shown = rows.filter((row) => row.trade === trade.id && (makes.length === 0 || row.make === make));
    const title = (shop?.trades.length ?? 0) > 1 ? trade.name : SHOP_WORDS.table;
    return (
      <section key={trade.id} className="town-shop__trade" aria-label={trade.name || title}>
        {makes.length > 0 && <ButtonRow label={SHOP_WORDS.makes} options={makes.map((m) => ({ value: m.id, label: m.name }))} value={make} onChange={(value) => setPicked((now) => ({ ...now, [trade.id]: value }))} />}
        {tableOf(title, shown, orders.filter((ask) => tradeOf(ask) === trade.id))}
      </section>
    );
  });
  if (sold.length === 0 && orders.length > 0) tables.push(<section key="orders" className="town-shop__trade">{tableOf(SHOP_WORDS.table, [], orders)}</section>);

  const openRow = opened === null ? undefined : rows.find((row) => row.id === opened);
  const answered = read !== null && read !== 'failed';
  return (
    <TownCounter
      title={name ? `${name.mapNumber ? `${name.mapNumber}. ` : ''}${name.name}` : shop?.name || called || SHOP_WORDS.shop}
      // Who has the shop is in the shown words, when the GM shows them: the reads name no merchant.
      place={stands ? { icon, here } : null}
      words={
        <>
          {!!placeRows?.length && <PlayersBookRows card={book.card} rowClass={() => ''} spark={(at) => book.sparks.has(at)} />}
          {!stands && shop?.rule && <p>{shop.rule}</p>}
        </>
      }
      purse={purse && answered ? coinLine(coins, purse) : null}
      acts={
        shop && (
          <>
            <button type="button" className="button-secondary" aria-haspopup="dialog" onClick={() => setFoot('sell')}>
              <Icon name="swap-bag" size={24} />
              {SELL_WORDS.sell}
            </button>
            <button type="button" className="button-secondary" aria-haspopup="dialog" onClick={() => setFoot('words')}>
              <Icon name="quill-ink" size={24} />
              {ASK_WORDS.another}
            </button>
          </>
        )
      }
      onLeave={onClose}
      over={
        <>
          {openRow && (
            <ShopItemPopUp
              row={openRow}
              setting={setting}
              coins={coins}
              count={countOf(openRow)}
              onCount={(count) => setCount(openRow, count)}
              said={said?.row === openRow.id ? said.words : null}
              paying={(paying ?? asks.busy) === openRow.id}
              onBuy={() => buy(openRow, true)}
              onAsk={() => askFor(openRow)}
              onClose={() => (setSaid(null), setOpened(null))}
            />
          )}
          {openAsk && <ShopAskPopUp ask={openAsk} row={rowOf(openAsk)} setting={setting} coins={coins} units={units} purse={purse && coinLine(coins, purse)} acts={asks} onClose={() => setAskOpen(null)} />}
          {foot === 'words' && <AskInWords busy={asks.busy === 'words'} explain={blocked.explain} onAsk={(words) => asks.ask('words', { buyer, key: shopKey, words }, '', () => setFoot(null))} onClose={() => setFoot(null)} />}
          {foot === 'sell' && <SellPopUp db={db} user={user} campaignId={campaignId} shopKey={shopKey} character={character} setting={setting} coins={coins} purse={purse && coinLine(coins, purse)} onClose={() => setFoot(null)} />}
          {blocked.sheet}
        </>
      }
    >
      {read === null && <SkeletonRows rows={4} label={SHOP_WORDS.reading} />}
      {read === 'failed' && (
        <div className="town-shop__failed">
          <ErrorLine>{online ? SHOP_WORDS.unread : SHOP_WORDS.unreadOffline}</ErrorLine>
          <button
            type="button"
            className="button-secondary"
            onClick={() => {
              setRead(null);
              setAgain((n) => n + 1);
            }}
          >
            Try again
          </button>
        </div>
      )}
      {answered && (tables.length > 0 ? tables : <BookTable title={SHOP_WORDS.table} head={['']} wordsColumn={0} rows={[[SHOP_WORDS.none]]} />)}
    </TownCounter>
  );
}
