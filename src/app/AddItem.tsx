// The Add item sheet's creation variant (06 Add item sheet; cr-14, mockup creation/06; m5b-0c slice 5): the Gear
// step's shop. The step's tally at the top (Gold to spend, the load, Undo last), the items for sale grouped by category,
// collapsed (a search opens the matches in every category), each row's price and an Add that buys at once (how many is
// asked only for a stackable item), what a row can't afford answered in words, and Done shopping. A bundle adds its
// units. The Pack tab's Add item is `packPage/PackAdd.tsx`, which never pays.
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { InventoryLine, NamedCarrier } from '../modules/inventory/inventory.ts';
import { baseArmourChoices, startsUnidentified } from '../modules/characters/play.ts';
import { BaseArmourChoice } from './BaseArmour.tsx';
import { entryByRef, type ResolvedEntry } from '../modules/library/stack.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { checkEquip, EquipWarningCard, type EquipCheck } from './EquipWarning.tsx';
import { searchDone } from '../ui/searchDone.ts';
import './PackScreen.css';
import { isWornSlot, roomLeft } from '../modules/inventory/packView.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { forSale } from '../modules/library/forSale.ts';
import { CreationBar } from '../ui/creation.tsx';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { SmallName } from '../ui/SmallName.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { DestinationList, StackedButton, StockRow, StockRows, type Destination } from '../ui/parts.tsx';
import { Icon } from '../ui/icons.tsx';
import { rememberPlace, startingPlace, UNTOLD } from './lastPlace.ts';
import { acStyleOf } from './fromSetting.ts';
import { ItemEntry } from './ItemEntry.tsx';
import { useLinkDetails } from './LinkedNote.tsx';
import { bundleOf, copyOf } from './itemCopy.ts';
import type { ShopBuy, ShopMode } from './shopMode.ts';
import { useHandsFull } from './useHandsFull.tsx';
import { equipPlan } from '../modules/inventory/wieldHands.ts';
import { tappedButton } from '../ui/onScreen.ts';
import { plainTrimmed } from '../modules/library/linkMarks.ts';

/** The most of one thing bought at once. */
const MOST = 999;

