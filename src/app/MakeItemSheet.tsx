// Make an item (spec pack-tab-make-give-reveal, Solution: Make an item; The screens: the make sheet; page 85, 85-D1,
// approved 2026-12-10, redrawn to the app-wide rules and approved 17 Dec 2026; ticket MG-2 #1032). A wide sheet with
// a plain ✕, opened from the Pack tab's foot and from Add item's "Not here? Make an item": Name; Type as a J2 group,
// each type with its icon; the type's own field (a weapon's damage, armour's armour class, a container's room);
// Weight in coins as a stepper, or small; How many; Value (optional; B2: counted in no total); What it is; and "Copy
// from an item in the lists", which fills the form from an item of the Equipment lists for the player to change.
// "Your GM sees it first…" is behind ⓘ (the 17 Dec redraw, D6). The foot: where it goes (Add item's place button;
// Add item owns the places and the add) and Send to the GM.
//   `MakeItemFields` is the form alone, controlled: the GM's made-thing sheet (MG-3) opens it for Edit with a line's
// values (`valuesOfLine`, src/modules/inventory/makeItem.ts).
import { useEffect, useId, useState, type ComponentProps, type ReactNode } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { oneOffApprovalOf, type EncumbranceMode } from '../core/campaignSettings.ts';
import type { Db } from '../core/supabase.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { MAKE_MOST, MAKE_TYPES, makeAsks, type MakeType, type MakeValues } from '../modules/inventory/makeItem.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { InfoWords } from '../ui/InfoWords.tsx';
import { Chip, ListRow, RowList, StackedButton, TypedStepper } from '../ui/parts.tsx';
import { EquipmentLists } from './EquipmentSheets.tsx';
import './MakeItemSheet.css';

/** Each type's icon (85-D1, as redrawn 17 Dec). */
export const MAKE_TYPE_ICON: Record<MakeType, SetIconName> = {
  gear: 'knapsack',
  weapon: 'broadsword',
  armour: 'robe',
  container: 'swap-bag',
  treasure: 'two-coins',
  other: 'jigsaw-piece',
};

/** The ⓘ's words at the sheet's head, for a player whose made things wait for the GM (85-D1, D6). */
export const MAKE_WAITS = 'Your GM sees it first. Until then it waits under “Made by you” and counts in nothing.';

const bump = (text: string, by: 1 | -1, min: number, max: number) => {
  const now = /^\d+$/.test(text.trim()) ? Number(text.trim()) : min;
  return String(Math.min(max, Math.max(min, now + by)));
};

/** The make form, controlled. */
export function MakeItemFields({ values, onChange, mode, coins }: {
  values: MakeValues;
  onChange: (values: MakeValues) => void;
  mode: EncumbranceMode;
  /** Whether the setting names coins: without, there is no Value to write. */
  coins: boolean;
}) {
  const id = useId();
  const set = (change: Partial<MakeValues>) => onChange({ ...values, ...change });
  const asks = makeAsks(values.type);
  const bySlots = mode === 'slot';
  const weightWord = bySlots ? 'Slots' : 'Weight in coins';
  const holdsWord = bySlots ? 'Holds, in slots' : 'Holds, in coins';
  return (
    <div className="make-item">
      <div className="field">
        <label className="label" htmlFor={`${id}-name`}>
          Name
        </label>
        <input id={`${id}-name`} className="field__input" autoComplete="off" maxLength={120} value={values.name} onChange={(event) => set({ name: event.target.value })} />
      </div>
      <span className="label" id={`${id}-type`}>
        Type
      </span>
      <div role="group" aria-labelledby={`${id}-type`}>
        {/* Rows of three: six types with their icons do not fit one row of the wide sheet (a departure from 85-D1's one row). */}
        <ButtonGroup variant="track" rowsOfThree className="make-item__types">
          {MAKE_TYPES.map((t) => (
            <button key={t.id} type="button" className="button-secondary button-secondary--small" aria-pressed={values.type === t.id} onClick={() => set({ type: t.id })}>
              <Icon name={MAKE_TYPE_ICON[t.id]} size={20} />
              {t.name}
            </button>
          ))}
        </ButtonGroup>
      </div>
      {asks.length > 0 && (
        <div className="make-item__row">
          {asks.includes('damage') && (
            <div className="field">
              <label className="label" htmlFor={`${id}-damage`}>
                Damage
              </label>
              <input id={`${id}-damage`} className="field__input field__input--short" autoComplete="off" maxLength={40} value={values.damage} onChange={(event) => set({ damage: event.target.value })} />
            </div>
          )}
          {asks.includes('armourClass') && (
            <div className="field">
              <label className="label" htmlFor={`${id}-ac`}>
                Armour class
              </label>
              <TypedStepper id={`${id}-ac`} label="Armour class" value={values.armourClass} onChange={(armourClass) => set({ armourClass })} onStep={(by) => set({ armourClass: bump(values.armourClass, by, 0, 99) })} />
            </div>
          )}
          {asks.includes('holds') && (
            <div className="field">
              <label className="label" htmlFor={`${id}-holds`}>
                {holdsWord}
              </label>
              <TypedStepper id={`${id}-holds`} label={holdsWord} wide value={values.holds} onChange={(holds) => set({ holds })} onStep={(by) => set({ holds: bump(values.holds, by, 0, 99999) })} />
            </div>
          )}
        </div>
      )}
      <div className="make-item__row">
        {mode !== 'none' && (
          <div className="field">
            <label className="label" htmlFor={`${id}-weight`}>
              {weightWord}
            </label>
            <span className="make-item__weight">
              <TypedStepper
                id={`${id}-weight`}
                label={weightWord}
                wide
                value={values.weight}
                onChange={(weight) => set({ weight, small: false })}
                onStep={(by) => set({ weight: bump(values.weight, by, 0, 99999), small: false })}
              />
              <span className="auth__meta">or</span>
              <Chip pressed={values.small} onClick={() => set({ small: !values.small })}>
                small
              </Chip>
            </span>
          </div>
        )}
        <div className="field">
          <label className="label" htmlFor={`${id}-qty`}>
            How many
          </label>
          <TypedStepper id={`${id}-qty`} label="How many" value={values.qty} onChange={(qty) => set({ qty })} onStep={(by) => set({ qty: bump(values.qty, by, 1, MAKE_MOST) })} />
        </div>
        {coins && (
          <div className="field">
            <label className="label" htmlFor={`${id}-value`}>
              Value (optional)
            </label>
            <input id={`${id}-value`} className="field__input field__input--short" autoComplete="off" maxLength={60} value={values.value} onChange={(event) => set({ value: event.target.value })} />
          </div>
        )}
      </div>
      <div className="field">
        <label className="label" htmlFor={`${id}-words`}>
          What it is
        </label>
        <textarea id={`${id}-words`} className="field__input field__textarea" rows={3} maxLength={2000} value={values.words} onChange={(event) => set({ words: event.target.value })} />
      </div>
    </div>
  );
}

