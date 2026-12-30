// The services at a place of a town, or one of the setting's own, as the player of a character reads them (#2264;
// docs/specs/town.md, TWN9; mockup M77, approved 2026-12-26; twn-44, twn-64: the price is the button), on the frame and
// the table of the shop's pop-up (TownCounter.tsx).
//   * It reads when it opens (`loadOpenServices`); a line that the GM has not shown is not in the answer (L8, L15), so
//     nothing here tells that more exists: no row, no count, no other words.
//   * A tap on the price pays for one, at once, with Undo; a line that sells a thing puts it in the pack.
//   * A price with two ends, or in words, is the book's words, small. It has no Ask yet: the database takes an ask of a
//     shop alone (townOrders.ts, `askInShop`); nor has "Ask for another service".
//   * A line on an item asks which one first (#2265, M78). What was left here stands first (M131, M132): it waits, then
//     has its day, then Collect. Its name opens nothing before that day, and nothing says that an answer is written (L8).
import { useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { Db } from '../core/supabase.ts';
import { coinLine, denominationsOf, priceWords } from '../modules/inventory/coinWords.ts';
import { loadPurse } from '../modules/inventory/purse.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { collectLeftItem, leaveItem, loadLeftItems, type LeaveOutcome, type LeftItem } from '../modules/requests/townLeftItems.ts';
import { loadOpenServices, payForService, type ServiceOutcome, type ServiceRow } from '../modules/requests/townServices.ts';
import { buyInShop, type Buyer, type NotBought, type PurchaseOutcome } from '../modules/requests/townShopBuy.ts';
import type { Coins } from '../modules/requests/townShops.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookTable } from '../ui/BookTable.tsx';
import { Icon } from '../ui/icons.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { PriceButton } from '../ui/PriceButton.tsx';
import { CounterTable, TownCounter, type CounterRow } from '../ui/TownCounter.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { LEFT_WORDS, readyWords } from './leftItemWords.ts';
import { useLinkDetails } from './LinkedNote.tsx';
import { NotRead } from './NotRead.tsx';
import { ServiceDetails } from './ServiceDetails.tsx';
import { registry } from './services.ts';
import { perWords, priceShown, SERVICE_WORDS, unbroken } from './serviceWords.ts';
import { SHOP_WORDS } from './shopRows.ts';
import { TownLeaveItem } from './TownLeaveItem.tsx';
import { TownLeftItem } from './TownLeftItem.tsx';
import { useCounterPlace } from './useCounterPlace.tsx';
import { useOpenRead } from './useOpenRead.tsx';
import { useServiceActs } from './useServiceActs.tsx';
import './TownServices.css';

export interface TownServicesProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The town's place in the campaign, and the place's key in its names (`TownName.key`). */
  townId: string;
  placeKey: string;
  /** The reader's character: whose coins pay. */
  character: Buyer;
  /** In the GM's view as a player: that player's user id. */
  player?: string;
  onClose: () => void;
}

