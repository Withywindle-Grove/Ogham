// A refusal said from the tapped button (page 92 part 2, ⚑ 10, frames 92-8 and 92-P3; the table 92-T's row "A refusal
// the app knows at once, or an error back while the tapped button is on screen"), for screens whose taps reach their
// handler through parts that pass no event (a step's Next, a pick row, Add): the control last tapped is remembered for
// the turn of its click, so `refuse(text)` finds it without the event. With no tapped control still on the page, the
// words fall back to a toast, as before (a plain one for a refusal, the error toast for a failure).
import { useCallback, useState, type ReactNode } from 'react';
import { ButtonTip } from './ButtonTip.tsx';
import { useToast } from './ToastHost.tsx';

/** What counts as the tapped control: the nearest of these around the click's target, else the target itself. */
const CONTROL = 'button, a[href], input, select, textarea, label, [role="button"], [role="radio"], [role="checkbox"], [role="switch"], [role="option"], [role="menuitem"], [role="tab"]';

let lastTapped: Element | null = null;

function track(e: Event) {
  const target = e.target;
  lastTapped = target instanceof Element ? (target.closest(CONTROL) ?? target) : null;
  // Only for this click's own turn: a refusal said later (after a save) or from the keyboard never points at an old tap.
  const tapped = lastTapped;
  window.setTimeout(() => {
    if (lastTapped === tapped) lastTapped = null;
  }, 0);
}

if (typeof window !== 'undefined') window.addEventListener('click', track, true);

/**
 * The control the person just tapped, while its click is being answered; else the focused control (Enter in a field);
 * null when neither is on the page.
 */
export function tappedButton(): Element | null {
  if (lastTapped?.isConnected) return lastTapped;
  const focused = typeof document !== 'undefined' ? document.activeElement : null;
  return focused && focused !== document.body && focused.isConnected && focused.matches(CONTROL) ? focused : null;
}

/**
 * `refuse(text)`: the pop-up from the tapped button (`ButtonTip`), until the next tap; `failed(text, button)`: an error
 * back from the server, from `button` (take `tappedButton()` before the wait) while it is still on the page, else the
 * error toast (92-10). Render `tip` once in the screen.
 */
export function useRefusal(): { tip: ReactNode; refuse: (text: string, button?: Element | null) => void; failed: (text: string, button: Element | null) => void } {
  const toast = useToast();
  const [open, setOpen] = useState<{ text: string; button: Element } | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const refuse = useCallback(
    (text: string, button: Element | null = tappedButton()) => {
      if (button?.isConnected) setOpen({ text, button });
      else toast({ text });
    },
    [toast],
  );
  const failed = useCallback(
    (text: string, button: Element | null) => {
      if (button?.isConnected) setOpen({ text, button });
      else toast({ text, error: true });
    },
    [toast],
  );
  return { tip: open ? <ButtonTip title={open.text} why="" anchor={open.button} onClose={close} /> : null, refuse, failed };
}
