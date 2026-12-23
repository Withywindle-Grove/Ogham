// The Add item sheet's creation variant (06 Add item sheet; cr-14, mockup creation/06; m5b-0c slice 5): the Gear
// step's shop. The step's tally at the top (Gold to spend, the load, Undo last), the items for sale grouped by category,
// collapsed (a search opens the matches in every category), each row's price and an Add that buys at once (how many is
// asked only for a stackable item), what a row can't afford answered in words, and Done shopping. A bundle adds its
// units. The Pack tab's Add item is `PackAddItem` (LR-8, 85-C1), which never pays.
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { chargesOf } from '../modules/inventory/charges.ts';
import { addItem, equipItem, type InventoryLine, type NamedCarrier } from '../modules/inventory/inventory.ts';
import { baseArmourChoices } from '../modules/characters/play.ts';
import { BaseArmourChoice } from './BaseArmour.tsx';
import { entryByRef, type ResolvedEntry } from '../modules/library/stack.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { checkEquip, EquipWarningCard, type EquipCheck } from './EquipWarning.tsx';
import { registry } from './services.ts';
import { searchDone } from '../ui/searchDone.ts';
import './PackScreen.css';
import { useErrorToast } from '../ui/ToastHost.tsx';
import { isWornSlot, roomLeft } from '../modules/inventory/packView.ts';
import { equipPlan } from '../modules/inventory/wieldHands.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { DestinationList, StockRow, type Destination } from '../ui/parts.tsx';
import { Icon } from '../ui/icons.tsx';
import { rememberPlace, startingPlace } from './lastPlace.ts';
import { ItemEntry } from './ItemEntry.tsx';
import { useLinkDetails } from './LinkedNote.tsx';
import { bundleOf, copyOf, forSale } from './itemCopy.ts';
import type { ShopBuy, ShopMode } from './shopMode.ts';
import { tappedButton } from '../ui/onScreen.ts';

/** "magic-misc" → "Magic misc" when the setting rules give no name. */
const tidied = (id: string) => (id ? `${id.charAt(0).toUpperCase()}${id.slice(1).replace(/[-_]+/g, ' ')}` : 'Other');

