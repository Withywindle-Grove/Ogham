// Add item on the Pack tab (spec pack-tab-lists-and-rules, Add item; page 85, 85-C1 and 85-P2, approved 2026-12-10;
// ticket LR-8 #1029). For what is found and what the GM grants: it never pays (pt-21, buying is in town only). A wide
// sheet: the search with "All packs ▾" at its right end (pt-44), the type as a J2 group, one book table of every
// loaded pack's items that match (Item with its words, Cost as reference, Weight, Pack, "You have N", + that becomes a
// stepper once chosen). The foot: where it goes as one button, "Into the Backpack ▾", which opens the places, At hand
// first (pt-21, pt-48 finding 3); "Not here? Make an item", which opens the make sheet (MG-2, #1032; 85-D1,
// `MakeItemSheet`), the search's words as its name; and "Add 1 Storm lantern", the accent. On a phone (85-P2) the table's rows stack: the name with its pack and "You
// have N" under it, the weight and the + at the right. The creation shop (`AddItem`'s `shop`) is not this.
import { useId, useState } from 'react';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import { isGm, runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { acDirection, baseArmourChoices } from '../modules/characters/play.ts';
import { addItemRows, addItemTypes, addPlaces, packChoices, type AddPlace } from '../modules/inventory/addItemTable.ts';
import { chargesOf } from '../modules/inventory/charges.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { blankMake, checkMake, copyFrom, type MakeRules, type MakeValues } from '../modules/inventory/makeItem.ts';
import type { CastingStop } from '../modules/inventory/equipWarnings.ts';
import { addItem, equipItem, type InventoryLine, type ItemCopy, type NamedCarrier } from '../modules/inventory/inventory.ts';
import { shownName } from '../modules/inventory/packView.ts';
import { findHomebrewItem, saveHomebrewEntry } from '../modules/library/homebrew.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef, type ResolvedEntry } from '../modules/library/stack.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookTable } from '../ui/creation.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { Stepper } from '../ui/parts.tsx';
import { useOnline } from '../ui/creation.tsx';
import { useErrorToast, useToast } from '../ui/ToastHost.tsx';
import { useStuckUnderHead } from './stuckUnderHead.ts';
import { BaseArmourChoice } from './BaseArmour.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { checkEquip, equipCheckWith, EquipWarningCard, goesOnUnasked, useEquipContext, type EquipCheck, type EquipLine } from './EquipWarning.tsx';
import { MakeItemFields, MakeItemSheet } from './MakeItemSheet.tsx';
import { PacksButton, PacksSheet, TypeGroup } from './EquipmentFilters.tsx';
import { PLACE_ICON, placeKey, placeName, PlacesSheet, placeWords } from './AddItemPlaces.tsx';
import { acStyleOf } from './fromSetting.ts';
import { bundleOf, copyOf, forSale } from './itemCopy.ts';
import { homebrewItem } from './packHelpers.ts';
import { registry } from './services.ts';
import { answeredRow } from './undoWords.ts';
import { searchDone } from '../ui/searchDone.ts';
import './PackScreen.css';

/** The most of one thing added at once (the stepper's top: a count, never a weight). */
const MOST = 999;

/** A weight as the table shows it (pir-1): the mode's figure, "small" with none; nothing without encumbrance. */
function weightWords(row: { weightCoin: number | null; slots: number | null }, mode: EncumbranceMode): string {
  if (mode === 'none') return '';
  const amount = mode === 'slot' ? row.slots : row.weightCoin;
  return amount === null ? 'small' : String(amount);
}

