// Moving a source's card container between its hosts (the panel's open card, the strip's host, a pop-up), keeping the
// focus where it was (sceneWaiting.tsx; moved out of it for cs-10).
import { measureGroups } from '../ui/groupMeasures.ts';

/**
 * Moves a card's container into `parent`, keeping focus where it was: a browser drops the focus of a node that moves,
 * so a GM's tap inside a card (Which watch?) would lose its place (the #785 re-review). Its button groups are measured in their new place before the browser paints (#1488).
 */
export function moveCards(container: HTMLElement, parent: HTMLElement): void {
  if (container.parentElement === parent && parent.lastElementChild === container) {
    // Not moved: a focus noted as an old host went is stale now (#857's review).
    refocus.delete(container);
    return;
  }
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  // A focus noted as its old host went is given back only if it was lost (nothing else took it since).
  const lost = !active || active === document.body;
  const inside = active instanceof HTMLElement && container.contains(active) ? active : lost ? (refocus.get(container) ?? null) : null;
  refocus.delete(container);
  parent.appendChild(container);
  measureGroups(container);
  if (inside && container.contains(inside) && document.activeElement !== inside) inside.focus({ preventScroll: true });
}

/**
 * The focus inside a container whose host is going (the strip's host as the panel comes, the panel's card as it goes):
 * the host's node leaves the page before the next host takes the container, so the focus is noted here and given back
 * when it does.
 */
const refocus = new WeakMap<HTMLElement, HTMLElement>();

export function noteFocus(containers: (HTMLElement | null)[]): void {
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  if (!(active instanceof HTMLElement)) return;
  for (const c of containers) if (c?.contains(active)) refocus.set(c, active);
}
