// The services at a place of a town, or one of the setting's own, as the player of a character reads them (#2264;
// docs/specs/town.md, TWN9; mockup M77, approved 2026-12-26; twn-44, twn-64: the price is the button), on the frame and
// the table of the shop's pop-up (TownCounter.tsx).
//   * It reads when it opens (`loadOpenServices`); a line that the GM has not shown is not in the answer (L8, L15), so
//     nothing here tells that more exists: no row, no count, no other words.
//   * A tap on the price pays for one, at once, with Undo; a line that sells a thing puts it in the pack.
//   * A price with two ends, or in words, is the book's words, small, with Ask in the button's place; "Ask for another
//     service" takes the player's own words (#2680; picture 3, approved 2026-12-30). What the character asked for stands
//     first, with its state; after the GM's offer its button has the price, and pays as the line's own.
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
import { askForService, dropServiceAsk, type ServiceAsk } from '../modules/requests/townServiceAsks.ts';
import { loadOpenServices, payForService, type ServiceOutcome, type ServiceRow } from '../modules/requests/townServices.ts';
import { buyInShop, type Buyer, type NotBought, type PurchaseOutcome } from '../modules/requests/townShopBuy.ts';
import type { Coins } from '../modules/requests/townShops.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookTable } from '../ui/BookTable.tsx';
import { Icon } from '../ui/icons.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { PriceButton } from '../ui/PriceButton.tsx';
import { CounterTable, TownCounter, type CounterRow } from '../ui/TownCounter.tsx';
import { AskInWords } from './AskInWords.tsx';
import { ASK_WORDS, askName, quoted, standsAt } from './askWords.ts';
import { loadCampaignSetting } from './campaignSetting.ts';
import { LEFT_WORDS, readyWords } from './leftItemWords.ts';
import { useLinkDetails } from './LinkedNote.tsx';
import { NotRead } from './NotRead.tsx';
import { ServiceDetails } from './ServiceDetails.tsx';
import { registry } from './services.ts';
import { askShown, perWords, priceShown, SERVICE_WORDS, unbroken } from './serviceWords.ts';
import { SHOP_WORDS } from './shopRows.ts';
import { RowAct } from './ShopTable.tsx';
import { TownLeaveItem } from './TownLeaveItem.tsx';
import { TownLeftItem } from './TownLeftItem.tsx';
import { useCounterPlace } from './useCounterPlace.tsx';
import { useOpenRead } from './useOpenRead.tsx';
import { useServiceActs } from './useServiceActs.tsx';
import './ShopAsk.css';
import './TownServices.css';

/** What a tap pays for: a line of the list, or an offer of the GM's (`ask`: its id), at its price. */
interface Due {
  /** The line's ref, or the ask's id. */
  id: string;
  name: string;
  thing: boolean;
  onItem: boolean;
  price: Coins;
  ask?: string;
}
const lineDue = ({ ref, name, thing, onItem }: ServiceRow, price: Coins): Due => ({ id: ref, name, thing, onItem, price });
const askDue = (ask: ServiceAsk, price: Coins): Due => ({ id: ask.id, name: askName(ask), thing: ask.thing, onItem: ask.onItem, price, ask: ask.id });

export interface TownServicesProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The town's place in the campaign, and the place's key in its names (`TownName.key`). */
  townId: string;
  placeKey: string;
  /** Its name as the page has it, for where the town's names don't (an expedition). */
  name?: string;
  /** The reader's character: whose coins pay. */
  character: Buyer;
  /** In the GM's view as a player: that player's user id. */
  player?: string;
  onClose: () => void;
}

