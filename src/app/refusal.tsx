// A part's refusals and errors, sorted by page 92 part 2 (spec notices-for-the-gm, "Part 2: fewer toasts", 92-T; #1342):
// a refusal the app knows at once, or an error back while the tapped button is still on screen, is the pop-up from that
// button (`ButtonTip`, 92-8); with no button on screen, a refusal is the centred pop-up and an error the error toast
// (92-10, a late error). The tapped button is heard as the tap goes down the part's tree (`heard`, its root's
// `onClickCapture`, which reaches the part's own pop-ups too); any tap elsewhere forgets it first, so a toast's Undo or
// another screen's button is never taken for the part's own.
import { useEffect, useRef, type SyntheticEvent } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { onScreen } from '../ui/onScreen.ts';

export interface Refusal {
  /** The pop-up, once, in the part. */
  sheet: ReturnType<typeof useBlockedSheet>['sheet'];
  /** The part's root's `onClickCapture`: hears which button the tap is on. */
  heard: (event: SyntheticEvent) => void;
  /** The tapped button where it stands outside the part's tree: the GM's page's tiles act through the strip (#1669). */
  from: (button: Element | null | undefined) => void;
  /** A refusal known at once: the pop-up from the tapped button, else the centred pop-up. */
  refuse: (title: string, why?: string) => void;
  /** An error back from a command: the pop-up from the tapped button while it is on screen, else the error toast. */
  failed: (words: string) => void;
}

/** A part's refusals and errors (named apart from `src/ui/refusal.tsx`'s `useRefusal`, review nit 3). */
export function usePartRefusal(): Refusal {
  const blocked = useBlockedSheet();
  const show = useToast();
  const tapped = useRef<Element | null>(null);
  useEffect(() => {
    // The document hears every tap before the part's tree does (capture runs from the top down): a tap outside the
    // part leaves no button.
    const forget = () => {
      tapped.current = null;
    };
    document.addEventListener('click', forget, true);
    return () => document.removeEventListener('click', forget, true);
  }, []);
  // An item of the ⋯ leaves with its menu as it is tapped, so it holds no pop-up: the reason would go with it, unread
  // (#1805). One that stays, a pressed button, does.
  const leaving = (button: Element) => button.closest('.more-menu__panel') !== null && !button.hasAttribute('aria-pressed');
  const tappedOnScreen = () => (onScreen(tapped.current) && !leaving(tapped.current) ? tapped.current : null);
  return {
    sheet: blocked.sheet,
    heard: (event) => {
      const target = event.target instanceof Element ? event.target : null;
      tapped.current = target?.closest('button, [role="button"], [role="switch"]') ?? null;
    },
    from: (button) => {
      if (button) tapped.current = button;
    },
    refuse: (title, why = '') => blocked.explain(title, why, tappedOnScreen()),
    failed: (words) => {
      const button = tappedOnScreen();
      if (button) blocked.explain(words, '', button);
      else show({ text: words, error: true });
    },
  };
}
