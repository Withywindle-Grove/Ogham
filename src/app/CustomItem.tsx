// The custom item's form (docs/specs/pack-tab.md, PKT10; #1884; page 100, 100-P23, 100-Q23, approved 2026-12-22): a thing
// that no list has, or one copied from a list and changed. No title: the name's box stands on the ✕'s line. Then the six
// types as tiles; one panel with the type's own field, Weight with Small, How many and Value; the words; "Copy a list
// item" and the accent, Add. It counts at once (#1825) and lands by Add item's rules (`addPlaces`). What the GM makes
// goes into the campaign's homebrew first. The checks are `checkMake`'s (src/modules/inventory/makeItem.ts).
import { useId, useState, type ReactNode } from 'react';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import { isGm, runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { acDirection } from '../modules/characters/play.ts';
import { coinsOf } from '../modules/characters/startingGear.ts';
import { addPlaces } from '../modules/inventory/addItemTable.ts';
import { chargesOf } from '../modules/inventory/charges.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { addItem, equipItem, type InventoryLine, type NamedCarrier } from '../modules/inventory/inventory.ts';
import { blankMake, checkMake, copyFrom, MAKE_MOST, MAKE_TYPES, makeAsks, valueCoinName, valueCoinOf, type MakeRules, type MakeType, type MakeValues } from '../modules/inventory/makeItem.ts';
import { findHomebrewItem, saveHomebrewEntry } from '../modules/library/homebrew.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useOnline } from '../ui/creation.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { Chip, StackedButton, TypedStepper } from '../ui/parts.tsx';
import { RaisedTile } from '../ui/RaisedTile.tsx';
import { useErrorToast, useToast } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { EquipmentLists } from './EquipmentSheets.tsx';
import { equipCheckWith, goesOnUnasked, loadEquipContext } from './EquipWarning.tsx';
import { acStyleOf } from './fromSetting.ts';
import { bump } from './MakeItemSheet.tsx';
import { homebrewItem } from './packHelpers.ts';
import { registry } from './services.ts';
import { answeredRow } from './undoWords.ts';
import './CustomItem.css';

/** Each type's icon (100-P23), the ones the Pack's rows give a thing of its kind (`itemKindIcon`). */
const TYPE_ICON: Record<MakeType, SetIconName | 'gem'> = {
  gear: 'swap-bag',
  weapon: 'sword-hilt',
  armour: 'robe',
  container: 'knapsack',
  treasure: 'gem',
  other: 'jigsaw-piece',
};

/** One row of the panel: its name, the quiet unit after it, and what sets it. */
function Row({ id, name, unit, children }: { id: string; name: string; unit?: string | null; children: ReactNode }) {
  return (
    <div className="custom-item__row">
      <label className="custom-item__label" htmlFor={id}>
        <span>{name}</span> {unit && <span className="custom-item__unit">{unit}</span>}
      </label>
      {children}
    </div>
  );
}

export function CustomItem({ db, user, campaign, carrier, setting, mode, lines, name = '', onClose, onAdded }: {
  db: Db;
  user: CurrentUser;
  campaign: Pick<OpenCampaign, 'id' | 'name'>;
  carrier: NamedCarrier;
  setting: CampaignSetting;
  mode: EncumbranceMode;
  /** Everything the carrier has: where the thing goes, and "You have N" in the lists. */
  lines: InventoryLine[];
  /** The first name: the search's words, from "Make “eel hook”". */
  name?: string;
  onClose: () => void;
  /** As the Pack tab's Add item's (`packPage/PackAdd.tsx`): `made`, a player's own add, for its toast. */
  onAdded: (bought: boolean, added?: InventoryLine, made?: { qty: number; cost: string; joined: boolean; on: ChangeTarget | null; stopped?: { short: string; undo: () => void } }) => void;
}) {
  const id = useId();
  const gm = isGm(user, campaign.id);
  const online = useOnline();
  const blocked = useBlockedSheet();
  const setProblem = useErrorToast();
  const toast = useToast();
  const [values, setValues] = useState<MakeValues>(() => blankMake(name));
  const [copying, setCopying] = useState(false);
  const [busy, setBusy] = useState(false);

  const denominations = denominationsOf(setting.rulesSets);
  const valueCoin = valueCoinOf(denominations, coinsOf(setting.rulesSets));
  const rules: MakeRules = { mode, denominations, valueCoin, ascending: acDirection(setting.rulesSets, acStyleOf(setting)) === 'ascending', categories: setting.itemCategories };
  const set = (change: Partial<MakeValues>) => setValues((now) => ({ ...now, ...change }));
  const asks = makeAsks(values.type);
  const slotUnit = mode === 'slot' ? `in ${setting.encumbrance.slot?.unit?.many ?? 'slots'}` : null;

  async function add() {
    if (busy) return;
    setProblem(null);
    const made = checkMake(values, rules);
    if (!made.ok) return setProblem(made.problem);
    // Offline the accent stays a button and says why it waits (hard rule 10).
    if (!online) return blocked.explain('You’re offline', 'Making an item waits until you’re back.');
    const { qty } = made;
    let { item } = made;
    const placeOf = (mayUse: boolean) => addPlaces({ ...item, slot: '', qty, details: item.details ?? {} }, lines, mode, { character: carrier.actorId !== null, rules: setting.encumbrance, mayUse }).first;
    let first = placeOf(true);
    let stop: string | null = null;
    setBusy(true);
    // A weapon in a free hand (pkb-17), unless the class may not use it or the setting warns.
    if (first.equipped && carrier.actorId) {
      const context = await loadEquipContext(db, user.id, campaign.id, carrier.actorId).catch(() => null);
      const check = equipCheckWith(context, { id: 'new', name: item.name, category: item.category, details: item.details ?? {}, sourceEntryId: null, baseArmourId: null, equipped: true }, lines);
      if (goesOnUnasked(check)) stop = check.stopsCasting?.short ?? null;
      else first = placeOf(false);
    }
    // The GM's own go into the campaign's homebrew first, so the lists have them from then on.
    if (gm) {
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
      howGot: gm ? 'given' : 'found',
      cost: '',
      note: '',
      containerLineId: first.containerLineId,
      equipped: first.equipped,
      pinned: first.pinned,
      chargesHidden: setting.charges.hidden && chargesOf({ category: item.category, details: item.details ?? {} }, setting.charges) !== null,
      baseArmourId: null,
    });
    setBusy(false);
    if (!added.ok) return setProblem(added.message);
    const line = { id: added.value.id, carrier };
    const stopped = stop ? { short: stop, undo: () => void runCommand(registry, db, user, equipItem, { line, equipped: false }) } : undefined;
    if (stopped && gm) toast({ text: stopped.short, onUndo: stopped.undo });
    onAdded(false, added.value, gm ? undefined : { qty, cost: '', joined: lines.some((l) => l.id === added.value.id), on: answeredRow(added), stopped });
  }

  // One pop-up at a time: the lists take the form's place, and come back to it as it was.
  if (copying) {
    return (
      // Not a sheet, as the tab opens the same lists.
      <SheetScope.Provider value={false}>
        <EquipmentLists
          setting={setting}
          gm={gm}
          lines={lines}
          onClose={() => setCopying(false)}
          onPick={(entry) => {
            setValues({ ...copyFrom(entry, rules), qty: values.qty });
            setCopying(false);
          }}
        />
      </SheetScope.Provider>
    );
  }

  return (
    <Dialog
      label="Custom item"
      wide
      onClose={onClose}
      headRow={<input className="field__input custom-item__name" aria-label="Name" placeholder="Name" autoComplete="off" maxLength={120} value={values.name} onChange={(event) => set({ name: event.target.value })} />}
    >
      <div className="custom-item">
        <div className="custom-item__types" role="group" aria-label="Type">
          {MAKE_TYPES.map((t) => (
            <RaisedTile key={t.id} icon={<Icon name={TYPE_ICON[t.id]} />} word={t.name} selected={values.type === t.id} onClick={() => set({ type: t.id })} />
          ))}
        </div>
        <div className="custom-item__panel">
          {asks.includes('damage') && (
            <Row id={`${id}-damage`} name="Damage">
              <input id={`${id}-damage`} className="field__input custom-item__box" autoComplete="off" maxLength={40} value={values.damage} onChange={(event) => set({ damage: event.target.value })} />
            </Row>
          )}
          {asks.includes('armourClass') && (
            <Row id={`${id}-ac`} name="Armour class">
              <TypedStepper joined id={`${id}-ac`} label="Armour class" value={values.armourClass} onChange={(armourClass) => set({ armourClass })} onStep={(by) => set({ armourClass: bump(values.armourClass, by, 0, 99) })} />
            </Row>
          )}
          {asks.includes('holds') && (
            <Row id={`${id}-holds`} name="Holds" unit={slotUnit}>
              <TypedStepper joined id={`${id}-holds`} label="Holds" value={values.holds} onChange={(holds) => set({ holds })} onStep={(by) => set({ holds: bump(values.holds, by, 0, 99999) })} />
            </Row>
          )}
          {mode !== 'none' && (
            <Row id={`${id}-weight`} name="Weight" unit={slotUnit}>
              <Chip className="custom-item__small" pressed={values.small} onClick={() => set({ small: !values.small })}>
                Small
              </Chip>
              {/* Small has no weight: the number stays, muted, for a change of mind. */}
              <TypedStepper
                joined
                average={values.small}
                id={`${id}-weight`}
                label="Weight"
                value={values.weight}
                onChange={(weight) => set({ weight, small: false })}
                onStep={(by) => set({ weight: bump(values.weight, by, 0, 99999), small: false })}
              />
            </Row>
          )}
          <Row id={`${id}-qty`} name="How many">
            <TypedStepper joined id={`${id}-qty`} label="How many" value={values.qty} onChange={(qty) => set({ qty })} onStep={(by) => set({ qty: bump(values.qty, by, 1, MAKE_MOST) })} />
          </Row>
          {valueCoin && (
            <Row id={`${id}-value`} name="Value" unit={`in ${valueCoinName(valueCoin)}`}>
              <input id={`${id}-value`} className="field__input custom-item__box" inputMode="numeric" autoComplete="off" placeholder="0" maxLength={9} value={values.value} onChange={(event) => set({ value: event.target.value })} />
            </Row>
          )}
        </div>
        <textarea className="field__input field__textarea" aria-label="What it is" placeholder="What it is" rows={3} maxLength={2000} value={values.words} onChange={(event) => set({ words: event.target.value })} />
      </div>
      {blocked.sheet}
      <div className="dialog__actions custom-item__foot">
        <StackedButton icon="scroll-unfurled" label="Copy a list item" aria-haspopup="dialog" onClick={() => setCopying(true)} />
        <StackedButton variant="primary" icon="plus" label={busy ? 'Adding…' : 'Add'} busy={busy} onClick={() => void add()} />
      </div>
    </Dialog>
  );
}
