// The GM's stock as the book's table, in a shop's sheet (loop 5b piece J, TC10; spec docs/specs/town-rest.md "Piece J";
// page 19 frames TW8j and TW8k form (B), TW8 and TW3, approved 2026-11-14, ap-13; tn-4 to tn-6, sh-2). The book's
// table (`BookTable`, its stacked variant at a narrow width): the title bar with the goods list's name; heads Item,
// Price, Availability, Stocked?; striped 52 px rows. Item opens the thing's entry; Availability is the die's glyph and
// "x-in-y", "Always" or nothing; Stocked? the built `StockToggle`, a flip `stock.set` for the campaign's day at once with
// Undo (the record the ask card flips). Form (B): the things to decide today, then "Always to be had" and "Not sold in
// <size>" folded; a short shop's table carries every thing. A find field over a long one; Reset (`stock.reset`), one
// line and one Undo. The rows are parted in src/modules/requests/stockTable.ts.
import { useEffect, useId, useState } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { readClock } from '../modules/expedition/clock.ts';
import { loadClockNow } from '../modules/expedition/lightPlay.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { availabilityEntryLines, loadStockLines, resetStock, setStock, type StockLine } from '../modules/requests/shopStock.ts';
import { foldNote, loadPackShopStock, notSoldLabel, resetIds, stockForm, stockRows, type StockRow, type StockShop, type StockThing } from '../modules/requests/stockTable.ts';
import { BookTable, FoldedGroup } from '../ui/creation.tsx';
import { SheetScope } from '../ui/Dialog.tsx';
import { SkeletonRows, StackedButton, StockToggle } from '../ui/parts.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { forSale } from '../modules/library/forSale.ts';
import { priceText } from '../modules/inventory/coinWords.ts';
import { loadCampaignSetting } from './campaignSetting.ts';
import { ItemEntry } from './ItemEntry.tsx';
import { useLinkDetails } from './LinkedNote.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { Lines } from './RulesBrowser.tsx';
import { registry } from './services.ts';
import { useTapGlow } from './tapGlow.ts';
import { useOneAtATime } from './useOneAtATime.ts';
import { StockChance } from './TownRequestCards.tsx';
import { searchDone } from '../ui/searchDone.ts';
import './StockTable.css';
import { entryByRef } from '../modules/library/stack.ts';

/** An item as the table opens its entry. */
interface Entry {
  packEntryId: string;
  name: string;
  data: Record<string, unknown>;
  /** Its pack: a link in its notes naming no pack is looked for there (pp-10). */
  packId?: string;
}

/** The stock as read: the list's name, its things (with their entries), the campaign's day and the day's answers. */
interface StockRead {
  listName: string;
  things: (StockThing & { entry: Entry | null })[];
  day: number;
  lines: StockLine[];
  /** The setting's rules sets, lowest first: an opened item reads its qualities' words from them (FX2-8). */
  rulesSets: readonly Record<string, unknown>[];
}

/** The title bar's words for a setting's shop, which names no goods list (the pack's shop gives its own name). */
const SETTING_LIST = 'Things for sale';

/**
 * The shop's things and today's answers: a pack's shop its own stock lines, each line's price and availability winning
 * over the item's (sh-2); a setting's shop the setting's things for sale. Null when any part couldn't be read.
 */
async function readStock(db: Db, user: CurrentUser, campaignId: string, shop: StockShop): Promise<StockRead | null> {
  const [settings, setting, seconds, packShop] = await Promise.all([
    loadCampaignSettings(db, campaignId),
    loadCampaignSetting(db, user.id, campaignId),
    loadClockNow(db, campaignId),
    shop.pack ? loadPackShopStock(db, shop.pack.packId, shop.pack.entryId) : Promise.resolve(null),
  ]);
  if (!settings || !setting || seconds === null || (shop.pack && !packShop)) return null;
  const day = readClock(seconds, campaignUnits(settings, setting.rulesSets)).day;
  const lines = await loadStockLines(db, campaignId, shop.stockKey, day);
  if (!lines) return null;
  const items = entriesInPlay(setting.items);
  const things = packShop
    ? packShop.lines.map((line) => {
        const entry = entryByRef(items, 'item', line.itemId) ?? null;
        return { itemId: line.itemId, name: entry?.name ?? line.itemId, price: priceText(line.price) || priceText(entry?.data.value), availability: line.availability ?? entry?.data.availability, entry };
      })
    : items.filter(forSale).map((entry) => ({ itemId: entry.packEntryId, name: entry.name, price: priceText(entry.data.value), availability: entry.data.availability, entry }));
  return { listName: packShop?.name || SETTING_LIST, things, day, lines, rulesSets: setting.rulesSets };
}

export interface StockTableProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  shop: StockShop;
  /** The town's size as its pack names it; null when it isn't known (a thing sold by size then waits on "?", tn-6). */
  townSize: string | null;
}

const HEAD = ['Item', 'Price', 'Availability', 'Stocked?'];
/** Each column's place in the stacked form (TW8k): the name on its own line, then availability, price and the toggle. */
const STACK = ['stock-table__item', 'stock-table__price', 'stock-table__chance', 'stock-table__stocked'];

