import { useCallback, useState, type ReactNode } from 'react';
import { ButtonTip } from './ButtonTip.tsx';
import { closedInThisTap, onScreen } from './onScreen.ts';
import { Dialog, SheetScope } from './Dialog.tsx';
import { plainLinks } from '../modules/library/linkMarks.ts';

/**
 * A blocked action's pop-up (06: never a disabled button; words, "Blocked action (pop-up)"): the button stays tappable
 * and a tap opens this Sheet, a short title, then why and the way forward. The sweep (plan m5b-players-screens-standard
 * E) made every once-disabled button use it. A title that is the whole reason (tfw-4: "Warden can't use Shortbow")
 * comes with an empty `why`, and the pop-up is its title alone.
 *
 * Variant "To read" (`reading`; the GM's player-only pop-ups, page 32, M3f, M3f2, M3j): `action` at its foot
 * (a plain button: "Go to Waiting for you", "Go to Waiting for approval"), where it has one; its title is
 * `Dialog`'s "Plain title", in ink as M3f draws it (audit fix 4); centred on a tablet wherever it opens (fb7-1), the
 * sheet from the foot on a phone.
 */
export function BlockedSheet({ title, why, onClose, reading = false, action }: { title: string; why: string; onClose: () => void; reading?: boolean; action?: ReactNode }) {
  return (
    <SheetScope.Provider value>
      <Dialog label={title} onClose={onClose} reading={reading} {...(reading && action ? { readingAction: action } : {})}>
        {why ? <p className="blocked-sheet__why">{plainLinks(why)}</p> : null}
      </Dialog>
    </SheetScope.Provider>
  );
}

/**
 * A screen's blocked action: `explain(title, why, button)` says why. Given the tapped button (`event.currentTarget`,
 * or `tappedButton()` where a shared part passes no event, #1357), it is the pop-up from the button (`ButtonTip`;
 * page 92 part 2, ⚑ 10, 92-8), until the next tap; with none, or a button no longer on screen, the centred pop-up above
 * (kept for "Nothing waits for you." and "Nothing urgent."). Render `sheet` once in the screen.
 */
export function useBlockedSheet(): { sheet: ReactNode; explain: (title: string, why: string, button?: Element | null) => void } {
  const [open, setOpen] = useState<{ title: string; why: string; button: Element | null } | null>(null);
  const close = useCallback(() => setOpen(null), []);
  return {
    sheet: !open ? null : open.button && onScreen(open.button) ? (
      <ButtonTip title={open.title} why={open.why} anchor={open.button} onClose={close} />
    ) : (
      <BlockedSheet title={open.title} why={open.why} onClose={close} />
    ),
    explain: (title, why, button) => {
      // Not again in the tap that closed it (#2755).
      if (button && closedInThisTap(button, title, why)) return;
      setOpen({ title, why, button: button ?? null });
    },
  };
}