/** Two taps this close (ms) are one buy. */
const DOUBLE_TAP = 400;
const sinceOpen = () => performance.now();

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
  check: checkNow,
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
  /** The setting's equip checks for a thing going straight on; null while what they need isn't read. */
  check: ((entry: ResolvedEntry) => EquipCheck) | null;
}) {
  const searchId = useId();
  const blocked = useBlockedSheet();
  const hands = useHandsFull();
  const toast = useToast();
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
  const [checking, setChecking] = useState(false);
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
  const cost = picked && shop.price(picked) ? shop.cost(picked, qty) : '';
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
  /** The kind this device keeps its place by (lastPlace.ts). */
  const kindOf = (entry: ResolvedEntry) => (startsUnidentified(entry.data, setting.rulesSets) ? UNTOLD : copyOf(entry).category);
  const startPlace = (category: string, itemSlot: string) => {
    // "Equipped" is a choice, never where the list starts: the first with room is a container.
    const places = placesFor(itemSlot);
    const start = startingPlace('put', category, places);
    return start === 'equipped' || start === null ? (places.find((p) => p.group === 'Containers' && !p.blocked)?.id ?? 'carried') : start;
  };

  // A double tap buys once (#1986): a second tap on the thing just bought, or on whatever lies under a card that just
  // closed, is not another buy.
  const last = useRef<{ entry: ResolvedEntry; at: number; closed: boolean } | null>(null);
  function show(entry: ResolvedEntry | null) {
    setPicked(entry);
    setWarned(null);
  }
  function pick(entry: ResolvedEntry) {
    last.current = null;
    show(entry);
    setQty(1);
    setBaseArmour(null);
    setPlace(startPlace(kindOf(entry), typeof entry.data.slot === 'string' ? entry.data.slot : ''));
  }

  const doubled = (entry: ResolvedEntry) => last.current !== null && sinceOpen() - last.current.at < DOUBLE_TAP && (last.current.closed || last.current.entry === entry);
  function buy(what: ShopBuy, takeOff: InventoryLine[] = []) {
    if (doubled(what.entry)) return;
    last.current = { entry: what.entry, at: sinceOpen(), closed: picked !== null };
    if (what.place !== 'equipped' && picked) rememberPlace('put', kindOf(what.entry), what.place);
    show(null);
    shop.buy(what, takeOff);
  }

  // The card that is open: a check that ends after it was closed asks nothing, and says that nothing was bought (#2111).
  const openCard = useRef<ResolvedEntry | null>(null);
  useEffect(() => {
    openCard.current = picked;
  }, [picked]);
  async function add(event: FormEvent) {
    event.preventDefault();
    if (!picked || checking) return;
    // The shop answers what can't be afforded instead of buying it (never greyed): the pop-up from the tapped button
    // (page 92 part 2, 92-8), not a toast.
    const short = shop.short(picked, qty);
    if (short) return blocked.explain(short, '', (event.nativeEvent as SubmitEvent).submitter ?? null);
    const what: ShopBuy = { entry: picked, qty, place, baseArmourId: bases ? baseArmour : null };
    const button = tappedButton();
    if (place !== 'equipped' || !carrier.actorId) return buy(what);
    let check = checkNow?.(picked);
    if (!check) {
      const going = { id: 'new', name: picked.name, details: picked.data, sourceEntryId: picked.packEntryId, equipped: true } as unknown as InventoryLine;
      setChecking(true);
      check = await checkEquip(db, user.id, campaign.id, carrier.actorId, going, lines).finally(() => setChecking(false));
      if (openCard.current !== picked) {
        const asks = check.blocked.length > 0 || check.warnings.length > 0 || handsAsk(what, []).length > 0;
        return toast({ text: `${picked.name} wasn't bought${asks ? ': it needs a choice first' : ''}.`, error: true });
      }
    }
    if (check.blocked.length > 0 || check.warnings.length > 0) return setWarned({ check, buy: what });
    putOn(what, button);
  }
  /** What is in both hands, one of which must go first; none when there is room. */
  function handsAsk({ entry }: ShopBuy, takeOff: InventoryLine[]) {
    const copy = copyOf(entry);
    return equipPlan({ id: 'new', name: copy.name, category: copy.category, details: entry.data, equipped: false, ...shop.takes(entry) }, lines, takeOff.map((l) => l.id)).ask;
  }
  /** Buys it into the hands or on; with both hands full it asks from `button` which thing goes first (#1876). */
  function putOn(what: ShopBuy, button: Element | null, takeOff: InventoryLine[] = []) {
    const ask = handsAsk(what, takeOff);
    if (ask.length > 0) return hands.ask(ask, button, (replace) => buy({ ...what, replace }, takeOff));
    buy(what, takeOff);
  }

  /** The shop's Add on a single item: bought at once, carried (how many is asked only for a stackable one). */
  function buyNow(entry: ResolvedEntry) {
    if (doubled(entry)) return;
    // A refusal the app knows at once: a pop-up, not a toast (page 92 part 2, 92-T).
    const short = shop.short(entry, 1);
    if (short) return blocked.explain(short, '', tappedButton());
    buy({ entry, qty: 1, place: 'carried', baseArmourId: null });
  }

  const row = (entry: ResolvedEntry) => {
    const copy = copyOf(entry);
    const amount = bySlots ? (copy.slots === null ? '' : `${copy.slots} ${copy.slots === 1 ? 'slot' : 'slots'}`) : copy.weightCoin === null ? '' : `${copy.weightCoin} coins`;
      // The stock row (cs-21; 106-4b): the name opens its entry (R3-10); what it is and its weight; the price is the button:
      // it buys one at once, or opens the count screen for a thing that stacks. The source is in the entry.
      const blurb = plainTrimmed(entry.data.blurb).replace(/\.$/, '');
      const weight = amount ? (bySlots ? amount : `${amount}' weight`) : '';
      return (
        <StockRow
          key={`${entry.packId}:${entry.packEntryId}`}
          name={entry.name}
          line={[blurb, weight].filter(Boolean).join('. ')}
          price={shop.price(entry) ?? ''}
          warn={shop.note(entry) || undefined}
          onOpen={() => setReading(entry)}
          onBuy={() => (copy.stack > 1 ? pick(entry) : buyNow(entry))}
        />
      );
  };

  /** A category (106-4b): a raised tile, its name and count unfolding its rows. */
  const groupTile = (group: (typeof groups)[number]) => {
    // A search opens every category with matches; otherwise they start closed.
    const open = words !== '' || openGroups.includes(group.id);
    const entries = matching.filter((e) => (typeof e.data.category === 'string' ? e.data.category : '') === group.id);
    return (
      <section key={group.id || 'other'} className="shop-group tile-surface" aria-label={group.name}>
        <SectionHeading level={2}>
          <button type="button" className="shop-group__toggle" aria-expanded={open} onClick={() => setOpenGroups(open ? openGroups.filter((id) => id !== group.id) : [...openGroups, group.id])}>
            {/* The shop's fold (cs-37, 21-F5): its name and count, the chevron at the right, down folded, up open. */}
            <span className="shop-group__name">{`${group.name}: ${entries.length}`}</span>
            <span className={`creation-fold__mark${open ? ' creation-fold__mark--open' : ''}`} aria-hidden="true">
              <Icon name="chevron" size={20} />
            </span>
          </button>
        </SectionHeading>
        {open && <StockRows>{entries.map(row)}</StockRows>}
      </section>
    );
  };
  // Two columns on a tablet, the first groups on the left; one group takes the whole row. A column of its own each, so
  // a group opened moves only what is under it.
  const half = Math.max(1, Math.floor(groups.length / 2));
  const columns = [groups.slice(0, half), groups.slice(half)].filter((column) => column.length > 0);

  const readingSheet =
    shop && reading ? (
      <ItemEntry
        item={reading}
        links={links}
        rulesSets={setting.rulesSets}
        acStyle={acStyleOf(setting)}
        cost={shop.price(reading) ?? undefined}
        onPick={() => {
          const entry = reading;
          setReading(null);
          if (copyOf(entry).stack > 1) pick(entry);
          else buyNow(entry);
        }}
        onClose={() => setReading(null)}
      />
    ) : null;

  return (
    <section className="pack add-item" aria-label="Add an item">
      {readingSheet}
      {/* Back from the count goes to the list, from the list to Gear. */}
      <CreationBar title="Shop" backTo={choosing ? 'the list' : 'Gear'} onBack={choosing ? () => show(null) : shop.onDone} />
      {choosing && shop.top}
      {!choosing && (
        <>
          {/* The search, with the coin to spend beside it, stays at the top while the list scrolls, so the keyboard never hides it. */}
          <div className="add-item__search">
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
            {shop.top}
          </div>
          {offered.length === 0 && <p className="auth__meta">The campaign’s setting rules have no items for sale yet.</p>}
          {words !== '' && matching.length === 0 && offered.length > 0 && <p className="auth__meta">Nothing for sale by that name.</p>}
          {groups.length > 0 && (
            <div className="shop-groups">
              {columns.map((column) => (
                <div key={column[0]!.id || 'other'} className="shop-groups__column">
                  {column.map(groupTile)}
                </div>
              ))}
            </div>
          )}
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
        <form ref={form} className="shop-count tile-surface" onSubmit={(event) => void add(event)}>
          <div>
            <SectionHeading level={2}>{picked.name}</SectionHeading>
            {bundle > 1 && <p className="auth__meta">{`${bundle} × ${typeof picked.data.unitName === 'string' ? picked.data.unitName : 'unit'} each`}</p>}
          </div>
          <LimitStepper label="how many" value={qty} min={1} max={MOST} onChange={setQty} atLeast={{ title: "Can't go lower", why: 'One is the fewest you can add.' }} atMost={{ title: `${MOST} at most.`, why: 'Buy these first, then the rest.' }} />
          {blocked.sheet}
          {hands.question}
          {bases && (
            <>
              <SmallName>Which base armour? (or choose later from AC)</SmallName>
              <BaseArmourChoice choices={bases} nameOf={itemName} selected={baseArmour} onPick={setBaseArmour} />
            </>
          )}
          {/* Where it goes: the shared destination list (B19, ruled 2026-10-25), long names never breaking a row. */}
          <SmallName>Where it goes</SmallName>
          <DestinationList
            label="Where it goes"
            destinations={placesFor(slot)}
            selected={place}
            onSelect={setPlace}
            onBlocked={(why) => blocked.explain(why === 'Full' ? 'That container is full.' : why, '', tappedButton())}
          />
          {warned?.buy.entry === picked && (
            <EquipWarningCard
              itemName={warned.buy.entry.name}
              check={warned.check}
              busy={checking}
              onKeep={() => setWarned(null)}
              onAnyway={() => putOn(warned.buy, tappedButton())}
              onOffer={(first) => putOn(warned.buy, tappedButton(), first)}
            />
          )}
          {/* The price of them all is the button (Francis, 2026-12-28); a thing with no price keeps "Buy 3". */}
          <StackedButton
            submit
            wide
            variant="primary"
            icon="two-coins"
            label={checking ? 'Buying…' : cost || `Buy ${qty}`}
            aria-label={checking ? undefined : `Buy ${qty} ${picked.name}${cost ? `, ${cost}` : ''}`}
            busy={checking}
          />
        </form>
      )}
    </section>
  );
}
