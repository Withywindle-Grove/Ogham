// The small form of a number in the GM's shop (#2260; M50, twn-20): a price, with − and + and typed digits for each of the
// setting's coins, or the share paid for used items. Set puts it in force; Clear, only where the GM set one, puts the book's
// back. A number that does not fit is said, and nothing changes.
import { useId, useState } from 'react';
import { Dialog } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { TypedStepper } from '../ui/parts.tsx';
import { bump } from './MakeItemSheet.tsx';
import './GmTownShopPopUp.css';

export interface FormNumber {
  key: string;
  label: string;
  value: number | null;
}

export function GmShopForm({ title, usual, numbers, most, onSet, onClear, onClose }: {
  title: string;
  /** What the book has: "The book’s price: 6 gp". */
  usual: string;
  numbers: readonly FormNumber[];
  most: number;
  /** The answer: why not, or null when it is set. */
  onSet: (values: Record<string, number>) => Promise<string | null>;
  /** Null: the book's own is in force. */
  onClear: (() => Promise<string | null>) | null;
  onClose: () => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState<Record<string, string>>(() => Object.fromEntries(numbers.map(({ key, value }) => [key, value === null ? '' : String(value)])));
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const type = (key: string, words: string) => {
    setProblem(null);
    setTyped((now) => ({ ...now, [key]: words }));
  };
  async function send(work: () => Promise<string | null>) {
    if (busy) return;
    setBusy(true);
    const why = await work();
    setBusy(false);
    if (why) setProblem(why);
    else onClose();
  }
  function set() {
    const words = numbers.map(({ key }) => (typed[key] ?? '').trim());
    if (words.every((word) => word === '')) return setProblem('Write a number first.');
    if (words.some((word) => !/^\d*$/.test(word) || Number(word) > most)) return setProblem(`Write a whole number, 0 to ${most.toLocaleString('en')}.`);
    void send(() => onSet(Object.fromEntries(numbers.map(({ key }, n) => [key, Number(words[n])]))));
  }
  return (
    <Dialog label={title} onClose={onClose}>
      <form
        className="gm-shop-form"
        onSubmit={(event) => {
          event.preventDefault();
          set();
        }}
      >
        <p className="gm-shop-form__usual">{usual}</p>
        {numbers.map(({ key, label }) => (
          <div key={key} className="gm-shop-form__row">
            <label htmlFor={`${id}-${key}`}>{label}</label>
            <TypedStepper id={`${id}-${key}`} label={label} placeholder="0" wide={most > 999} value={typed[key] ?? ''} onChange={(words) => type(key, words)} onStep={(by) => type(key, bump(typed[key] ?? '', by, 0, most))} />
          </div>
        ))}
        {problem && <ErrorLine>{problem}</ErrorLine>}
        <div className="dialog__actions">
          {onClear && (
            <button type="button" className="button-secondary" onClick={() => void send(onClear)}>
              Clear
            </button>
          )}
          <button type="submit" className="button-primary" aria-busy={busy || undefined}>
            Set
          </button>
        </div>
      </form>
    </Dialog>
  );
}
