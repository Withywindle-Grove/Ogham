// Where a refusal or an error is said from (page 92 part 2, table 92-T; review Important 3): the tapped button while
// it is on screen, else another way. Shared by `ButtonTip`, `useBlockedSheet` and every screen that says a late error.

/**
 * Whether a tapped button can carry the pop-up (review Important 3): on the page, inside nothing hidden (a kept tab a
 * player has left keeps its buttons on the page, `hidden`; `src/app/player/KeptTab.tsx`) and, where the browser says,
 * drawn. A button that is not is no anchor: the caller says it another way (the centred pop-up, or the error toast).
 */
export function onScreen(button: Element | null | undefined): button is Element {
  if (!button?.isConnected || button.closest('[hidden], [inert]')) return false;
  return typeof button.checkVisibility === 'function' ? button.checkVisibility() : true;
}

/**
 * An error back from a command, said the one shared way (table 92-T; review Important 3, nit 3): the pop-up from
 * `button` while it is on screen (`onScreen`), else the error toast. `explain` is the screen's `useBlockedSheet`'s.
 */
export function sayFailed(explain: (title: string, why: string, button?: Element | null) => void, toast: (request: { text: string; error: true }) => void, words: string, button: Element | null | undefined): void {
  if (onScreen(button)) explain(words, '', button);
  else toast({ text: words, error: true });
}

/** What counts as the tapped control: the nearest of these around the click's target, else the target itself. */
const CONTROL = 'button, a[href], input, select, textarea, label, [role="button"], [role="radio"], [role="checkbox"], [role="switch"], [role="option"], [role="menuitem"], [role="tab"]';

/** The control that a tap at `target` is on, or null where nothing there answers a tap. */
export const controlAt = (target: EventTarget | null): Element | null => (target instanceof Element ? target.closest(`${CONTROL}, [role="link"], summary`) : null);

/** The pop-ups from a button that the tap being answered closed by their own button (#2755). */
let justClosed: { button: Element; words: string }[] = [];

/** `ButtonTip` tells that a tap on `button`, the one it points at, closed it while it said `title` and `why`. */
export function closedByItsButton(button: Element, title: string, why: string): void {
  justClosed.push({ button, words: `${title}\n${why}` });
}

/** Whether saying this from `button` would only open again, in the same tap, the pop-up that the tap closed. */
export const closedInThisTap = (button: Element, title: string, why: string): boolean =>
  justClosed.some((closed) => closed.button === button && closed.words === `${title}\n${why}`);

let lastTapped: Element | null = null;

function track(e: Event) {
  const target = e.target;
  lastTapped = target instanceof Element ? (target.closest(CONTROL) ?? target) : null;
  // Only for this click's own turn: a refusal said later (after a save) or from the keyboard never points at an old tap.
  const tapped = lastTapped;
  window.setTimeout(() => {
    if (lastTapped === tapped) lastTapped = null;
    justClosed = [];
  }, 0);
}

if (typeof window !== 'undefined') window.addEventListener('click', track, true);

/**
 * The control the person just tapped, while its click is being answered; else the focused control (Enter in a field);
 * null when neither is on the page.
 */
export function tappedButton(): Element | null {
  if (onScreen(lastTapped)) return lastTapped;
  const focused = typeof document !== 'undefined' ? document.activeElement : null;
  return focused && focused !== document.body && focused.isConnected && focused.matches(CONTROL) ? focused : null;
}
