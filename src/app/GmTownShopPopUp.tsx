// A shop of a town as its GM keeps it (#2260; docs/specs/town.md, TWN7; twn-20, twn-25, twn-45, twn-58; mockup M50, approved
// 2026-12-27): the player's counter and table (TownCounter.tsx) with other cells. The eye of the shop and of each make, a
// switch for the stock, the price as a button that opens a small form, who ordered, "Buys used items" with its share, Add
// an item, and the hidden service lines of a place that is a shop alone, each with its eye.
//   * Everything is read when the pop-up opens, and the shop again after each change: the database works out each price.
//   * A switch and an eye turn at once and wait for their answer; quick taps on one go one after the other (`useEyeTaps`).
//   * Stock, price, share, buying and an item added have a toast with Undo. An eye glows and has none (92-6): a second tap
//     turns it back, and the log keeps its Undo.
//   * Offline nothing changes, and a tap says why.
// Not here: the GM's answer to an ask (M43, M52, M140; #2261, #2262). An ask that waits, and an offer, have no row.
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { encumbranceModeOf } from '../core/campaignSettings.ts';
import { runCommand, type Command, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { readClock } from '../modules/expedition/clock.ts';
import { placeFromPack, regionalTablesOfRulesSets } from '../modules/expedition/placeFromPack.ts';
import { readableEntryAtHand } from '../modules/expedition/placePlay.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { loadTownNow, showTownPlace } from '../modules/expedition/townPlaces.ts';
import { townEyeOpen } from '../modules/expedition/townNames.ts';
import { denominationsOf, priceWords } from '../modules/inventory/coinWords.ts';
import { addShopItem, setShopBuying, setShopPrice, setShopStock, showShopMake, type Coins, type ShopAddition } from '../modules/requests/townShops.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { ButtonRow } from '../ui/ButtonRow.tsx';
import { useOnline } from '../ui/creation.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { Icon } from '../ui/icons.tsx';
import { isSetIconName } from '../ui/iconSet.ts';
import { tappedButton } from '../ui/onScreen.ts';
import { EyeToggle, SkeletonRows, Switch } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { CounterTable, TownCounter, type CounterRow } from '../ui/TownCounter.tsx';
import { useLogChanged } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { useEyeTaps } from './eyeTaps.tsx';
import { useGmSettings } from './gmSettings.tsx';
import { GmShopAdd } from './GmShopAdd.tsx';
import { ShopBookWords, shopBookOf } from './GmShopBook.tsx';
import { GmShopForm } from './GmShopForm.tsx';
import { buysOf, GM_SHOP_WORDS, gmShopRows, orderRows, type GmShopRow, type OrderRow } from './gmShopRows.ts';
import { GmShopServices } from './GmShopServices.tsx';
import { registry } from './services.ts';
import { ShopThing } from './ShopItemPopUp.tsx';
import { SHOP_WORDS, whoIsHere } from './shopRows.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import { useGmScene } from './useCampaignStore.ts';
import { useGmTownShop } from './useGmTownShop.ts';
import './GmTownShopPopUp.css';
import './TownShopPopUp.css';

export interface GmTownShopPopUpProps {
  db: Db;
  user: CurrentUser;
  campaign: Pick<OpenCampaign, 'id' | 'name'>;
  /** The town's place in the campaign, and the shop's key in its names (`TownName.key`). */
  townId: string;
  shopKey: string;
  /** What the town's list calls it: the title until the shop is read. */
  name?: string;
  onClose: () => void;
}

const NOBODY: ReadonlyMap<string, never> = new Map<string, never>();
/** The most of one coin a price takes. */
const MOST_COINS = 999_999;
const nothing = () => undefined;

export function GmTownShopPopUp({ db, user, campaign, townId, shopKey, name = SHOP_WORDS.shop, onClose }: GmTownShopPopUpProps) {
  const campaignId = campaign.id;
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [opened, setOpened] = useState<{ row: string } | { order: OrderRow } | null>(null);
  const [setting, setSetting] = useState<{ price: string } | 'share' | null>(null);
  const [adding, setAdding] = useState<{ trade: string; make: string } | null>(null);
  const online = useOnline();
  const toast = useToast();
  const logChanged = useLogChanged();
  const blocked = useBlockedSheet();
  const taps = useEyeTaps(blocked.explain);
  const scene = useGmScene(db, user.id, campaignId).value;
  const settings = useGmSettings(db, campaignId, true)?.value ?? null;

  const { around, now, failed, readNow, retry } = useGmTownShop(db, user.id, { campaignId, townId, shopKey });

  const at = around?.at ?? null;
  const inPlay = around?.setting ?? null;
  const shop = now?.shop ?? null;
  const ref = { campaignId, townId, shop: at?.shop ?? '' };
  const coins = useMemo(() => denominationsOf(inPlay?.rulesSets ?? []), [inPlay]);
  const rows = useMemo(() => gmShopRows(shop, at, inPlay, coins), [shop, at, inPlay, coins]);
  const buys = useMemo(() => buysOf(at), [at]);
  const regional = useMemo(() => regionalTablesOfRulesSets(inPlay), [inPlay]);

  const book = useMemo(() => (at?.place && inPlay ? shopBookOf(at.place, inPlay) : null), [at, inPlay]);

  const makePlace = useCallback(async (): Promise<CommandResult<{ id: string }>> => {
    const entry = at?.place && (await readableEntryAtHand(db, { userId: user.id, campaignId }, at.place.packId, at.place.packEntryId));
    if (!entry) return { ok: false, reason: 'failed', message: 'Couldn’t read this place from its pack. Check your connection and try again.' };
    return runCommand(registry, db, user, placeFromPack, { campaignId, entry, regionalTables: regional });
  }, [db, user, campaignId, at, regional]);
  const offline = (button = tappedButton()) => {
    if (online) return false;
    blocked.explain(GM_SHOP_WORDS.offline[0], GM_SHOP_WORDS.offline[1], button);
    return true;
  };
  const readAgain = () => {
    logChanged();
    return readNow();
  };
  /** Its toast, whose Undo is on the row the command answered. */
  const said = (words: string, command: string, on: ChangeTarget | null) =>
    toast({
      text: words,
      onUndo: () =>
        void undoAnswered((row) => undoLatest(registry, db, user, campaignId, command, row), on).then(async (undone) => {
          const why = whyNotUndone(undone);
          await readAgain();
          if (why) toast({ text: why, error: true });
        }),
    });

  /** A change from a form: the answer is why not, or null. */
  async function change<I, O, T>(command: Command<I, O, T>, input: I, words: string): Promise<string | null> {
    if (!online) return GM_SHOP_WORDS.offline.join('. ');
    const result = await runCommand(registry, db, user, command, input);
    if (!result.ok) return result.message;
    await readAgain();
    said(words, command.name, answeredRow(result));
    return null;
  }
  /** A switch's tap: it turns at once; `words` go in its toast once the last tap is answered. */
  function flip<I, O, T>(key: string, on: boolean, command: Command<I, O, T>, inputOf: (on: boolean) => I, words: (on: boolean) => string) {
    if (offline()) return;
    let row: ChangeTarget | null = null;
    let left = on;
    void taps
      .tap(
        key,
        on,
        async (want) => {
          const result = await runCommand(registry, db, user, command, inputOf(want));
          if (result.ok) await readAgain();
          row = answeredRow(result);
          return result;
        },
        (want) => (left = want),
      )
      .then(() => left !== on && row && said(words(left), command.name, row));
  }
  const isOn = (key: string, on: boolean) => taps.asked.get(key) ?? on;

  // The eye of the shop. Opened during an expedition, it shows the town's name too, as on the town's page (#2098).
  const visit = scene?.place.trip ? [...(scene.place.groupPlaces?.values() ?? [])].find((row) => row.place?.id === townId) : undefined;
  function showShop() {
    if (!at || !now || offline()) return;
    void taps.tap(
      'shop',
      townEyeOpen(now.town, at.listed),
      async (shown): Promise<CommandResult<unknown>> => {
        // Players ask at a shop that is a place of the campaign, so it is made first.
        const made = shown && at.place && !around?.placeId ? await makePlace() : null;
        if (made && !made.ok) return made;
        const town = await loadTownNow(db, townId);
        if (!town) return { ok: false, reason: 'failed', message: 'Couldn’t read the town. Check your connection and try again.' };
        const result = await runCommand(registry, db, user, showTownPlace, { campaignId, place: town, entry: at.listed, shown, visitId: shown ? (visit?.id ?? null) : null });
        if (result.ok) await readAgain();
        if (result.ok && result.value.townOpened) toast({ text: `Shown: ${town.name} and ${at.listed.name}` });
        return result;
      },
      nothing,
    );
  }
  function showMake(trade: string, make: { id: string; name: string; shown: boolean }) {
    if (offline()) return;
    void taps.tap(
      `make ${trade} ${make.id}`,
      make.shown,
      async (shown) => {
        const result = await runCommand(registry, db, user, showShopMake, { ...ref, trade, make: make.id, shown });
        if (result.ok) await readAgain();
        return result;
      },
      nothing,
    );
  }
  const add = async ({ trade, make }: { trade: string; make: string }, thing: ShopAddition, name: string, where: 'here' | 'byCaller') => {
    const button = tappedButton();
    if (where === 'byCaller' && offline(button)) return null;
    const why = await change(addShopItem, { ...ref, trade, make, add: thing }, `Added ${name} to the shop`);
    if (why && where === 'byCaller') blocked.explain(why, '', button);
    return why;
  };

  const eye = (key: string, label: string, shown: boolean, onTap: () => void) => (
    <span className={taps.glowClass('gm-shop__eye', key)}>
      <EyeToggle label={label} shown={isOn(key, shown)} onChange={onTap} />
    </span>
  );
  const nowThe = (row: GmShopRow) => ({ ...ref, trade: row.trade, make: row.make, itemId: row.itemId });
  const priceOf = (price: Coins | null) => (price ? priceWords(coins, price) || GM_SHOP_WORDS.free : GM_SHOP_WORDS.ask);
  const flipStock = (row: GmShopRow) => flip(row.id, row.inStock, setShopStock, (inStock) => ({ ...nowThe(row), inStock }), (on) => `${row.name}: ${(on ? SHOP_WORDS.inStock : SHOP_WORDS.notInStock).toLowerCase()}`);
  const button = (label: string, words: string, onClick: () => void) => (
    <button type="button" className="button-secondary gm-shop__price" aria-haspopup="dialog" aria-label={`${label}: ${words}`} onClick={() => !offline() && onClick()}>
      {words}
    </button>
  );
  const priceButton = (row: GmShopRow) => button(`Price of ${row.name}`, priceOf(row.price), () => (coins.length > 0 ? setSetting({ price: row.id }) : blocked.explain('This setting names no coins.', 'A price needs one.')));

  const units = inPlay && settings ? campaignUnits(settings, inPlay.rulesSets) : null;
  const dayOf = units ? (seconds: number) => readClock(seconds, units).day : null;
  const buyingRow: CounterRow = {
    key: 'buys',
    name: GM_SHOP_WORDS.buys,
    beside: <Switch bare label={GM_SHOP_WORDS.buys} on={isOn('buys', shop?.buys === true)} onChange={() => flip('buys', shop?.buys === true, setShopBuying, (on) => ({ ...ref, set: { buys: on } }), (on) => (on ? 'The shop buys used items' : 'The shop doesn’t buy used items'))} />,
    act: button('Share of the price it pays', shop?.share == null ? GM_SHOP_WORDS.noShare : `${shop.share}%`, () => setSetting('share')),
  };
  const trades = shop?.trades ?? [];
  const tables = trades.map((trade, n): ReactNode => {
    const make = trade.makes.find((m) => m.id === picked[trade.id]) ?? trade.makes[0];
    const inMake = make?.id ?? '';
    const orders = orderRows(around?.asks ?? [], { townId, keys: [shopKey, ...(at?.listed.oldKeys ?? [])], trade: trade.id, make: inMake }, rows, around?.names ?? NOBODY, dayOf);
    const goods = rows.filter((row) => row.trade === trade.id && row.make === inMake);
    const several = trades.length > 1;
    const title = several ? trade.name : SHOP_WORDS.table;
    return (
      <section key={trade.id} className="town-shop__trade" aria-label={trade.name || title}>
        {make && (
          <div className="gm-shop__makes">
            <ButtonRow
              label={SHOP_WORDS.makes}
              options={trade.makes.map((m) => {
                const shown = isOn(`make ${trade.id} ${m.id}`, m.shown);
                return { value: m.id, label: m.name, quiet: !shown, ...(shown ? {} : { said: `${m.name}, not shown to players` }) };
              })}
              value={make.id}
              onChange={(value) => setPicked((had) => ({ ...had, [trade.id]: value }))}
            />
            {eye(`make ${trade.id} ${make.id}`, `Show players: ${make.name}`, make.shown, () => showMake(trade.id, make))}
          </div>
        )}
        <CounterTable
          title={title}
          head={['Item', GM_SHOP_WORDS.inStock, GM_SHOP_WORDS.price]}
          rows={[
            ...orders.map((order): CounterRow => ({
              key: order.id,
              name: order.name,
              onOpen: () => setOpened({ order }),
              beside: <span className="gm-shop__ordered">{order.words}</span>,
              act: <span className="gm-shop__agreed">{priceOf(order.price)}</span>,
            })),
            ...goods.map((row): CounterRow => ({ key: row.id, name: row.name, onOpen: () => setOpened({ row: row.id }), beside: <Switch bare label={`${row.name}, in stock`} on={isOn(row.id, row.inStock)} onChange={() => flipStock(row)} />, act: priceButton(row) })),
            ...(n === trades.length - 1 ? [buyingRow] : []),
          ]}
        />
        <button type="button" className="button-secondary gm-shop__add" aria-haspopup="dialog" aria-label={several ? `${GM_SHOP_WORDS.add}: ${trade.name}` : undefined} onClick={() => !offline() && setAdding({ trade: trade.id, make: inMake })}>
          <Icon name="quill-ink" size={24} />
          {GM_SHOP_WORDS.add}
        </button>
      </section>
    );
  });

  const ready = around !== null && now !== null && !failed;
  const openRow = opened && 'row' in opened ? rows.find((row) => row.id === opened.row) : undefined;
  const priced = setting && setting !== 'share' ? rows.find((row) => row.id === setting.price) : undefined;
  const icon = trades.map((trade) => trade.icon).find(isSetIconName) ?? 'swap-bag';
  const title = at?.place ? `${at.mapNumber ? `${at.mapNumber}. ` : ''}${at.place.name}` : shop?.name || at?.listed.name || name;
  return (
    <TownCounter
      title={title}
      noFoot
      eye={ready && at && shop ? eye('shop', `Show players: ${title}`, townEyeOpen(now.town, at.listed), showShop) : undefined}
      place={ready && at?.place ? { icon, keeper: shop?.name ?? '', here: whoIsHere(scene?.town?.where ?? NOBODY, townId, shopKey, [...around.names].map(([id, name]) => ({ id, name })), null) } : null}
      words={
        ready && (
          <>
            {book && <ShopBookWords book={book} part="card" />}
            {shop?.rule && <p>{shop.rule}</p>}
          </>
        )
      }
      purse={null}
      onLeave={onClose}
      over={
        <>
          {openRow && !setting && (
            <ShopThing
              row={openRow}
              setting={inPlay}
              more={openRow.gmLines}
              foot={
                <div className="gm-shop__foot">
                  <Switch label={GM_SHOP_WORDS.inStock} on={isOn(openRow.id, openRow.inStock)} onChange={() => flipStock(openRow)} />
                  {priceButton(openRow)}
                </div>
              }
              onClose={() => setOpened(null)}
            />
          )}
          {opened && 'order' in opened && <ShopThing row={opened.order.thing} setting={inPlay} onClose={() => setOpened(null)} />}
          {priced && (
            <GmShopForm
              title={`Price of ${priced.name}`}
              usual={priced.usualPrice ? `The book’s price: ${priceOf(priced.usualPrice)}` : priced.bookSays ? `The book says: ${priced.bookSays}` : 'The book gives no price.'}
              numbers={coins.map((coin) => ({ key: coin.key, label: coin.pluralName ?? coin.label, value: priced.price ? (priced.price[coin.key] ?? 0) : null }))}
              most={MOST_COINS}
              onSet={(values) => {
                const some = Object.fromEntries(Object.entries(values).filter(([, amount]) => amount > 0));
                // Of no coins at all is free: the database takes no empty price.
                const price = Object.keys(some).length > 0 || !coins[0] ? some : { [coins[0].key]: 0 };
                return change(setShopPrice, { ...nowThe(priced), price }, `Price of ${priced.name}: ${priceOf(price)}`);
              }}
              onClear={priced.priceSet ? () => change(setShopPrice, { ...nowThe(priced), price: null }, `${priced.name} has the book’s price again`) : null}
              onClose={() => setSetting(null)}
            />
          )}
          {setting === 'share' && shop && (
            <GmShopForm
              title="Share of the price it pays"
              usual={shop.usualShare === null ? 'The book gives no share.' : `The book’s share: ${shop.usualShare}%`}
              numbers={[{ key: 'share', label: 'Percent', value: shop.share }]}
              most={100}
              onSet={({ share = 0 }) => change(setShopBuying, { ...ref, set: { share } }, `The shop pays ${share}% for used items`)}
              onClear={shop.share !== shop.usualShare ? () => change(setShopBuying, { ...ref, set: { share: null } }, 'The shop pays the book’s share again') : null}
              onClose={() => setSetting(null)}
            />
          )}
          {adding && inPlay && (
            <GmShopAdd
              db={db}
              user={user}
              campaign={campaign}
              setting={inPlay}
              mode={encumbranceModeOf(settings)}
              has={new Set(rows.filter((row) => row.trade === adding.trade && row.make === adding.make).map((row) => row.itemId))}
              onAdd={(thing, name, where) => add(adding, thing, name, where)}
              onClose={() => setAdding(null)}
            />
          )}
          {blocked.sheet}
        </>
      }
    >
      {!failed && !ready && <SkeletonRows rows={4} label={SHOP_WORDS.reading} />}
      {failed && (
        <div className="town-shop__failed">
          <ErrorLine>{online ? SHOP_WORDS.unread : SHOP_WORDS.unreadOffline}</ErrorLine>
          <button
            type="button"
            className="button-secondary"
            onClick={retry}
          >
            Try again
          </button>
        </div>
      )}
      {ready && !shop && <p>{GM_SHOP_WORDS.noShop}</p>}
      {ready && shop && (
        <>
          {tables.length > 0 ? tables : <CounterTable title={SHOP_WORDS.table} head={['', GM_SHOP_WORDS.inStock, GM_SHOP_WORDS.price]} rows={[buyingRow]} />}
          {buys?.text && <p className="gm-shop__quiet">{buys.text}</p>}
          {book && <ShopBookWords book={book} part="rules" />}
          {around.services.length > 0 && around.at?.place && <GmShopServices db={db} user={user} campaignId={campaignId} rows={around.services} coins={coins} priceOf={priceOf} placeId={around.placeId} make={{ key: `shop ${shopKey}`, place: makePlace }} book={{ packId: around.at.place.packId, entryId: around.at.place.packEntryId }} explain={blocked.explain} offline={offline} />}
        </>
      )}
    </TownCounter>
  );
}
