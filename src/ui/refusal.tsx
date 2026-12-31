// A refusal said from the tapped button (page 92 part 2, ⚑ 10, frames 92-8 and 92-P3; the table 92-T's row "A refusal
// the app knows at once, or an error back while the tapped button is on screen"), for screens whose taps reach their
// handler through parts that pass no event (a step's Next, a pick row, Add): the control last tapped is remembered for
// the turn of its click, so `refuse(text)` finds it without the event. With no tapped control still on the page, the
// words fall back to a toast, as before (a plain one for a refusal, the error toast for a failure).
import { useCallback, useState, type ReactNode } from 'react';
import { ButtonTip } from './ButtonTip.tsx';
import { closedInThisTap, onScreen, tappedButton } from './onScreen.ts';
import { useToast } from './ToastHost.tsx';

export { tappedButton } from './onScreen.ts';

/**
 * `refuse(text)`: the pop-up from the tapped button (`ButtonTip`), until the next tap; `failed(text, button)`: an error
 * back from the server, from `button` (take `tappedButton()` before the wait) while it is still on the page, else the
 * error toast (92-10). Render `tip` once in the screen.
 */
export function useRefusal(): { tip: ReactNode; refuse: (text: string, button?: Element | null) => void; failed: (text: string, button: Element | null) => void } {
  const toast = useToast();
  const [open, setOpen] = useState<{ text: string; button: Element } | null>(null);
  const close = useCallback(() => setOpen(null), []);
  // Not again in the tap that closed it (#2755).
  const say = useCallback((text: string, button: Element) => {
    if (!closedInThisTap(button, text, '')) setOpen({ text, button });
  }, []);
  const refuse = useCallback(
    (text: string, button: Element | null = tappedButton()) => {
      if (onScreen(button)) say(text, button);
      else toast({ text });
    },
    [say, toast],
  );
  const failed = useCallback(
    (text: string, button: Element | null) => {
      if (onScreen(button)) say(text, button);
      else toast({ text, error: true });
    },
    [say, toast],
  );
  return { tip: open ? <ButtonTip title={open.text} why="" anchor={open.button} onClose={close} /> : null, refuse, failed };
}