export function TownServices({ db, user, campaignId, townId, placeKey, character, player, onClose }: TownServicesProps) {
  const { sheet, explain } = useBlockedSheet();
  const links = useLinkDetails(db, campaignId);
  const place = useCounterPlace({ db, userId: user.id, campaignId, townId, placeKey, characterId: character.id });
  const { value: read, failed, again } = useOpenRead(`${campaignId}|${character.id}|${placeKey}|${player ?? ''}`, async () => {
    const [found, left, purse, setting, settings] = await Promise.all([
      loadOpenServices(db, { campaignId, who: character.id, key: placeKey }, player),
      loadLeftItems(db, { campaignId, who: character.id }, player),
      loadPurse(db, campaignId, character.id),
      loadCampaignSetting(db, user.id, campaignId),
      loadCampaignSettings(db, campaignId),
    ]);
    // With no setting a price has no coin names, so all of it is read again.
    if (!found || !left || !setting) return null;
    // An item whose place is no more in the town's names is collected from any place of it.
    const atHand = left.filter((item) => item.key === placeKey || (item.here && item.key.startsWith('place:') && placeKey.startsWith('place:')));
    return { name: found.services?.name ?? '', rows: found.services?.rows ?? [], left: atHand, purse, setting, units: campaignUnits(settings, setting.rulesSets) };
  });
  const { busy, act } = useServiceActs({ db, user, campaignId, explain, offline: SHOP_WORDS.offline, onRefused: again });
  const [opened, setOpened] = useState<string | null>(null);
  /** The service on an item that is picking one, and the item that is ready and opened. */
  const [picking, setPicking] = useState<string | null>(null);
  const [ready, setReady] = useState<string | null>(null);
  // What a refusal said of a line, over the read that its tap was made from: its price now (null: the GM names it), or gone.
  const [told, setTold] = useState<{ over: unknown; lines: ReadonlyMap<string, Coins | 'gone' | null> }>({ over: null, lines: new Map() });

  const coins = denominationsOf(read?.setting.rulesSets ?? []);
  const rows = (read?.rows ?? []).flatMap((row) => {
    const now = told.over === read ? told.lines.get(row.ref) : undefined;
    return now === 'gone' ? [] : [now === undefined ? row : { ...row, price: now }];
  });
  const open = rows.find((row) => row.ref === opened);
  const picks = rows.find((row) => row.ref === picking);
  const left = read?.left ?? [];
  const readyItem = left.find((item) => item.id === ready && item.ready);

  /** What a purchase that took nothing says, and the line as it is now. */
  const refused = (row: ServiceRow, no: NotBought, button: Element | null) => {
    if (no.why === 'coins') return explain(SHOP_WORDS.missing(priceWords(coins, no.missing)), '', button);
    const now = no.why === 'price' ? no.price : 'gone';
    setTold((was) => ({ over: read, lines: new Map(was.over === read ? was.lines : []).set(row.ref, now) }));
    // The line's button goes with a line that is gone, so the words stand in the middle.
    explain(no.message, '');
    again();
  };

  const pay = (row: ServiceRow, price: Coins) =>
    act<ServiceOutcome | PurchaseOutcome>(
      row.ref,
      row.thing ? buyInShop.name : payForService.name,
      () => {
        const asked = { buyer: { id: character.id, campaignId, ownerUserId: character.ownerUserId }, key: placeKey, price, count: 1 };
        return row.thing ? runCommand(registry, db, user, buyInShop, { ...asked, service: row.ref }) : runCommand(registry, db, user, payForService, { ...asked, ref: row.ref });
      },
      (done, button) => {
        if (!done.bought) {
          refused(row, done, button);
          return null;
        }
        setOpened(null);
        return row.thing ? SHOP_WORDS.bought(row.name, 1) : SERVICE_WORDS.paid(row.name);
      },
    );
  const leave = (row: ServiceRow, price: Coins, line: { id: string; version: number; name: string }) =>
    act<LeaveOutcome>(
      row.ref,
      leaveItem.name,
      () => runCommand(registry, db, user, leaveItem, { buyer: { id: character.id, campaignId, ownerUserId: character.ownerUserId }, key: placeKey, ref: row.ref, price, line: { id: line.id, version: line.version } }),
      (done, button) => {
        if (!done.bought) {
          refused(row, done, button);
          return null;
        }
        setPicking(null);
        setOpened(null);
        return LEFT_WORDS.left(line.name);
      },
    );
  const collect = (item: LeftItem) =>
    act(
      item.id,
      collectLeftItem.name,
      () => runCommand(registry, db, user, collectLeftItem, { item: { id: item.id, campaignId, ownerUserId: character.ownerUserId } }),
      () => {
        setReady(null);
        return LEFT_WORDS.collected(item.item);
      },
    );
  /** The button that pays; none for a line whose price the GM names. */
  const payButton = (row: ServiceRow, main: boolean) => {
    const price = row.price;
    if (!price) return null;
    return <PriceButton wide={!main} variant={main ? 'primary' : 'secondary'} verb={row.thing ? 'Buy' : 'Pay'} name={row.name} price={priceShown(coins, price)} busy={busy === row.ref} onClick={() => (row.onItem ? setPicking(row.ref) : void pay(row, price))} />;
  };
  const leftRow = (item: LeftItem): CounterRow => ({
    key: item.id,
    name: item.item,
    under: item.service,
    ...(item.ready ? { onOpen: () => setReady(item.id) } : {}),
    beside: <span className="town-services__state">{(read && readyWords(item, read.units)) ?? LEFT_WORDS.waitingForGm}</span>,
    act: item.ready ? (
      <button type="button" className="button-secondary town-services__collect" aria-label={`Collect ${item.item}`} aria-haspopup="dialog" onClick={() => setReady(item.id)}>
        <Icon name="sack" size={24} />
        Collect
      </button>
    ) : (
      <span className="town-services__left">
        <Icon name="check-mark" size={20} />
        Left here
      </span>
    ),
  });
  const counterRow = (row: ServiceRow): CounterRow => ({
    key: row.ref,
    name: row.name,
    // A price that is an Ask stands beside the unit.
    under: unbroken([perWords(row.per), row.price ? '' : row.ask].filter(Boolean).join(', ')),
    onOpen: () => setOpened(row.ref),
    beside: null,
    act: payButton(row, false),
  });

  return (
    <TownCounter
      title={place.title || read?.name || SERVICE_WORDS.title}
      place={place.here === null ? null : { icon: 'sewing-needle', here: place.here }}
      words={place.words}
      purse={read?.purse ? coinLine(coins, read.purse) : null}
      onLeave={onClose}
      over={
        <>
          {open && read && <ServiceDetails row={open} setting={read.setting} links={links} foot={payButton(open, true)} onClose={() => setOpened(null)} />}
          {picks?.price && <TownLeaveItem db={db} campaignId={campaignId} characterId={character.id} service={picks.name} price={priceShown(coins, picks.price)} busy={busy === picks.ref} onPay={(line) => void leave(picks, picks.price!, line)} onClose={() => setPicking(null)} />}
          {readyItem && <TownLeftItem item={readyItem} busy={busy === readyItem.id} onCollect={() => void collect(readyItem)} onClose={() => setReady(null)} />}
          {sheet}
        </>
      }
    >
      {!read && !failed && <SkeletonRows rows={4} label={SERVICE_WORDS.reading} />}
      {failed && <NotRead what="the services" onRetry={again} />}
      {read && rows.length + left.length === 0 && <BookTable title={SERVICE_WORDS.title} head={['']} wordsColumn={0} rows={[[<span key="none" className="town-services__none">{SERVICE_WORDS.none}</span>]]} />}
      {rows.length + left.length > 0 && (
        <div className="town-services">
          <CounterTable title={SERVICE_WORDS.title} head={['Service', '']} rows={[...left.map(leftRow), ...rows.map(counterRow)]} />
        </div>
      )}
    </TownCounter>
  );
}
