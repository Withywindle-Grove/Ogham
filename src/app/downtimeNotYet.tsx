// What a button that needs downtime says until the downtime page is designed (specs/magic-tab.md, MGT11): the pop-up
// from the tapped button. Nothing is stored. Replace on a lost spell book is the first (MGT9, #998).
import type { ReactNode } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';

export const DOWNTIME_NOT_YET = 'Downtime is not in the app yet.';
export const DOWNTIME_TELL_GM = 'Tell your GM what you want to do.';

/** `ask()` in the button's `onClick`; render `sheet` once in the screen. */
export function useDowntimeNotYet(): { sheet: ReactNode; ask: (button: Element | null) => void } {
  const { sheet, explain } = useBlockedSheet();
  return { sheet, ask: (button) => explain(DOWNTIME_NOT_YET, DOWNTIME_TELL_GM, button) };
}
