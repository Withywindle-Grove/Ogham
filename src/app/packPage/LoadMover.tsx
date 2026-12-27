// A tile of what moves the limit on Load's pop-up (#1885; 100-P25, Q25): a thing or a score, with its figure.
import { Icon } from '../../ui/icons.tsx';
import { num } from '../LoadSummary.tsx';

/** "+200", "−50". */
export const signed = (n: number) => `${n < 0 ? '−' : '+'}${num(Math.abs(n))}`;

/** A tap opens the thing or the rule; without `onOpen` it is only read. */
export function LoadMover({ icon, name, state = '', amount, onOpen }: { icon: Parameters<typeof Icon>[0]['name']; name: string; state?: string; amount: number; onOpen?: (() => void) | undefined }) {
  const inside = (
    <>
      <Icon name={icon} size={26} />
      <span className="load-mover__words">
        <b>{name}</b> {state && <span className="load-mover__state">{state}</span>}
      </span>{' '}
      <b className="load-mover__amount">{signed(amount)}</b>
    </>
  );
  return onOpen ? (
    <button type="button" className="tile-surface load-mover" aria-haspopup="dialog" onClick={onOpen}>
      {inside}
    </button>
  ) : (
    <div className="tile-surface load-mover">{inside}</div>
  );
}