export function AddItem({
  db,
  user,
  campaign,
  carrier,
  setting,
  mode,
  containers,
  lines,
  shop,
}: {
  /** Everything the carrier has, for the equip checks when it goes straight on. */
  lines: InventoryLine[];
  db: Db;
  user: CurrentUser;
  campaign: Pick<OpenCampaign, 'id' | 'name'>;
  carrier: NamedCarrier;
  setting: CampaignSetting;
  mode: EncumbranceMode;
  containers: InventoryLine[];
  /** The Gear step's shop. */
  shop: ShopMode;
}) {
  const searchId = useId();
  const blocked = useBlockedSheet();
  // pp-10: an opened item's notes open what their links name.
  const links = useLinkDetails(db, campaign.id);
  const [query, setQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const [picked, setPicked] = useState<ResolvedEntry | null>(null);
  // A shop row's item opened to read (R3-10).
  const [reading, setReading] = useState<ResolvedEntry | null>(null);
  const [qty, setQty] = useState(1);
  const [place, setPlace] = useState<string>('carried');
  // Magic armour whose base is picked when it's found (ruled 2026-10-29): asked once, here; optional.
  const [baseArmour, setBaseArmour] = useState<string | null>(null);
  // The thing being bought, from the tap on: its card alone says so.
  const [buyingNow, setBuyingNow] = useState<ResolvedEntry | null>(null);
  const busy = picked !== null && picked === buyingNow;
  const setProblem = useErrorToast();
  // Going straight on runs the Pack's own equip checks (ruled 2026-10-25).
  const [warned, setWarned] = useState<{ check: EquipCheck; buy: ShopBuy } | null>(null);
  const bySlots = mode === 'slot';

  // The shop offers what's for sale at a price ("For sale in shops", ruled 2026-10-23). Only items that exist under
  // the campaign's options (of-3).
  const offered = entriesInPlay(setting.items).filter((e) => forSale(e) && shop.price(e) !== null);
  const words = query.trim().toLowerCase();
  const matching = offered.filter((e) => !words || e.name.toLowerCase().includes(words));
  // Grouped by category: the setting rules' names and order first, then the rest by tidied name.
  const groups = [...new Set(matching.map((e) => (typeof e.data.category === 'string' ? e.data.category : '')))]
    .map((id) => ({ id, name: setting.itemCategories.get(id)?.name ?? tidied(id), order: setting.itemCategories.get(id)?.order ?? 1000 }))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  const slot = picked && typeof picked.data.slot === 'string' ? picked.data.slot : '';
  const choosing = picked !== null;
  const bundle = picked ? bundleOf(picked) : 1;
  const bases = picked ? baseArmourChoices(picked.data.armour) : null;
  const itemName = (id: string) => entryByRef(setting.items, 'item', id)?.name ?? id;
  // A sub-form opens scrolled to its first field (ruled 2026-10-24).
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (choosing) form.current?.scrollIntoView?.({ block: 'start' });
  }, [choosing]);

  // Where it goes (B19): the place list for an item with this slot; it starts on the last place used for that kind.
  const placesFor = (itemSlot: string): Destination[] => [
    ...(carrier.actorId ? [{ id: 'equipped', name: isWornSlot(itemSlot) ? 'Worn' : 'In hand', group: 'Equipped' as const }] : []),
    { id: 'carried', name: carrier.actorId ? 'Carried' : 'Party Stash', group: 'Containers' as const },
    ...containers.map((c) => {
      const room = roomLeft(c, lines, mode);
      return { id: c.id, name: c.name, group: 'Containers' as const, room: room ? `${room.left} of ${room.of} left` : undefined, blocked: room && room.left === 0 ? 'Full' : undefined };
    }),
  ];
  const startPlace = (category: string, itemSlot: string) => {
    // "Equipped" is a choice, never where the list starts: the first with room is a container.
    const places = placesFor(itemSlot);
    const start = startingPlace('put', category, places);
    return start === 'equipped' || start === null ? (places.find((p) => p.group === 'Containers' && !p.blocked)?.id ?? 'carried') : start;
  };

  // The card that is open, for a buy that ends later (a closure would read the one open at its tap).
  const openCard = useRef<ResolvedEntry | null>(null);
  function show(entry: ResolvedEntry | null) {
    openCard.current = entry;
    setPicked(entry);
    setWarned(null);
  }
  function pick(entry: ResolvedEntry) {
    show(entry);
    setQty(1);
    setBaseArmour(null);
    setPlace(startPlace(copyOf(entry).category, typeof entry.data.slot === 'string' ? entry.data.slot : ''));
    setProblem(null);
  }

  // Buys go one after the other, each with its checks (#1986). A second tap on a thing buys nothing until the first shows
  // as bought (the coin left goes down); a tap on another thing, or a later one, waits its turn.
  const buying = useRef(new Map<ResolvedEntry, object>());
  async function buyOnce(entry: ResolvedEntry, buy: (shown: () => void) => Promise<unknown>) {
    if (buying.current.has(entry)) return;
    const mine = {};
    buying.current.set(entry, mine);
    setBuyingNow(entry);
    const shown = () => {
      if (buying.current.get(entry) !== mine) return;
      buying.current.delete(entry);
      setBuyingNow((now) => (now === entry ? null : now));
    };
    await shop.during(() => buy(shown)).finally(shown);
  }

  function add(event: FormEvent) {
    event.preventDefault();
    if (!picked) return;
    const button = (event.nativeEvent as SubmitEvent).submitter ?? null;
    const buy: ShopBuy = { entry: picked, item: copyOf(picked), qty, place, baseArmourId: bases ? baseArmour : null };
    void buyOnce(picked, (shown) => checkAndPut(buy, button, shown));
  }
  async function checkAndPut(buy: ShopBuy, button: Element | null, shown: () => void) {
    setProblem(null);
    // The shop answers what can't be afforded instead of buying it (never greyed): the pop-up from the tapped button
    // (page 92 part 2, 92-8), not a toast.
    const { entry, item } = buy;
    const short = shop.short(entry, buy.qty);
    if (short) return blocked.explain(short, '', button);

    if (buy.place === 'equipped' && carrier.actorId) {
      const going = { id: 'new', name: item.name, details: entry.data, sourceEntryId: entry.packEntryId, equipped: true } as unknown as InventoryLine;
      const check = await checkEquip(db, user.id, campaign.id, carrier.actorId, going, lines);
      if (check.blocked.length > 0 || check.warnings.length > 0) return setWarned({ check, buy });
    }
    return put(buy, [], shown);
  }

  /** Adds it, after taking off what's in its way (an offer from an equip warning). */
  const finish = (buy: ShopBuy, takeOff: InventoryLine[] = []) => buyOnce(buy.entry, (shown) => put(buy, takeOff, shown));
  async function put({ entry, item, qty, place, baseArmourId }: ShopBuy, takeOff: InventoryLine[], shown: () => void) {
    setWarned(null);
    for (const other of takeOff) {
      const off = await runCommand(registry, db, user, equipItem, { line: { id: other.id, carrier }, equipped: false });
      if (!off.ok) return setProblem(off.message);
    }
    // Into the hands by the two-hands rule (#1016; sc-3): past two hands it is added carried, on a line of its own, then
    // put on as the item sheet's In hand does, so what that puts away comes back with the put-on's Undo.
    const first = takeOff.map((l) => l.id);
    const plan = equipPlan({ id: 'new', name: item.name, category: item.category, details: entry.data, equipped: false }, lines, first);
    const putsAway = place === 'equipped' && plan.putAway.length > 0;
    const added = await runCommand(registry, db, user, addItem, {
      carrier,
      item,
      // A bundle adds its units ("Torches (6)" → 6 torches).
      qty: qty * bundleOf(entry),
      howGot: 'bought',
      cost: shop.cost(entry, qty),
      containerLineId: place === 'carried' || place === 'equipped' ? null : place,
      equipped: place === 'equipped' && !putsAway,
      join: !putsAway,
      // The setting rules hide this kind of item's charges: its total will be the GM's.
      chargesHidden: setting.charges.hidden && chargesOf({ category: item.category, details: entry.data }, setting.charges) !== null,
      baseArmourId,
    });
    const line = added.ok ? added.value : null;
    const on = putsAway && line ? await runCommand(registry, db, user, equipItem, { line: { id: line.id, carrier, version: line.version }, equipped: true, lines: [...lines, line], first }) : null;
    if (!added.ok) return setProblem(added.message);
    if (place !== 'equipped') rememberPlace('put', item.category, place);
    // Bought: back to the shop's list, the step's tally updated.
    shown();
    const told = shop.onBought(entry, added.value, qty, on?.ok ? plan.words : undefined);
    if (openCard.current === entry) show(null);
    // Bought but not put on: said after the purchase's own toast, which would take its place.
    await told;
    if (on && !on.ok) setProblem(on.message);
  }

  /** The shop's Add on a single item: bought at once, carried (how many is asked only for a stackable one). */
  const buyNow = (entry: ResolvedEntry) => buyOnce(entry, (shown) => putOne(entry, shown));
  async function putOne(entry: ResolvedEntry, shown: () => void) {
    // A refusal the app knows at once: a pop-up, not a toast (page 92 part 2, 92-T).
    const short = shop.short(entry, 1);
    if (short) return blocked.explain(short, '', tappedButton());
    setProblem(null);
    const item = copyOf(entry);
    const added = await runCommand(registry, db, user, addItem, {
      carrier,
      item,
      qty: bundleOf(entry),
      howGot: 'bought',
      cost: shop.cost(entry, 1),
      containerLineId: null,
      equipped: false,
      chargesHidden: setting.charges.hidden && chargesOf({ category: item.category, details: entry.data }, setting.charges) !== null,
      baseArmourId: null,
    });
    if (!added.ok) return setProblem(added.message);
    shown();
    await shop.onBought(entry, added.value, 1);
  }

  const row = (entry: ResolvedEntry) => {
    const copy = copyOf(entry);
    const amount = bySlots ? (copy.slots === null ? '' : `${copy.slots} ${copy.slots === 1 ? 'slot' : 'slots'}`) : copy.weightCoin === null ? '' : `${copy.weightCoin} coins`;
      // The stock row (cs-21, picture creation/final 21-F5): the name opens its entry (R3-10); what it is and its weight,
      // the price at the right; Buy buys one at once, or opens the count screen for a thing that stacks. The source is
      // in the entry.
      const blurb = typeof entry.data.blurb === 'string' ? entry.data.blurb.trim().replace(/\.$/, '') : '';
      const weight = amount ? (bySlots ? amount : `${amount}' weight`) : '';
      return (
        <StockRow
          key={`${entry.packId}:${entry.packEntryId}`}
          name={entry.name}
          line={[blurb, weight].filter(Boolean).join('. ')}
          price={shop.price(entry) ?? ''}
          warn={shop.note(entry) || undefined}
          onOpen={() => setReading(entry)}
          onBuy={() => (copy.stack > 1 ? pick(entry) : void buyNow(entry))}
        />
      );
  };

  const readingSheet =
    shop && reading ? (
      <ItemEntry
        item={reading}
        links={links}
        rulesSets={setting.rulesSets}
        cost={shop.price(reading) ?? undefined}
        onPick={() => {
          const entry = reading;
          setReading(null);
          if (copyOf(entry).stack > 1) pick(entry);
          else void buyNow(entry);
        }}
        onClose={() => setReading(null)}
      />
    ) : null;

  return (
    <section className="pack add-item" aria-label="Add an item">
      {readingSheet}
      <button type="button" className="button-quiet" onClick={shop.onDone}>
        ‹ Gear
      </button>
      <h1 className="pack__title">Shop</h1>
      {shop.top}
      {!choosing && (
        <>
          {/* The search stays at the top while the list scrolls, so the keyboard never hides it. */}
          <div className="field add-item__search">
            <label className="visually-hidden" htmlFor={searchId}>
              Search items
            </label>
            <input
              id={searchId}
              className="field__input"
              type="search" {...searchDone}
              autoComplete="off"
              // The shop shows its placeholder, its label kept for a screen reader (cs-21).
              placeholder="Search items"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onFocus={(event) => event.currentTarget.scrollIntoView?.({ block: 'start' })}
            />
          </div>
          {offered.length === 0 && <p className="auth__meta">The campaign’s setting rules have no items for sale yet.</p>}
          {words !== '' && matching.length === 0 && offered.length > 0 && <p className="auth__meta">Nothing for sale by that name.</p>}
          {groups.map((group) => {
            // A search opens every category with matches; otherwise they start closed.
            const open = words !== '' || openGroups.includes(group.id);
            const entries = matching.filter((e) => (typeof e.data.category === 'string' ? e.data.category : '') === group.id);
            return (
              <section key={group.id || 'other'} className="pack__group" aria-label={group.name}>
                <button
                  type="button"
                  className="pack__group-toggle add-item__group-toggle"
                  aria-expanded={open}
                  onClick={() => setOpenGroups(open ? openGroups.filter((id) => id !== group.id) : [...openGroups, group.id])}
                >
                  {/* The shop's fold (cs-37, 21-F5): its name and count, the chevron at the right, down folded, up open. */}
                  <span className="add-item__group-name">{`${group.name}: ${entries.length}`}</span>
                  <span className={`creation-fold__mark${open ? ' creation-fold__mark--open' : ''}`} aria-hidden="true">
                    <Icon name="chevron" size={20} />
                  </span>
                </button>
                {open && <ul className="pack__rows">{entries.map(row)}</ul>}
              </section>
            );
          })}
          <div className="add-item__shop-foot">
            <button type="button" className="button-primary" onClick={shop.onDone}>
              Done shopping
            </button>
          </div>
          {/* Buy's refusal (what can't be afforded) from the list: the pop-up (page 92 part 2, 92-T). */}
          {blocked.sheet}
        </>
      )}

      {/* Once an item is picked, its card takes the screen: nothing to scroll for. */}
      {picked && (
        <form ref={form} className="pack__sheet add-item__form" onSubmit={add}>
          <button
            type="button"
            className="button-quiet add-item__back"
            onClick={() => {
              show(null);
              setProblem(null);
            }}
          >
            ‹ Back to the list
          </button>
          <p className="pack__name">
            {picked.name}
            {bundle > 1 && <span className="auth__meta">, {`${bundle} × ${typeof picked.data.unitName === 'string' ? picked.data.unitName : 'unit'} each`}</span>}
          </p>
          <p className="pack__count">
            <button type="button" className="button-quiet" aria-label="One fewer" onClick={(event) => (qty <= 1 ? blocked.explain("Can't go lower", 'One is the fewest you can add.', event.currentTarget) : setQty(qty - 1))}>
              −
            </button>
            <span>{qty}</span>
            {blocked.sheet}
            <button type="button" className="button-quiet" aria-label="One more" onClick={() => setQty(qty + 1)}>
              +
            </button>
          </p>
          {bases && (
            <>
              <span className="label">Which base armour? (or choose later from AC)</span>
              <BaseArmourChoice choices={bases} nameOf={itemName} selected={baseArmour} onPick={setBaseArmour} />
            </>
          )}
          {/* Where it goes: the shared destination list (B19, ruled 2026-10-25), long names never breaking a row. */}
          <span className="label">Where it goes</span>
          <DestinationList
            label="Where it goes"
            destinations={placesFor(slot)}
            selected={place}
            onSelect={setPlace}
            onBlocked={(why) => blocked.explain(why === 'Full' ? 'That container is full.' : why, '', tappedButton())}
          />
          {warned?.buy.entry === picked && (
            <EquipWarningCard
              itemName={warned.buy.item.name}
              check={warned.check}
              busy={busy}
              onKeep={() => setWarned(null)}
              onAnyway={() => void finish(warned.buy)}
              onOffer={(first) => void finish(warned.buy, first)}
            />
          )}
          <p className="add-item__cost">{shop.cost(picked, qty)}</p>
          <button type="submit" className="button-primary add-item__add" aria-busy={busy}>
            {busy ? 'Buying…' : `Buy ${qty}`}
          </button>
        </form>
      )}
    </section>
  );
}
