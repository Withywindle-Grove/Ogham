// The form of a made thing (spec pack-tab-make-give-reveal, The screens: the make sheet; page 85, 85-D1; ticket MG-2
// #1032), controlled: the GM's made-thing sheet (MG-3, MadeThingSheet.tsx) opens it for Edit with a line's values
// (`valuesOfLine`, src/modules/inventory/makeItem.ts). Name; Type as a J2 group, each type with its icon; the type's own
// field; Weight in coins as a stepper, or small; How many; Value; What it is. The sheet that made a new thing with it is
// gone: the custom item's form (CustomItem.tsx, #1884) took its place.
import { useId } from 'react';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import { MAKE_MOST, MAKE_TYPES, makeAsks, type MakeType, type MakeValues } from '../modules/inventory/makeItem.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { Chip, TypedStepper } from '../ui/parts.tsx';
import './MakeItemSheet.css';

/** Each type's icon (85-D1, as redrawn 17 Dec). */
const MAKE_TYPE_ICON: Record<MakeType, SetIconName> = {
  gear: 'knapsack',
  weapon: 'broadsword',
  armour: 'robe',
  container: 'swap-bag',
  treasure: 'two-coins',
  other: 'jigsaw-piece',
};

/** A tap on a typed box's − or +: one less or more of what is typed, inside its limits. */
export const bump = (text: string, by: 1 | -1, min: number, max: number) => {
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