export function StockTable({ db, user, campaignId, shop, townSize }: StockTableProps) {
  const show = useToast();
  const blocked = useBlockedSheet();
  const { glow, glowClass } = useTapGlow();
  const findId = useId();
  const [read, setRead] = useState<StockRead | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  const logVersion = useLogVersion();
  const [find, setFind] = useState('');
  const [reading, setReading] = useState<StockRead['things'][number] | null>(null);
  // pp-10: an opened item's notes open what their links name.
  const links = useLinkDetails(db, campaignId);

  useEffect(() => {
    let live = true;
    void readStock(db, user, campaignId, shop).then(
      (found) => live && setRead(found ?? 'failed'),
      () => live && setRead('failed'),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read again for a new shop, after a write (`version`), or after any change in the log (`logVersion`: the day may have turned)
  }, [db, campaignId, shop.stockKey, version, logVersion]);

  // One change at a time: a second flip before the first lands is ignored.
  const once = useOneAtATime();
  const again = () => setVersion((n) => n + 1);

  if (read === null) return <SkeletonRows rows={3} label="Reading the stock" />;
  if (read === 'failed') {
    return (
      <div className="stock-table__failed" role="alert">
        <p className="place-page__hint">Couldn't read this shop's stock. Check your connection and try again.</p>
        <button type="button" className="button-secondary button-secondary--small" onClick={() => {
            setRead(null);
            again();
          }}>
          Try again
        </button>
      </div>
    );
  }

  const day = read.day;
  const rows = stockRows(read.things, townSize, read.lines);
  const form = stockForm(rows, find);
  const folded = form.always.length > 0 || form.notSold.length > 0;
  const entryOf = new Map(read.things.map((t) => [t.itemId, t.entry]));

  // Toasts (page 92 part 2, nfg-7g): a row's answer is on/off (92-6), no toast; its toggle glows once and reads the
  // answer, the log keeps the Undo. Reset says itself in place (92-7: every row back on "?"); with nothing to put back,
  // the pop-up from Reset (92-8). A refusal keeps the error toast (late, 92-10).
  const flip = (row: StockRow, answer: 'in' | 'out') =>
    void once(async () => {
      const done = await runCommand(registry, db, user, setStock, { campaignId, serviceId: shop.stockKey, itemId: row.itemId, day, answer });
      if (!done.ok) return show({ text: done.message, error: true });
      again();
      glow(row.itemId);
    });

  const reset = () =>
    void once(async () => {
      const itemIds = resetIds(rows);
      if (itemIds.length === 0) return blocked.explain('Nothing here has a chance to roll, so nothing goes back on “?”.', '');
      const done = await runCommand(registry, db, user, resetStock, { campaignId, serviceId: shop.stockKey, day, itemIds });
      if (!done.ok) return show({ text: done.message, error: true });
      again();
    });

  const cells = (row: StockRow) => {
    const entry = entryOf.get(row.itemId);
    return [
      entry ? (
        <button type="button" className="button-quiet button-quiet--inline stock-table__name" aria-haspopup="dialog" onClick={() => setReading(read.things.find((t) => t.itemId === row.itemId) ?? null)}>
          {row.name}
        </button>
      ) : (
        row.name
      ),
      row.price,
      row.cell ? <StockChance chance={row.cell} /> : null,
      <span className={glowClass('stock-table__toggle', row.itemId)}>
        <StockToggle thing={row.name} state={row.answer} onChange={(answer) => flip(row, answer)} />
      </span>,
    ];
  };
  const table = (title: string, list: readonly StockRow[], bar = true) => <BookTable title={title} head={HEAD} rows={list.map(cells)} wordsColumn={0} stack={STACK} bar={bar} titleStart className="stock-table" />;

  if (read.things.length === 0) {
    return (
      <div className="stock-table__wrap">
        <h3 className="book-subhead">In stock today</h3>
        <p className="place-page__hint">This shop lists nothing for sale.</p>
      </div>
    );
  }

  const opened = reading?.entry ?? null;
  const sold = reading ? availabilityLines(reading.availability) : [];
  return (
    <div className="stock-table__wrap">
      {blocked.sheet}
      {form.long && (
        <div className="field">
          <label className="visually-hidden" htmlFor={findId}>
            Find something by name
          </label>
          <input id={findId} className="field__input" type="search" {...searchDone} autoComplete="off" placeholder="Find something by name" value={find} onChange={(e) => setFind(e.target.value)} />
        </div>
      )}
      <div className="stock-table__head">
        <h3 className="book-subhead">{folded ? 'To decide today' : 'In stock today'}</h3>
        <StackedButton icon="refresh" label="Reset" aria-label="Reset today's stock" onClick={reset} />
      </div>
      {form.table.length > 0 ? table(read.listName, form.table) : <p className="place-page__hint">{find.trim() ? 'Nothing on the list by that name.' : 'Nothing to decide today.'}</p>}
      {form.always.length > 0 && (
        <FoldedGroup label="Always to be had" note={foldNote(form.always, 'in')}>
          {table(`${read.listName}: always to be had`, form.always, false)}
        </FoldedGroup>
      )}
      {form.notSold.length > 0 && (
        <FoldedGroup label={notSoldLabel(townSize)} note={foldNote(form.notSold, 'out')}>
          {table(`${read.listName}: ${notSoldLabel(townSize).toLowerCase()}`, form.notSold, false)}
        </FoldedGroup>
      )}
      {opened && reading && (
        // The entry opened from the sheet keeps its own form (a pop-up, not placed in the sheet).
        <SheetScope.Provider value={false}>
          <ItemEntry item={opened} rulesSets={read.rulesSets} cost={reading.price || undefined} extra={sold.length > 0 ? <Lines lines={sold} kv /> : undefined} links={links} onClose={() => setReading(null)} />
        </SheetScope.Provider>
      )}
    </div>
  );
}

/**
 * Where the thing is sold and its rarity, in its entry (TW8b): the lines the row never shows. None when it says
 * nothing, so the entry passes no part and says "nothing more" (cef-9; review of PR 713, nit 2).
 */
function availabilityLines(availability: unknown): { label: string; value: string }[] {
  // An availability in words (tac-6) is said as it is written.
  return typeof availability === 'string' && availability.trim() ? [{ label: 'Sold in', value: availability.trim() }] : availabilityEntryLines(availability);
}