/**
 * Whether a player's made thing waits for the GM: the campaign's "One-off items need approval" (on until read, as
 * the database's own default). Read once the sheet opens (`on`).
 */
export function useMadeWaits(db: Db, campaignId: string, on: boolean): boolean {
  const [waits, setWaits] = useState(true);
  useEffect(() => {
    if (!on) return;
    let current = true;
    void loadCampaignSettings(db, campaignId).then((settings) => {
      if (current && settings) setWaits(oneOffApprovalOf(settings));
    });
    return () => {
      current = false;
    };
  }, [db, campaignId, on]);
  return waits;
}

/**
 * The make sheet (85-D1): the form (`children`), "Copy from an item in the lists" over it, then the foot: where it
 * goes (the caller's place button) and the accent. A player's thing that waits for the GM (`sends`): the accent reads
 * Send to the GM and the head's ⓘ says what that means; otherwise it is added at once, as the GM's own is.
 */
export function MakeItemSheet({ sends, busy, onSend, place, onClose, onBack, lists, children }: {
  sends: boolean;
  busy: boolean;
  onSend: () => void;
  place: ReactNode;
  onClose: () => void;
  /** Opened from Add item: back to it. */
  onBack?: () => void;
  /** The Equipment lists Copy from opens, and what a pick does with the item. */
  lists: { setting: ComponentProps<typeof EquipmentLists>['setting']; gm: boolean; lines: readonly InventoryLine[]; onPick: (entry: ResolvedEntry) => void };
  /** The form, and anything the sheet opens over itself. */
  children: ReactNode;
}) {
  const [copying, setCopying] = useState(false);
  return (
    <Dialog
      label="Make an item"
      wide
      onClose={onClose}
      onBack={onBack}
      backTo={onBack ? 'Add item' : undefined}
      onEscape={onBack}
      headAction={sends ? <InfoWords title="Made by you" words={MAKE_WAITS} /> : undefined}
    >
      {children}
      <RowList>
        <ListRow title="Copy from an item in the lists" onOpen={() => setCopying(true)} />
      </RowList>
      {copying && (
        // Opened from inside the make sheet, so it keeps its own form (CLAUDE.md, Things Claude gets wrong).
        <SheetScope.Provider value={false}>
          <EquipmentLists
            setting={lists.setting}
            gm={lists.gm}
            lines={lists.lines}
            onClose={() => setCopying(false)}
            onPick={(entry) => {
              lists.onPick(entry);
              setCopying(false);
            }}
          />
        </SheetScope.Provider>
      )}
      <div className="dialog__actions make-item__foot">
        {place}
        {sends ? (
          <StackedButton variant="primary" icon="scroll-quill" label={busy ? 'Sending…' : 'Send to the GM'} busy={busy} onClick={onSend} />
        ) : (
          // #1133 C-73 (Francis, 2026-12-19): the one-off's Add has Add item's plus.
          <StackedButton variant="primary" icon="plus" label={busy ? 'Adding…' : 'Add'} busy={busy} onClick={onSend} />
        )}
      </div>
    </Dialog>
  );
}
