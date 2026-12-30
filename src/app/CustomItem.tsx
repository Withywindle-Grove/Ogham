// The custom item's form (docs/specs/pack-tab.md, PKT10; #1884; page 100, 100-P23, 100-Q23, approved 2026-12-22): a thing
// that no list has, or one copied from a list and changed. No title: the name's box stands on the ✕'s line. Then the six
// types as tiles; one panel with the type's own field, Weight with Small, How many and Value; the words; "Copy a list
// item" and the accent, Add. Modifiers and Qualities (PKT13, #2229; 100-P33, Q33, approved 2026-12-26): the setting's
// modifiers and one's own as chips, on or off; the thing's qualities as chips with an ✕; each row's plus opens OwnMark.tsx's
// pop-ups. It counts at once (#1825) and lands by Add item's rules (`addPlaces`). What the GM makes
// goes into the campaign's homebrew first. The answer to what a player asked a shop for in their own words (#2262; M52) is
// this form too: `asked` puts the words first, the price last, and Not available and Offer at the foot. The checks are `checkMake`'s (src/modules/inventory/makeItem.ts).
import { useId, useMemo, useState, type ReactNode } from 'react';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import { isGm, runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { acDirection } from '../modules/characters/play.ts';
import { coinsOf } from '../modules/characters/startingGear.ts';
import { addPlaces } from '../modules/inventory/addItemTable.ts';
import { chargesOf } from '../modules/inventory/charges.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { addItem, equipItem, type InventoryLine, type ItemCopy, type NamedCarrier } from '../modules/inventory/inventory.ts';
import { blankMake, checkMake, copyFrom, MAKE_MOST, MAKE_TYPES, makeAsks, namedQualities, QUALITIES_MAX, valueCoinName, valueCoinOf, type MadeModifier, type MadeQuality, type MakeRules, type MakeType, type MakeValues } from '../modules/inventory/makeItem.ts';
import { CONDITIONS_MAX, OWN_EFFECT_KEYS } from '../modules/inventory/thingConditions.ts';
import { offeredQualities, TWO_HANDED } from '../modules/library/itemFields.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { findHomebrewItem, saveHomebrewEntry } from '../modules/library/homebrew.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useOnline } from '../ui/creation.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { tappedButton } from '../ui/onScreen.ts';
import { Chip, StackedButton, TypedStepper } from '../ui/parts.tsx';
import { RaisedTile } from '../ui/RaisedTile.tsx';
import { useErrorToast } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { EquipmentLists } from './EquipmentSheets.tsx';
import { equipCheckWith, goesOnUnasked, loadEquipContext } from './EquipWarning.tsx';
import { acStyleOf } from './fromSetting.ts';
import { bump } from './MakeItemSheet.tsx';
import { OwnMark, QualityList } from './OwnMark.tsx';
import { homebrewItem } from './packHelpers.ts';
import { registry } from './services.ts';
import { thingRulesOf } from './thingRules.ts';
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