export function TownServices({ db, user, campaignId, townId, placeKey, name = '', character, player, onClose }: TownServicesProps) {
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
    if (!found || !left || !setting || !settings) return null;
    // An item whose place is no more in the town's names is collected from any place of it.
    const atHand = left.filter((item) => item.key === placeKey || (item.here && item.key.startsWith('place:') && placeKey.startsWith('place:')));
    return { name: found.services?.name ?? '', rows: found.services?.rows ?? [], asks: (found.services?.asks ?? []).filter((ask) => standsAt(ask, character.id, placeKey)), open: found.services !== null, left: atHand, purse, setting, units: campaignUnits(settings, setting.rulesSets) };
  });
  const { busy, act } = useServiceActs({ db, user, campaignId, explain, offline: SHOP_WORDS.offline, onRefused: again });
  const [opened, setOpened] = useState<string | null>(null);
  /** The service on an item (its ref, or its ask's id) that is picking one, and the item that is ready and opened. */
  const [picking, setPicking] = useState<string | null>(null);
  const [ready, setReady] = useState<string | null>(null);
  /** Asking in the player's own words; and the line asked for, over the read that its tap was made from: it waits until its ask is read. */
  const [writing, setWriting] = useState(false);
  const [asked, setAsked] = useState<{ ref: string; over: unknown } | null>(null);
  // What a refusal said of a line, over the read that its tap was made from: its price now (null: the GM names it), or gone.
  const [told, setTold] = useState<{ over: unknown; lines: ReadonlyMap<string, Coins | 'gone' | null> }>({ over: null, lines: new Map() });

  const coins = denominationsOf(read?.setting.rulesSets ?? []);
  const rows = (read?.rows ?? []).flatMap((row) => {
    const now = told.over === read ? told.lines.get(row.ref) : undefined;
    return now === 'gone' ? [] : [now === undefined ? row : { ...row, price: now }];
  });
  const open = rows.find((row) => row.ref === opened);
  const asks = read?.asks ?? [];
  const openAsk = asks.find((ask) => ask.id === opened);
  // A line that is asked for has its ask's row alone; one that has a price by now keeps its own beside it.
  const lines = rows.filter((row) => row.price !== null || !asks.some((ask) => ask.at?.ref === row.ref));
  const picks = [...rows.flatMap((row) => (row.price ? [lineDue(row, row.price)] : [])), ...asks.flatMap((ask) => (ask.price ? [askDue(ask, ask.price)] : []))].find((due) => due.id === picking);
  const left = read?.left ?? [];
  const readyItem = left.find((item) => item.id === ready && item.ready);

  /** What a purchase that took nothing says, and the line as it is now. */
  const refused = (due: Due, no: NotBought, button: Element | null) => {
    if (no.why === 'coins') return explain(SHOP_WORDS.missing(priceWords(coins, no.missing)), '', button);
    const now = no.why === 'price' ? no.price : 'gone';
    setTold((was) => ({ over: read, lines: new Map(was.over === read ? was.lines : []).set(due.id, now) }));
    // The line's button goes with a line that is gone, so the words stand in the middle.
    explain(no.message, '');
    again();
  };

  const buyer: Buyer = { id: character.id, campaignId, ownerUserId: character.ownerUserId };
  /** After a tap that changed something: what it was made in closes. An ask is read again, so that its row goes or comes. */
  const done = (of: Due | null, said: string) => {
    setPicking(null);
    setOpened(null);
    if (!of || of.ask) again();
    return said;
  };
  const pay = (due: Due) =>
    act<ServiceOutcome | PurchaseOutcome>(
      due.id,
      due.thing ? buyInShop.name : payForService.name,
      () => {
        const { price } = due;
        if (due.ask) return due.thing ? runCommand(registry, db, user, buyInShop, { buyer, serviceAsk: due.ask, price }) : runCommand(registry, db, user, payForService, { buyer, ask: due.ask, price });
        const line = { buyer, key: placeKey, price, count: 1 };
        return due.thing ? runCommand(registry, db, user, buyInShop, { ...line, service: due.id }) : runCommand(registry, db, user, payForService, { ...line, ref: due.id });
      },
      (paid, button) => {
        if (paid.bought) return done(due, due.thing ? SHOP_WORDS.bought(due.name, 1) : SERVICE_WORDS.paid(due.name));
        refused(due, paid, button);
        return null;
      },
    );
  const leave = (due: Due, line: { id: string; version: number; name: string }) =>
    act<LeaveOutcome>(
      due.id,
      leaveItem.name,
      () => {
        const item = { buyer, price: due.price, line: { id: line.id, version: line.version } };
        return runCommand(registry, db, user, leaveItem, due.ask ? { ...item, ask: due.ask } : { ...item, key: placeKey, ref: due.id });
      },
      (paid, button) => {
        if (paid.bought) return done(due, LEFT_WORDS.left(line.name));
        refused(due, paid, button);
        return null;
      },
    );
  const askFor = (key: string, what: { ref: string } | { words: string }, name: string) =>
    void act(
      key,
      askForService.name,
      () => runCommand(registry, db, user, askForService, { buyer, key: placeKey, ...what }),
      () => {
        if ('ref' in what) setAsked({ ref: what.ref, over: read });
        setWriting(false);
        return done(null, ASK_WORDS.asked(name));
      },
      ASK_WORDS.offline,
    );
  const drop = (ask: ServiceAsk) =>
    void act(
      `drop ${ask.id}`,
      dropServiceAsk.name,
      () => runCommand(registry, db, user, dropServiceAsk, { ask: { id: ask.id, version: ask.version, campaignId, ownerUserId: character.ownerUserId } }),
      () => done(null, ASK_WORDS.dropped(ask.state, askName(ask))),
      ASK_WORDS.offline,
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
  /** The button that pays. */
  const payButton = (due: Due, main: boolean) => (
    <PriceButton wide={!main} variant={main ? 'primary' : 'secondary'} verb={due.thing ? 'Buy' : 'Pay'} name={due.name} price={priceShown(coins, due.price)} busy={busy === due.id} onClick={() => (due.onItem ? setPicking(due.id) : void pay(due))} />
  );
  /** A line's button: it pays, or asks where the GM names the price; none while its ask is on its way to the list. */
  const lineButton = (row: ServiceRow, main: boolean) => {
    if (row.price) return payButton(lineDue(row, row.price), main);
    if (asked?.ref === row.ref && asked.over === read) return null;
    return <RowAct icon="pointing" word={ASK_WORDS.ask} label={`Ask for ${row.name}`} main={main} busy={busy === row.ref} onClick={() => askFor(row.ref, { ref: row.ref }, row.name)} />;
  };
  const stateOf = (ask: ServiceAsk) => (ask.state === 'waiting' ? ASK_WORDS.waiting : ask.state === 'notAvailable' ? ASK_WORDS.notAvailable : null);
  const letGo = (ask: ServiceAsk) => (
    <button type="button" className="button-secondary" aria-busy={busy === `drop ${ask.id}` || undefined} onClick={() => drop(ask)}>
      <Icon name="cancel" size={24} />
      {ask.state === 'waiting' ? 'Take back' : 'Leave it'}
    </button>
  );
  const askRow = (ask: ServiceAsk): CounterRow => {
    const state = stateOf(ask);
    return {
      key: ask.id,
      name: askName(ask),
      under: perWords(rows.find((row) => row.ref === ask.at?.ref)?.per ?? ''),
      onOpen: () => setOpened(ask.id),
      beside: state && <span className="town-services__state">{state}</span>,
      act: ask.price ? payButton(askDue(ask, ask.price), false) : ask.state === 'notAvailable' ? <RowAct icon="cancel" word="Leave it" label={`Leave ${askName(ask)}`} busy={busy === `drop ${ask.id}`} onClick={() => drop(ask)} /> : null,
    };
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
    under: unbroken([perWords(row.per), row.price ? '' : askShown(coins, row.ask)].filter(Boolean).join(', ')),
    onOpen: () => setOpened(row.ref),
    beside: asked?.ref === row.ref && asked.over === read && !row.price ? <span className="town-services__state">{ASK_WORDS.waiting}</span> : null,
    act: lineButton(row, false),
  });

  return (
    <TownCounter
      title={place.title || read?.name || name || SERVICE_WORDS.title}
      place={place.here === null ? null : { icon: 'sewing-needle', here: place.here }}
      words={place.words}
      purse={read?.purse ? coinLine(coins, read.purse) : null}
      under={
        read?.open && (
          <button type="button" className="button-secondary" aria-haspopup="dialog" onClick={() => setWriting(true)}>
            <Icon name="quill-ink" size={24} />
            {SERVICE_WORDS.another}
          </button>
        )
      }
      onLeave={onClose}
      over={
        <>
          {open && read && <ServiceDetails row={open} setting={read.setting} links={links} foot={lineButton(open, true)} onClose={() => setOpened(null)} />}
          {openAsk && read && (
            <ServiceDetails
              row={rows.find((row) => row.ref === openAsk.at?.ref) ?? { name: openAsk.name || SERVICE_WORDS.another, per: '', ask: '', note: '', item: null }}
              setting={read.setting}
              links={links}
              foot={
                <>
                  {letGo(openAsk)}
                  {openAsk.price && payButton(askDue(openAsk, openAsk.price), true)}
                </>
              }
              onClose={() => setOpened(null)}
            >
              {openAsk.words !== null && <p>{quoted(openAsk.words)}</p>}
              {stateOf(openAsk) && <p className="town-services__state">{stateOf(openAsk)}</p>}
            </ServiceDetails>
          )}
          {writing && <AskInWords title={SERVICE_WORDS.another} busy={busy === 'words'} explain={explain} onAsk={(words) => askFor('words', { words }, SERVICE_WORDS.one)} onClose={() => setWriting(false)} />}
          {picks && <TownLeaveItem db={db} campaignId={campaignId} characterId={character.id} service={picks.name} price={priceShown(coins, picks.price)} busy={busy === picks.id} onPay={(line) => void leave(picks, line)} onClose={() => setPicking(null)} />}
          {readyItem && <TownLeftItem item={readyItem} busy={busy === readyItem.id} onCollect={() => void collect(readyItem)} onClose={() => setReady(null)} />}
          {sheet}
        </>
      }
    >
      {!read && !failed && <SkeletonRows rows={4} label={SERVICE_WORDS.reading} />}
      {failed && <NotRead what="the services" onRetry={again} />}
      {read && lines.length + asks.length + left.length === 0 && <BookTable title={SERVICE_WORDS.title} head={['']} wordsColumn={0} rows={[[<span key="none" className="town-services__none">{SERVICE_WORDS.none}</span>]]} />}
      {lines.length + asks.length + left.length > 0 && (
        <div className="town-services">
          <CounterTable title={SERVICE_WORDS.title} head={['Service', '']} rows={[...asks.map(askRow), ...left.map(leftRow), ...lines.map(counterRow)]} />
        </div>
      )}
    </TownCounter>
  );
}
