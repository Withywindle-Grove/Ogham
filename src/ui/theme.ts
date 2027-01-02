// Light/dark theme for this device. 'device' follows the operating system;
// 'light' and 'dark' are manual choices. Saved per device (docs/06).
// The choice is made under "This device" in the ⋯ menu.

export type ThemeChoice = 'device' | 'light' | 'dark';

const STORAGE_KEY = 'grimoire.theme';

export function getThemeChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Storage can be blocked (private browsing); fall back to the device.
  }
  return 'device';
}

export function applyThemeChoice(choice: ThemeChoice): void {
  const root = document.documentElement;
  if (choice === 'device') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', choice);
}

/** The choice that a wipe has still to put on the page: the browser first takes its picture of the old theme. */
let waiting: ThemeChoice | null = null;

const asks = (query: string) => typeof matchMedia === 'function' && matchMedia(query).matches;
const isDark = (theme: string | undefined) => (theme === 'light' || theme === 'dark' ? theme === 'dark' : asks('(prefers-color-scheme: dark)'));

let wipe: ViewTransition | undefined;

/**
 * While a wipe runs, the browser gives a tap to the root, not to what lies under the finger. Such a tap ends the wipe and
 * goes on to its own control. At any other time a tap on the root has nothing else under it, and is left alone.
 */
function passOn(event: MouseEvent): void {
  const root = document.documentElement;
  if (event.target !== root) return;
  wipe?.skipTransition();
  const under = document.elementFromPoint(event.clientX, event.clientY);
  if (!under || under === root) return;
  event.stopImmediatePropagation();
  under.dispatchEvent(event instanceof PointerEvent ? new PointerEvent(event.type, event) : new MouseEvent(event.type, event));
}

/**
 * Saves the choice and puts it on the page. With `from`, a point on the screen, a theme that really changes comes in a
 * circle that grows from there (std-46; ThemeToggle.css). Without View Transitions, or with Reduce Motion on, it is at once.
 */
export function setThemeChoice(choice: ThemeChoice, from?: { x: number; y: number }): void {
  try {
    if (choice === 'device') localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Not saved, but still applied for this visit.
  }
  const root = document.documentElement;
  const changes = isDark(waiting ?? root.dataset.theme) !== isDark(choice);
  if (!from || !changes || typeof document.startViewTransition !== 'function' || asks('(prefers-reduced-motion: reduce)')) {
    waiting = null;
    applyThemeChoice(choice);
    return;
  }
  const { x, y } = from;
  root.style.setProperty('--wipe-x', `${x}px`);
  root.style.setProperty('--wipe-y', `${y}px`);
  // As far as the corner that is farthest away.
  root.style.setProperty('--wipe-reach', `${Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)))}px`);
  waiting = choice;
  // The same function each time, so the window keeps one of each. In the capture phase: before any part's own listener.
  for (const type of ['pointerdown', 'pointerup', 'click'] as const) window.addEventListener(type, passOn, true);
  wipe =document.startViewTransition(() => {
    // Always the newest choice: a second tap may come before the first one's picture is taken.
    if (waiting) applyThemeChoice(waiting);
    waiting = null;
  });
  // A wipe that the browser leaves out (a newer one, a hidden page) still changes the theme: no error to report.
  wipe.ready.catch(() => {});
}