export function PackAddItem({
  db,
  user,
  campaign,
  carrier,
  setting,
  mode,
  lines,
  making = false,
  name = '',
  onClose,
  onAdded,
}: {
  db: Db;
  user: CurrentUser;
  campaign: Pick<OpenCampaign, 'id' | 'name'>;
  carrier: NamedCarrier;
  setting: CampaignSetting;
  mode: EncumbranceMode;
  /** Everything the carrier has: "You have N", the places, and the equip checks when it goes straight on. */
  lines: InventoryLine[];
  /** Opened from the tab's Make an item (85-A1): the make sheet first (85-D1), ✕ closing it all. */
  making?: boolean;
  /** With `making`: the name it starts with (Add item's search that found nothing; 100-P22). */
  name?: string;
  onClose: () => void;
  /** Added; `made` (a player's add, K7): how many things it added, and whether it joined a stack already carried. */
  onAdded: (bought: boolean, added?: InventoryLine, made?: { qty: number; cost: string; joined: boolean; on: ChangeTarget | null; stopped?: { short: string; undo: () => void } }) => void;
}) {
  const id = useId();
  const searchRow = useStuckUnderHead();
  const gm = isGm(user, campaign.id);
  const blocked = useBlockedSheet();
  const toast = useToast();
  const setProblem = useErrorToast();
  const [query, setQuery] = useState('');
  const [ticked, setTicked] = useState<ReadonlySet<string> | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [packsOpen, setPacksOpen] = useState(false);
  const [placesOpen, setPlacesOpen] = useState(false);
  const [chosen, setChosen] = useState<{ entry: ResolvedEntry; qty: number } | null>(null);
  const [chosenPlace, setChosenPlace] = useState<string | null>(null);
  // The make sheet's form (85-D1), open from the foot's Make an item or from "Not here? Make an item".
  const [draft, setDraft] = useState<MakeValues | null>(making ? blankMake(name) : null);
  const online = useOnline();
  // Magic armour whose base is picked when it's found (ruled 2026-10-29): asked once, here; optional.
  const [baseArmour, setBaseArmour] = useState<string | null>(null);
  // What the GM adds is given, with an optional note (05, Add an item).
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [warned, setWarned] = useState<{ check: EquipCheck; item: ItemCopy; qty: number; place: AddPlace } | null>(null);

  // Players see what's for sale; the GM sees everything (ruled 2026-10-23). Only what exists under the options (of-3).
  const inPlay = entriesInPlay(setting.items);
  const offered = gm ? inPlay : inPlay.filter(forSale);
  const packs = setting.packs.map((p) => ({ packId: p.packId, shortName: p.shortName, name: p.name, priority: p.priority, kind: p.kind }));
  const choices = packChoices(offered, packs);
  const types = addItemTypes(offered, setting.itemCategories);
  const rows = addItemRows(offered, packs, { search: query, packs: ticked, type }, lines, setting);
  const searched = query.trim();

  const makeRules: MakeRules = { mode, denominations: denominationsOf(setting.rulesSets), ascending: acDirection(setting.rulesSets, acStyleOf(setting)) === 'ascending', categories: setting.itemCategories };
  const drafted = draft ? checkMake(draft, makeRules) : null;

  // Where it goes (B5): the first place LR-2's reader chooses, until the person picks another that the thing can take.
  // A thing being made counts as what the form makes so far.
  const thing = chosen ? copyOf(chosen.entry) : drafted?.ok ? drafted.item : null;
  // The pack's own fields: a copy of an entry has none until it is a line.
  const details = chosen?.entry.data ?? thing?.details ?? {};
  const slot = typeof details.slot === 'string' ? details.slot : '';
  // What is being added counts against a container's room (F1): the count chosen and the thing's own weight.
  const adding =
    thing && chosen
      ? { qty: chosen.qty * bundleOf(chosen.entry), weightCoin: thing.weightCoin, perUnits: bundleOf(chosen.entry), slots: thing.slots, stack: thing.stack, details }
      : thing && drafted?.ok
        ? { qty: drafted.qty, weightCoin: thing.weightCoin, slots: thing.slots, stack: thing.stack, details }
        : {};
  // Armour or a weapon that the class may not use never starts on Worn or In hand (pkb-17).
  const equip = useEquipContext(db, user.id, campaign.id, carrier.actorId);
  const goingOn = (item: Pick<ItemCopy, 'name' | 'category'>): EquipLine => ({ id: 'new', name: item.name, category: item.category, details, sourceEntryId: chosen?.entry.packEntryId ?? null, baseArmourId: null, equipped: true });
  const mayUse = !thing || goesOnUnasked(equipCheckWith(equip, goingOn(thing), lines));
  const { places, first } = addPlaces({ category: thing?.category ?? 'gear', slot, ...adding }, lines, mode, { character: carrier.actorId !== null, rules: setting.encumbrance, mayUse });
  const place = places.find((p) => placeKey(p) === chosenPlace) ?? first;
  const bases = chosen ? baseArmourChoices(chosen.entry.data.armour) : null;
  const itemName = (ref: string) => entryByRef(setting.items, 'item', ref)?.name ?? ref;

  const choose = (entry: ResolvedEntry) => {
    setChosen({ entry, qty: 1 });
    setBaseArmour(null);
    setProblem(null);
  };

  async function add() {
    if (busy) return;
    setProblem(null);
    let item: ItemCopy;
    let qty: number;
    if (drafted) {
      if (!drafted.ok) return setProblem(drafted.problem);
      // Offline the accent stays a button and says why it waits, as Take does (spec, The commands: Offline).
      if (!online) return blocked.explain('You’re offline', 'Making an item waits until you’re back.');
      item = drafted.item;
      qty = drafted.qty;
    } else if (chosen) {
      item = copyOf(chosen.entry);
      qty = chosen.qty * bundleOf(chosen.entry);
    } else return blocked.explain('Nothing chosen yet', 'Tap + on a thing’s row to choose it.');
    if (place.full) return blocked.explain(`${placeName(place, carrier)} is full`, 'Choose another place for it.');
    if (place.equipped && carrier.actorId) {
      setBusy(true);
      const check = await checkEquip(db, user.id, campaign.id, carrier.actorId, goingOn(item), lines);
      setBusy(false);
      if (check.blocked.length > 0 || check.warnings.length > 0) return setWarned({ check, item, qty, place });
      return finish(item, qty, place, [], check.stopsCasting);
    }
    return finish(item, qty, place);
  }

  /** Adds it, after taking off what's in its way (an offer from an equip warning); At hand pins it (pt-21). */
  async function finish(given: ItemCopy, qty: number, to: AddPlace, takeOff: InventoryLine[] = [], stop: CastingStop | null = null) {
    let item = given;
    setWarned(null);
    setBusy(true);
    for (const other of takeOff) {
      const off = await runCommand(registry, db, user, equipItem, { line: { id: other.id, carrier }, equipped: false });
      if (!off.ok) {
        setBusy(false);
        return setProblem(off.message);
      }
    }
    // The GM's own one-offs go into the campaign's homebrew first, so they show in search from then on.
    if (draft && gm) {
      const saved = await runCommand(registry, db, user, saveHomebrewEntry, { campaignId: campaign.id, campaignName: campaign.name, kind: 'item', data: homebrewItem({ ...item, details: item.details ?? {} }) });
      if (!saved.ok) {
        setBusy(false);
        return setProblem(saved.message);
      }
      const entryId = await findHomebrewItem(db, campaign.id, saved.value);
      if (entryId) item = { ...item, libraryEntryId: entryId };
    }
    const added = await runCommand(registry, db, user, addItem, {
      carrier,
      item,
      qty,
      // Never bought here (pt-21): found by a player, given by the GM.
      howGot: gm ? 'given' : 'found',
      cost: '',
      note: gm ? note : '',
      containerLineId: to.containerLineId,
      equipped: to.equipped,
      // At hand is carried loose and pinned (pt-21): the pin is part of the add, one request and one event (a new line,
      // which has no Undo, as any new line).
      pinned: to.pinned,
      // The setting rules hide this kind of item's charges: its total will be the GM's.
      chargesHidden: setting.charges.hidden && chargesOf({ category: item.category, details: chosen?.entry.data ?? item.details ?? {} }, setting.charges) !== null,
      baseArmourId: bases ? baseArmour : null,
    });
    if (!added.ok) {
      setBusy(false);
      return setProblem(added.message);
    }
    setBusy(false);
    const line = { id: added.value.id, carrier };
    const stopped = to.equipped && stop ? { short: stop.short, undo: () => void runCommand(registry, db, user, equipItem, { line, equipped: false }) } : undefined;
    if (stopped && gm) toast({ text: stopped.short, onUndo: stopped.undo });
    onAdded(false, added.value, gm ? undefined : { qty, cost: '', joined: lines.some((l) => l.id === added.value.id), on: answeredRow(added), stopped });
  }

  const placeButton = (
    <button type="button" className="button-secondary button-secondary--small" aria-haspopup="dialog" onClick={() => setPlacesOpen(true)}>
      <Icon name={PLACE_ICON[place.kind]} size={20} />
      {`${placeWords(place, carrier)} ▾`}
    </button>
  );

  const placesSheet = placesOpen && (
    <PlacesSheet
      places={places}
      chosen={place}
      carrier={carrier}
      onPick={(p) => {
        setChosenPlace(placeKey(p));
        setPlacesOpen(false);
      }}
      onFull={(p) => blocked.explain(`${placeName(p, carrier)} is full`, 'Choose another place for it.')}
      onClose={() => setPlacesOpen(false)}
    />
  );

  const warning = warned && (
    <EquipWarningCard
      itemName={warned.item.name}
      check={warned.check}
      busy={busy}
      onKeep={() => setWarned(null)}
      onAnyway={() => void finish(warned.item, warned.qty, warned.place, [], warned.check.stopsCasting)}
      onOffer={(off) => void finish(warned.item, warned.qty, warned.place, off, warned.check.stopsCasting)}
    />
  );

  const gmNote = gm && (
    <div className="field">
      <label className="label" htmlFor={`${id}-note`}>
        Note (optional)
      </label>
      <input id={`${id}-note`} className="field__input" maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} />
    </div>
  );

  // The make sheet (85-D1; MG-2): the form, Copy from over it, then where it goes and the accent.
  if (draft) {
    return (
      <MakeItemSheet
        busy={busy}
        onAdd={() => void add()}
        place={placeButton}
        onClose={onClose}
        onBack={making ? undefined : () => setDraft(null)}
        lists={{ setting, gm, lines, onPick: (entry) => setDraft({ ...copyFrom(entry, makeRules), qty: draft.qty }) }}
      >
        <MakeItemFields values={draft} onChange={setDraft} mode={mode} coins={makeRules.denominations.length > 0} />
        {gmNote}
        {warning}
        {placesSheet}
        {blocked.sheet}
      </MakeItemSheet>
    );
  }

  const tableRows = rows.map((row) => {
    const picked = chosen && chosen.entry.packId === row.entry.packId && chosen.entry.packEntryId === row.entry.packEntryId ? chosen : null;
    const have = row.youHave > 0 ? `You have ${row.youHave}` : '';
    return [
      <span key="item" className="add-item__item">
        <b>{row.name}</b>
        {row.words && <span className="auth__meta add-item__words">{row.words}</span>}
        <span className="auth__meta add-item__phone">{[row.pack, have].filter(Boolean).join(', ')}</span>
      </span>,
      row.cost,
      weightWords(row, mode),
      row.pack,
      have,
      picked ? (
        <Stepper
          label={row.name}
          value={picked.qty}
          min={1}
          max={MOST}
          onChange={(qty) => setChosen({ entry: picked.entry, qty })}
          onLimit={(side) => (side === 'min' ? setChosen(null) : blocked.explain(`${MOST} at most`, `Add ${MOST} at a time, then more.`))}
        />
      ) : (
        <button type="button" className="button-secondary button-secondary--small add-item__choose" aria-label={`Choose ${row.name}`} onClick={() => choose(row.entry)}>
          +
        </button>
      ),
    ];
  });
  const found = `${rows.length} found${searched ? ` for “${searched}”` : ''}`;

  return (
    <Dialog label="Add item" onClose={onClose} wide>
      <div ref={searchRow} className="add-item__search-row add-item__search-row--stuck">
        <div className="field add-item__query">
          <label className="visually-hidden" htmlFor={`${id}-search`}>
            Search items
          </label>
          <input
            id={`${id}-search`}
            className="field__input"
            type="search" {...searchDone}
            autoComplete="off"
            placeholder="Search items"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {choices.length > 0 && <PacksButton ticked={ticked} choices={choices} onOpen={() => setPacksOpen(true)} />}
      </div>
      {types.length > 0 && <TypeGroup types={types} type={type} onType={setType} />}
      {offered.length === 0 ? (
        <p className="auth__meta">The campaign’s setting rules have no items yet.</p>
      ) : rows.length === 0 ? (
        <p className="auth__meta" role="status">{`Nothing found${searched ? ` for “${searched}”` : ''}.`}</p>
      ) : (
        <BookTable
          className="add-item__table"
          title={found}
          head={['Item', 'Cost', 'Weight', 'Pack', '', '']}
          wordsColumn={0}
          stack={['', 'add-item__wide', '', 'add-item__wide', 'add-item__wide', '']}
          rows={tableRows}
        />
      )}
      {bases && (
        <>
          <span className="label">Which base armour? (or choose later from AC)</span>
          <BaseArmourChoice choices={bases} nameOf={itemName} selected={baseArmour} onPick={setBaseArmour} />
        </>
      )}
      {gmNote}
      {warning}
      {placesSheet}
      {packsOpen && (
        <PacksSheet
          choices={choices}
          ticked={ticked}
          onClose={() => setPacksOpen(false)}
          onShow={(next) => {
            setTicked(next);
            setPacksOpen(false);
          }}
        />
      )}
      {blocked.sheet}
      <div className="dialog__actions add-item__foot">
        {placeButton}
        <button type="button" className="button-secondary button-secondary--small add-item__make" onClick={() => setDraft(blankMake(searched))}>
          <Icon name="quill-ink" size={20} />
          Not here? Make an item
        </button>
        <button type="button" className="button-primary" aria-busy={busy} onClick={() => void add()}>
          {/* #1133 C-31: the plus at the left. On a phone the accent reads "Add 1" (85-P2); the name stays for a screen reader. */}
          <Icon name="plus" size={20} />
          {busy ? (
            'Adding…'
          ) : chosen ? (
            <>
              {`Add ${chosen.qty}`} <span className="add-item__add-name">{shownName(chosen.entry.name)}</span>
            </>
          ) : (
            'Add'
          )}
        </button>
      </div>
    </Dialog>
  );
}
