// F55 (ruled 2026-11-10): the version on this device and Check for a new version at the ⋯ menu's foot (au-1), and the
// notice when a new version is held back (au-2). Both switch only by appUpdates.ts's rule: never while something would
// be lost. Built from listed parts: MenuItem, the quiet line under an item (.more-menu__sub), the toast for Check's
// answers, a Sheet with Keep working, and the notice as an item in Notices with Reload (notices-for-the-gm, table
// 92-T: the GM's Notices pop-up, GmCampaign's `AppUpdateWaiting`; the player's Notices box, `useAppUpdateNotice`), no toast.
import { createContext, useCallback, useContext, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { MenuItem, MenuItems } from '../ui/MoreMenu.tsx';
import { useToast, useToastSwap } from '../ui/ToastHost.tsx';
import { THIS_BUILD, checkForNewVersion, isHeld, noticeShown, reloadIntoNewVersion, subscribeHeld, versionWords, type BuildInfo, type CheckOutcome } from './appUpdates.ts';
import type { Notice } from './player/NoticesSheet.tsx';

export const CURRENT_WORDS = "You're on the latest version.";
export const OFFLINE_WORDS = "You're offline. Try again when you're back online.";
export const UNREACHABLE_WORDS = "Couldn't check just now. Try again in a moment.";
export const CHECKING_WORDS = 'Checking for a new version…';
export const KEEP_WORKING = 'Keep working';
export const READY_WORDS = 'A new version is ready.';
export const AT_RISK_TITLE = 'A new version is ready';
export const AT_RISK_WHY = "Finish or leave what you're typing first, then check again.";

/** The version the menu shows. The gallery and the layout harness give a fixed stand-in, so pictures don't change each build. */
export const BuildContext = createContext<BuildInfo>(THIS_BUILD);
/** The gallery's and the layout harness's stand-in version. */
export const STAND_IN_BUILD: BuildInfo = { id: 'a1b2c3d', date: '2026-01-15' };

const CheckContext = createContext<() => void>(() => undefined);

/** A held version's Reload, while one is held (null else): the item in Notices reads it. */
const HeldContext = createContext<(() => void) | null>(null);

/**
 * Inside the ToastHost, around the app: gives the ⋯ menu its Check, shows the at-risk pop-up, and, while a version is
 * held, gives Notices its item with Reload (no toast, table 92-T). The item stays until the version switches.
 */
export function AppUpdateProvider({ children }: { children: ReactNode }) {
  const show = useToast();
  const { show: showWaiting, take, replace } = useToastSwap();
  const held = useSyncExternalStore(subscribeHeld, isHeld, () => false);
  const [atRisk, setAtRisk] = useState(false);

  // Each answer replaces "Checking for a new version…" (its toast, by id): a toast answer takes its place, or is dropped
  // if another toast has taken over meanwhile (never knocking out that toast's Undo); the at-risk pop-up takes it down.
  // Offline is a state, not an error (06, Offline and sync states): a plain toast. The pop-up has said what the notice
  // would, so the notice waits until the app next comes back on screen (review 1 on #613).
  const say = useCallback(
    (outcome: CheckOutcome, checking?: number) => {
      const answer = (toast: { text: string; error?: boolean }) => {
        if (checking === undefined) show(toast);
        else replace(checking, toast);
      };
      if (outcome === 'at-risk') {
        if (checking !== undefined) take(checking);
        noticeShown();
        setAtRisk(true);
      } else if (outcome === 'current') answer({ text: CURRENT_WORDS });
      else if (outcome === 'offline') answer({ text: OFFLINE_WORDS });
      else if (outcome === 'unreachable') answer({ text: UNREACHABLE_WORDS, error: true });
    },
    [show, take, replace],
  );
  const check = useCallback(() => {
    const checking = showWaiting({ text: CHECKING_WORDS });
    void checkForNewVersion(document).then((outcome) => say(outcome, checking));
  }, [say, showWaiting]);

  const reload = useCallback(() => say(reloadIntoNewVersion(document)), [say]);

  return (
    <CheckContext.Provider value={check}>
      <HeldContext.Provider value={held ? reload : null}>{children}</HeldContext.Provider>
      {atRisk && (
        <SheetScope.Provider value>
          <Dialog label={AT_RISK_TITLE} onClose={() => setAtRisk(false)}>
            <p className="blocked-sheet__why">{AT_RISK_WHY}</p>
            <div className="dialog__actions">
              <button type="button" className="button-primary" onClick={() => setAtRisk(false)}>
                {KEEP_WORKING}
              </button>
            </div>
          </Dialog>
        </SheetScope.Provider>
      )}
    </CheckContext.Provider>
  );
}

/** The ⋯ menu's foot (au-1): the version on this device, as a quiet line, and Check for a new version. */
export function AppVersionSection() {
  const build = useContext(BuildContext);
  const check = useContext(CheckContext);
  return (
    <div className="more-menu__section">
      <p className="more-menu__sub">{versionWords(build)}</p>
      <MenuItems>
        <MenuItem icon="refresh" onClick={check}>
          Check for a new version
        </MenuItem>
      </MenuItems>
    </div>
  );
}

/** The item's Reload words, on its card and on the player's box. */
export const RELOAD_WORDS = 'Reload';

/** A held version's Reload, while one is held (null else): the GM's item in Notices (GmCampaign) and the player's notice. */
export function useHeldReload(): (() => void) | null {
  return useContext(HeldContext);
}

/**
 * The player's side: while a version is held, a notice for the Notices box, "A new version is ready." with Reload (its
 * one tap on the box, and its button in the sheet); null else.
 */
export function useAppUpdateNotice(): Notice | null {
  const reload = useContext(HeldContext);
  if (!reload) return null;
  return {
    key: 'app-update',
    title: READY_WORDS,
    quick: { words: RELOAD_WORDS, heard: RELOAD_WORDS, run: reload },
    action: (
      <button type="button" className="button-secondary" onClick={reload}>
        {RELOAD_WORDS}
      </button>
    ),
  };
}
