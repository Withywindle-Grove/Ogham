// The Rule book (docs/06, Components; Francis, 2026-12-22: "Just the book icon, no box or words"): the open book alone
// opens a rule from a pop-up, a sheet or a panel. The size of the ✕ it stands beside, in ink, with its tap area.
import { Icon } from './icons.tsx';
import './RuleBookButton.css';

/** `label`: the spoken name, which says which rule ("Encounter rules", "Doors rule"). */
export function RuleBookButton({ label, onOpen }: { label: string; onOpen: () => void }) {
  return (
    <button type="button" className="rule-book" aria-label={label} aria-haspopup="dialog" onClick={onOpen}>
      <Icon name="open-book" size={24} />
    </button>
  );
}
