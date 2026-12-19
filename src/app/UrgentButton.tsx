import './UrgentButton.css';

/**
 * The urgent "!" in the Menu bar's right group, left of ✉ (notices-for-the-gm, "The urgent \"!\""; page 92, frames 92-1,
 * 92-3b, 92-5d): always there, a 44 px target. With nothing urgent a hollow ring in the tappable edge's grey with a grey
 * "!"; with something urgent a solid circle in the danger colour with a steady glow, the "!" in the page's colour
 * (white in light, dark ink in dark). It has no count: its name says it ("Urgent, 2 waiting", "Urgent, nothing
 * waiting"). What a tap opens is the owner's (the GM's Urgent pop-up, or "Nothing urgent."); the player's "!" (92-11)
 * takes the same part with its own items.
 */
export function UrgentButton({ count, onOpen }: { count: number; onOpen: () => void }) {
  const on = count > 0;
  return (
    <button type="button" className={`urgent-button${on ? ' urgent-button--on' : ''}`} aria-label={on ? `Urgent, ${count} waiting` : 'Urgent, nothing waiting'} onClick={onOpen}>
      <span aria-hidden="true">!</span>
    </button>
  );
}
