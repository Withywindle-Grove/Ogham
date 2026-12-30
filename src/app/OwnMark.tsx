// What the custom item's Modifiers and Qualities open (docs/specs/pack-tab.md, PKT13; #2229; page 100, 100-P34, P35, P36,
// Q34 to Q36). `OwnMark` writes a person's own: a name and words, and for a modifier what it does to the thing's figures.
// `QualityList` offers the setting's qualities in Alter condition's look, a plus or "Added" each, then "+ Custom quality".
// Both are cards of their own over the form (the caller ends the sheet's scope), and save nothing: the form adds them all
// with the thing. The checks are `ownProblem`'s (makeItem.ts).
import { useId, useState } from 'react';
import { ownProblem, type MadeQuality } from '../modules/inventory/makeItem.ts';
import { NO_OWN_EFFECTS, OWN_EFFECT_KEYS, OWN_EFFECT_LIMITS, type OwnEffects } from '../modules/inventory/thingConditions.ts';
import { ConditionPlus, ConditionRow, ConditionRows } from '../ui/ConditionRows.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { StackedButton, TypedStepper } from '../ui/parts.tsx';
import { useErrorToast } from '../ui/ToastHost.tsx';
import './AlterCondition.css';
import './OwnMark.css';

type EffectKey = (typeof OWN_EFFECT_KEYS)[number];
const EFFECT_WORDS: Record<EffectKey, string> = { attack: 'Attack', damage: 'Damage', ac: 'Armour class', weight: 'Weight', value: 'Value' };

/** An effect as its box shows it: "+1", "0", "−2"; the value's factor "×2". */
const shown = (key: EffectKey, n: number) => (key === 'value' ? `×${n}` : n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** What a box holds as a number: "+1", "-2", "−2", "×3", "x3" or "3"; an empty box changes nothing; NaN for anything else. */
function read(key: EffectKey, typed: string): number {
  const text = typed.trim().replace('−', '-');
  if (text === '') return NO_OWN_EFFECTS[key];
  const number = key === 'value' ? /^[×x]?\s*(\d+)$/i.exec(text)?.[1] : /^[+-]?\d+$/.exec(text)?.[0];
  return number === undefined ? NaN : Number(number);
}

export function OwnMark({ what, effects: asked = [], taken, onAdd, onClose }: {
  what: 'modifier' | 'quality';
  /** The figures a modifier may change here; none for a quality. */
  effects?: readonly EffectKey[];
  /** The names already in the form's row: a second one of the same name could not be told from it. */
  taken: readonly string[];
  onAdd: (own: { name: string; words: string; effects: OwnEffects }) => void;
  onClose: () => void;
}) {
  const id = useId();
  const setProblem = useErrorToast();
  const [name, setName] = useState('');
  const [words, setWords] = useState('');
  const [typed, setTyped] = useState<Record<EffectKey, string>>({ attack: '0', damage: '0', ac: '0', weight: '0', value: '×1' });

  function step(key: EffectKey, by: 1 | -1) {
    const { min, max } = OWN_EFFECT_LIMITS[key];
    const now = read(key, typed[key]);
    setTyped({ ...typed, [key]: shown(key, Math.min(max, Math.max(min, (Number.isNaN(now) ? NO_OWN_EFFECTS[key] : now) + by))) });
  }
  function add() {
    setProblem(null);
    const effects = { ...NO_OWN_EFFECTS };
    for (const key of asked) effects[key] = read(key, typed[key]);
    const own = { name: name.trim(), words: words.trim(), effects };
    const problem = ownProblem(own, what);
    if (problem) return setProblem(problem);
    if (taken.some((n) => n.toLowerCase() === own.name.toLowerCase())) return setProblem(`“${own.name}” is there already. Give this one another name.`);
    onAdd(own);
  }

  return (
    <Dialog
      label={what === 'modifier' ? 'Your own modifier' : 'Your own quality'}
      onClose={onClose}
      firstRow={<input className="field__input own-mark__name" aria-label="Name" placeholder="Name" autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />}
    >
      <div className="own-mark">
        <textarea className="field__input field__textarea own-mark__words" aria-label="What it does" placeholder="What it does" rows={2} value={words} onChange={(event) => setWords(event.target.value)} />
        {asked.length > 0 && (
          <div className="tile-surface own-mark__panel">
            {asked.map((key) => (
              <div key={key} className="own-mark__row">
                <label htmlFor={`${id}-${key}`}>{EFFECT_WORDS[key]}</label>
                <TypedStepper id={`${id}-${key}`} label={EFFECT_WORDS[key]} value={typed[key]} onChange={(text) => setTyped({ ...typed, [key]: text })} onStep={(by) => step(key, by)} />
              </div>
            ))}
          </div>
        )}
      </div>
      {/* What Add says is wrong stands above it, never over it. */}
      <div className="dialog__actions" data-toast-clear="">
        <StackedButton variant="primary" icon="plus" label="Add" onClick={add} />
      </div>
    </Dialog>
  );
}

export function QualityList({ offered, on, onAdd, onTakeOff, onCustom, onClose }: {
  offered: readonly MadeQuality[];
  /** The names of the qualities that the thing has. */
  on: readonly string[];
  onAdd: (name: string) => void;
  onTakeOff: (name: string) => void;
  onCustom: () => void;
  onClose: () => void;
}) {
  const has = new Set(on.map((n) => n.toLowerCase()));
  return (
    <Dialog label="Qualities" firstRow={null} onClose={onClose}>
      <div className="condition-list quality-list">
        <div className="condition-list__rows">
          <ConditionRows label="Qualities" list>
            {offered.map(({ name, words }) => (
              <ConditionRow
                key={name}
                sign={false}
                name={name}
                words={words}
                end={
                  has.has(name.toLowerCase()) ? (
                    <StackedButton icon="tick" label="Added" aria-label={`Added: ${name}. Take it off`} onClick={() => onTakeOff(name)} />
                  ) : (
                    <ConditionPlus name={name} busy={false} onAdd={() => onAdd(name)} />
                  )
                }
              />
            ))}
          </ConditionRows>
        </div>
        <div className="dialog__actions dialog__actions--near">
          <StackedButton icon="plus" label="Custom quality" aria-haspopup="dialog" onClick={onCustom} />
        </div>
      </div>
    </Dialog>
  );
}
