// A place of the new Pack tab (#1873; page 100, 100-P1, P3, P4, Q1): a raised tile with its head and its things. At the
// left a head says the place and its weight; a bag's head folds it, says how full it is, and opens the bag's pop-up.
import type { ReactNode } from 'react';
import { FillBar } from '../../ui/parts.tsx';
import { Icon } from '../../ui/icons.tsx';
import { useFoldOpen } from '../packOpen.ts';

const figure = (n: number) => n.toLocaleString('en');

/** "weight 148", in slot mode "slots 3"; nothing where nothing weighs. */
function Weight({ weight, word }: { weight: number; word: string }) {
  return weight > 0 ? (
    <span className="pack-place__meta">
      <span>
        {word} <b>{figure(weight)}</b>
      </span>
    </span>
  ) : null;
}

/** `apart`: a place of things that are not carried (an animal, a cart), which say so in place of a weight. */
export function PackPlaceTile({ name, weight, word, apart = false, children }: { name: string; weight: number; word: string; apart?: boolean; children: ReactNode }) {
  return (
    <section className="tile-surface pack-place" aria-label={name}>
      <div className="pack-place__head">
        <h2 className="pack-place__name">{name}</h2>
        {apart ? <span className="pack-place__meta">not carried</span> : <Weight weight={weight} word={word} />}
      </div>
      {children ?? <p className="pack-place__none">Nothing yet</p>}
    </section>
  );
}

export function PackBagTile({
  id,
  name,
  holds,
  weight,
  word,
  onOpen,
  children,
}: {
  /** The bag's line: its fold is kept on this device by it. */
  id: string;
  name: string;
  holds: { held: number; of: number } | null;
  weight: number;
  word: string;
  onOpen: () => void;
  children: ReactNode;
}) {
  const [saved, setOpen] = useFoldOpen(`box:${id}`);
  const open = saved ?? true;
  const over = holds !== null && holds.held > holds.of;
  return (
    <section className="tile-surface pack-place" aria-label={name}>
      <div className="pack-place__head pack-place__head--bag">
        <button type="button" className="pack-place__fold" aria-expanded={open} aria-label={`What is in ${name}`} onClick={() => setOpen(!open)}>
          <Icon name={open ? 'chevron-down' : 'chevron'} size={20} />
        </button>
        <h2 className="pack-place__title">
          <button type="button" className="pack-place__open" aria-haspopup="dialog" onClick={onOpen}>
            <span className="pack-place__name">{name}</span>{' '}
            {holds ? (
              <span className={over ? 'pack-place__meta pack-place__meta--over' : 'pack-place__meta'}>
                <span>
                  holds <b>{figure(holds.held)}</b> of {figure(holds.of)}
                </span>
                <span className="pack-place__bar">
                  <FillBar value={holds.held} of={holds.of} />
                </span>
              </span>
            ) : (
              <Weight weight={weight} word={word} />
            )}
          </button>
        </h2>
      </div>
      {open && children}
    </section>
  );
}