/** A row of chips: its name, the chips, and the plus that opens the pop-up. On a phone the name has a line of its own. */
function ChipRow({ name, add, onAdd, children }: { name: string; add: string; onAdd: () => void; children: ReactNode }) {
  return (
    <div className="custom-item__row custom-item__row--chips" role="group" aria-label={name}>
      <span className="custom-item__label">
        <span>{name}</span>
      </span>
      <span className="custom-item__chips">
        {children}
        <button type="button" className="chip custom-item__mark custom-item__more" aria-label={add} aria-haspopup="dialog" onClick={onAdd}>
          <Icon name="plus" size={16} />
        </button>
      </span>
    </div>
  );
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const sameModifier = (a: MadeModifier, b: MadeModifier) => (a.kind === 'pack' ? b.kind === 'pack' && a.id === b.id : b.kind === 'custom' && same(a.name, b.name));

type AddedTo =
  | {
      carrier: NamedCarrier;
      /** The line added, and `made`: what its toast says and undoes, the GM's too (#2229). */
      onAdded: (bought: boolean, added: InventoryLine, made: { qty: number; cost: string; joined: boolean; on: ChangeTarget | null; stopped?: { short: string; undo: () => void } }) => void;
      onMake?: undefined;
      asked?: undefined;
    }
  /** A shop's Add an item (#2260): the thing as made goes to the caller, one of it, and nobody gets it. The answer: why not, or null. */
  | { carrier?: undefined; onAdded?: undefined; onMake: (item: ItemCopy) => Promise<string | null>; asked?: AskedItem };

/** What an ask in words adds to the form (GmMakesAsked.tsx). */
export interface AskedItem {
  /** In the name's place, on the ✕'s line: who asks, and their words. */
  head: ReactNode;
  /** The player's words, first in the form, where they are too long for the head. */
  words?: ReactNode;
  /** After the words: the price, and when it is ready. */
  answer: ReactNode;
  onRefuse: () => void;
}

export function CustomItem({ db, user, campaign, carrier, setting, mode, lines, name = '', onClose, onAdded, onMake, asked }: AddedTo & {
  db: Db;
  user: CurrentUser;
  campaign: Pick<OpenCampaign, 'id' | 'name'>;
  setting: CampaignSetting;
  mode: EncumbranceMode;
  /** Everything the carrier has: where the thing goes, and "You have N" in the lists. */
  lines: InventoryLine[];
  /** The first name: the search's words, from "Make “eel hook”". */
  name?: string;
  onClose: () => void;
}) {
  const id = useId();
  const gm = isGm(user, campaign.id);
  const online = useOnline();
  const blocked = useBlockedSheet();
  const setProblem = useErrorToast();
  const [values, setValues] = useState<MakeValues>(() => blankMake(name));
  /** The modifiers a person wrote here: one switched off keeps its chip. */
  const [written, setWritten] = useState<readonly MadeModifier[]>([]);
  const [marking, setMarking] = useState<'modifier' | 'qualities' | 'quality' | null>(null);
  const [copying, setCopying] = useState(false);
  const [busy, setBusy] = useState(false);

  const denominations = denominationsOf(setting.rulesSets);
  const valueCoin = valueCoinOf(denominations, coinsOf(setting.rulesSets));
  const rules: MakeRules = { mode, denominations, valueCoin, ascending: acDirection(setting.rulesSets, acStyleOf(setting)) === 'ascending', categories: setting.itemCategories, named: namedQualities(setting.rulesSets) };
  const set = (change: Partial<MakeValues>) => setValues((now) => ({ ...now, ...change }));
  const asks = makeAsks(values.type);
  const slotUnit = mode === 'slot' ? `in ${setting.encumbrance.slot?.unit?.many ?? 'slots'}` : null;

  const rulesModifiers = useMemo(() => thingRulesOf(setting).offered.map(({ id: at, name: called }): MadeModifier => ({ kind: 'pack', id: at, name: called })), [setting]);
  // The setting's, then any other a copied item brought, then one's own.
  const modifiers = [...rulesModifiers, ...values.modifiers.filter((m) => ![...rulesModifiers, ...written].some((o) => sameModifier(o, m))), ...written];
  const rulesQualities = useMemo(() => offeredQualities(setting.rulesSets).map((q): MadeQuality => ({ name: plainLinks(q.name), words: plainLinks(q.text) })), [setting]);
  // A weapon for two hands can always be made: the rolls and the hands read this one name.
  const qualities = values.type === 'weapon' && !rulesQualities.some((q) => same(q.name, TWO_HANDED)) ? [...rulesQualities, { name: TWO_HANDED, words: 'It takes both hands.' }] : rulesQualities;
  const full = (what: string, has: number, most: number) => {
    if (has < most) return false;
    blocked.explain(`A thing has ${most} ${what} at most.`, 'Take one off first.', tappedButton());
    return true;
  };
  function flipModifier(modifier: MadeModifier) {
    const on = values.modifiers.some((m) => sameModifier(m, modifier));
    if (!on && full('modifiers', values.modifiers.length, CONDITIONS_MAX)) return;
    set({ modifiers: on ? values.modifiers.filter((m) => !sameModifier(m, modifier)) : [...values.modifiers, modifier] });
  }
  const takeQuality = (called: string) => set({ qualities: values.qualities.filter((q) => !same(q.name, called)) });
  function addQuality(quality: MadeQuality) {
    if (full('qualities', values.qualities.length, QUALITIES_MAX)) return false;
    set({ qualities: [...values.qualities, quality] });
    return true;
  }

  async function add() {
    if (busy) return;
    setProblem(null);
    const made = checkMake(values, rules);
    if (!made.ok) return setProblem(made.problem);
    // Offline the accent stays a button and says why it waits (hard rule 10).
    if (!online) return blocked.explain('You’re offline', 'Making an item waits until you’re back.');
    if (onMake) {
      setBusy(true);
      const problem = await onMake(made.item);
      setBusy(false);
      return setProblem(problem);
    }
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
    onAdded(false, added.value, { qty, cost: '', joined: lines.some((l) => l.id === added.value.id), on: answeredRow(added), ...(stopped ? { stopped } : {}) });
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
            const copied = copyFrom(entry, rules);
            setValues({ ...copied, qty: values.qty });
            setWritten(copied.modifiers.filter((m) => m.kind === 'custom'));
            setCopying(false);
          }}
        />
      </SheetScope.Provider>
    );
  }

  const nameBox = <input className="field__input custom-item__name" aria-label="Name" placeholder="Name" autoComplete="off" maxLength={120} value={values.name} onChange={(event) => set({ name: event.target.value })} />;
  return (
    <Dialog
      label="Custom item"
      wide
      onClose={onClose}
      firstRow={asked ? asked.head : nameBox}
    >
      <div className="custom-item">
        {asked?.words}
        {asked && nameBox}
        <div className="custom-item__types" role="group" aria-label="Type">
          {MAKE_TYPES.map((t) => (
            <RaisedTile key={t.id} icon={<Icon name={TYPE_ICON[t.id]} />} word={t.name} selected={values.type === t.id} onClick={() => set({ type: t.id })} />
          ))}
        </div>
        <div className="tile-surface custom-item__panel">
          {asks.includes('damage') && (
            <Row id={`${id}-damage`} name="Damage">
              <input id={`${id}-damage`} className="field__input custom-item__box" autoComplete="off" maxLength={40} value={values.damage} onChange={(event) => set({ damage: event.target.value })} />
            </Row>
          )}
          {asks.includes('armourClass') && (
            <Row id={`${id}-ac`} name="Armour class">
              <TypedStepper id={`${id}-ac`} label="Armour class" value={values.armourClass} onChange={(armourClass) => set({ armourClass })} onStep={(by) => set({ armourClass: bump(values.armourClass, by, 0, 99) })} />
            </Row>
          )}
          {asks.includes('holds') && (
            <Row id={`${id}-holds`} name="Holds" unit={slotUnit}>
              <TypedStepper id={`${id}-holds`} label="Holds" value={values.holds} onChange={(holds) => set({ holds })} onStep={(by) => set({ holds: bump(values.holds, by, 0, 99999) })} />
            </Row>
          )}
          <ChipRow name="Modifiers" add="Add a modifier" onAdd={() => (full('modifiers', values.modifiers.length, CONDITIONS_MAX) ? undefined : setMarking('modifier'))}>
            {modifiers.map((m) => (
              <Chip key={m.kind === 'pack' ? m.id : `own ${m.name}`} className="custom-item__mark" pressed={values.modifiers.some((on) => sameModifier(on, m))} onClick={() => flipModifier(m)}>
                {m.name}
              </Chip>
            ))}
          </ChipRow>
          <ChipRow name="Qualities" add="Add a quality" onAdd={() => setMarking(qualities.length > 0 ? 'qualities' : 'quality')}>
            {values.qualities.map((q) => (
              <Chip key={q.name} className="custom-item__mark" label={`Take off: ${q.name}`} onClick={() => takeQuality(q.name)}>
                <span>{q.name}</span>
                <Icon name="cross" size={16} />
              </Chip>
            ))}
          </ChipRow>
          {mode !== 'none' && (
            <Row id={`${id}-weight`} name="Weight" unit={slotUnit}>
              <Chip className="custom-item__small" pressed={values.small} onClick={() => set({ small: !values.small })}>
                Small
              </Chip>
              {/* Small has no weight: the number stays, muted, for a change of mind. */}
              <TypedStepper
                average={values.small}
                id={`${id}-weight`}
                label="Weight"
                value={values.weight}
                onChange={(weight) => set({ weight, small: false })}
                onStep={(by) => set({ weight: bump(values.weight, by, 0, 99999), small: false })}
              />
            </Row>
          )}
          {!onMake && (
            <Row id={`${id}-qty`} name="How many">
              <TypedStepper id={`${id}-qty`} label="How many" value={values.qty} onChange={(qty) => set({ qty })} onStep={(by) => set({ qty: bump(values.qty, by, 1, MAKE_MOST) })} />
            </Row>
          )}
          {/* An answer has its price below. */}
          {valueCoin && !asked && (
            <Row id={`${id}-value`} name="Value" unit={`in ${valueCoinName(valueCoin)}`}>
              <input id={`${id}-value`} className="field__input custom-item__box" inputMode="numeric" autoComplete="off" placeholder="0" maxLength={9} value={values.value} onChange={(event) => set({ value: event.target.value })} />
            </Row>
          )}
        </div>
        <textarea className="field__input field__textarea" aria-label="What it is" placeholder="What it is" rows={3} maxLength={2000} value={values.words} onChange={(event) => set({ words: event.target.value })} />
        {asked?.answer}
      </div>
      {/* Cards of their own over a phone's sheet. */}
      <SheetScope.Provider value={false}>
        {marking === 'modifier' && (
          <OwnMark
            what="modifier"
            effects={OWN_EFFECT_KEYS.filter((key) => key !== 'weight' || mode !== 'none')}
            taken={modifiers.map((m) => m.name)}
            onAdd={(own) => {
              const modifier: MadeModifier = { kind: 'custom', ...own };
              setWritten([...written, modifier]);
              set({ modifiers: [...values.modifiers, modifier] });
              setMarking(null);
            }}
            onClose={() => setMarking(null)}
          />
        )}
        {marking === 'qualities' && (
          <QualityList
            offered={qualities}
            on={values.qualities.map((q) => q.name)}
            // The setting has its words: the thing keeps the name alone.
            onAdd={(called) => void addQuality({ name: called, words: '' })}
            onTakeOff={takeQuality}
            onCustom={() => setMarking('quality')}
            onClose={() => setMarking(null)}
          />
        )}
        {marking === 'quality' && (
          <OwnMark
            what="quality"
            taken={[...values.qualities, ...qualities].map((q) => q.name)}
            onAdd={({ name: called, words }) => {
              if (addQuality({ name: called, words })) setMarking(null);
            }}
            onClose={() => setMarking(qualities.length > 0 ? 'qualities' : null)}
          />
        )}
        {blocked.sheet}
      </SheetScope.Provider>
      <div className="dialog__actions">
        <StackedButton icon="scroll-unfurled" label="Copy a list item" aria-haspopup="dialog" onClick={() => setCopying(true)} />
        {asked && <StackedButton icon="cancel" label="Not available" onClick={asked.onRefuse} />}
        {asked ? <StackedButton variant="primary" icon="check-mark" label="Offer" busy={busy} onClick={() => void add()} /> : <StackedButton variant="primary" icon="plus" label={busy ? 'Adding…' : 'Add'} busy={busy} onClick={() => void add()} />}
      </div>
    </Dialog>
  );
}
