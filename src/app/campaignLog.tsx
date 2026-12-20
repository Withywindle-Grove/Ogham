// The log from the top row (ruled 2026-10-23; full screen ruled 2026-10-24): every campaign screen's top row has
// a Log button beside ⋯, for the GM and players. The log opens full screen on every device, over the screen; it
// follows the finger and closes on a swipe down from near the top (or Close, or Escape). The screen behind stays
// as it was. The whole log is there, Verbose included; who sees what doesn't change (the database decides).
// CampaignLog wraps a campaign's screens: the TopRow finds it and shows the button. Live updates (2026-10-24):
// any new log entry this person may see, from another device, bumps `version` (once per burst), and so does each
// command of this device when it answers (its own lines then bump nothing, 2026-12-06), so the screens
// behind reload their data in place (useLogVersion); a change to the campaign's setting rules also forgets the
// kept copy of them.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type PointerEvent } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import { watchLog, watchRows, type LoggedChange } from '../core/events.ts';
import { isOwnRequest, onOwnWrite } from '../core/ownWrites.ts';
import type { Db } from '../core/supabase.ts';
import { Icon } from '../ui/icons.tsx';
import { CloseButton } from '../ui/parts.tsx';
import { useHeldWhileHidden } from '../ui/tabShown.ts';
import { checkCampaignSetting, checkKnownItems, forgetCampaignSetting, mayMakeItemKnown } from './campaignSetting.ts';
import { LogView } from './LogView.tsx';
import './campaignLog.css';

// Log entries about these tables change the campaign's setting rules (the kept copy is forgotten; the next read checks
// the device store's stamps and downloads only what moved, perf fix 2b). known_items: an item revealed changes what a
// player's lists hold (chosen in docs/plans/perf-pack-cache.md). It has no log line of its own, so on a player's device
// a line that may have made an item known checks the rules' stamps, and forgets them only when one moved
// (`mayMakeItemKnown`, `checkKnownItems`; ST2, #1199): the next read is sent only what was made known since, to patch
// the stored copies.
const RULES_TABLES = new Set(['library_entries', 'library_entry_secrets', 'campaign_packs', 'campaign_pack_secrets', 'packs', 'known_items']);
// Rows players follow directly, as well as the log (supabase/migrations/…_m5_places_messages.sql).
// group_place_signals ticks when what a group's players can see of its place changes (they can't read hidden rows).
// messages (M5b g4): a disappearing message makes no log line of the player's, so the ✉ count and the card follow the row.
const LIVE_ROWS = ['group_place_signals', 'places', 'message_recipients', 'messages'] as const;
// How long to wait after a log entry before reloading, so one action's several entries reload once (ms).
const SETTLE = 400;
// Party XP's lines change only by a log line about them (the level-up loop, LU3 fix, #826): an xp.* command, a treasure
// counted at a settlement, an Undo of one. The Player tab reads them again only then (`usePartyXpVersion`), not on
// every log line, so a tap there stays within its read target (scripts/perf-count.mjs).
const PARTY_XP_TABLES = new Set(['party_xp_lines']);
// The rows the level notice's gate reads (LU9; review of #1049, nit 3): a character's given levels, trainings and level
// records, the mentors, the requests a training is asked in, and the campaign's mode and clock (an expedition or a
// session starting or ending moves the mode). The notice reads again only after one of these (`useLevelVersion`).
const LEVEL_TABLES = new Set(['given_levels', 'trainings', 'level_ups', 'mentors', 'requests', 'campaigns', 'campaign_clocks', 'expeditions', 'sessions']);

/**
 * Can this log line change where the characters are (public.campaign_whereabouts) or whether an expedition is open
 * (STL27, #1464)? A character put into a settlement or out of one (End expedition at a place, staying behind, an
 * expedition setting out); an expedition started, ended or undone; a character leaving play; a place renamed; each
 * Undo of these. A changed row's line keeps only the values that changed (…_m2_events.sql), so a Next turn's line
 * about the expedition says nothing of its end. Exported for its test.
 */
export function movesWhereabouts(event: LoggedChange | undefined): boolean {
  const changed = (key: string) => Boolean(event?.after && key in event.after);
  switch (event?.targetTable) {
    case 'character_settlements':
      return true;
    case 'expeditions':
      return !event.before || changed('ended_at') || changed('undone');
    case 'actors':
      return changed('status') || changed('undone');
    case 'places':
      return changed('name') || changed('undone');
    default:
      return false;
  }
}

/** A share-out record of a character, as its log line brought it (LU4, story 32): the player's "+N XP". */
export interface HeardShare {
  id: string;
  actorId: string;
  given: number;
}

/** A new xp_shares row in a log line (an insert holds the whole row), or null. */
function heardShareOf(event: LoggedChange | undefined): HeardShare | null {
  const row = event?.targetTable === 'xp_shares' && !event.before ? event.after : null;
  if (!row || typeof row.id !== 'string' || typeof row.actor_id !== 'string' || typeof row.given !== 'number' || row.undone === true) return null;
  return { id: row.id, actorId: row.actor_id, given: row.given };
}

type CampaignLogValue = {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  version: number;
  xpVersion: number;
  levelVersion: number;
  whereaboutsVersion: number;
  heardShares: readonly HeardShare[];
  /** The share-outs whose "+N XP" this visit has shown (review of #1049 delta, Important 4): once per visit, not per mount. */
  shownShares: Set<string>;
  changed: () => void;
};

const Context = createContext<CampaignLogValue | null>(null);

export function CampaignLog({ db, user, campaignId, children }: { db: Db; user: CurrentUser; campaignId: string; children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const [xpVersion, setXpVersion] = useState(0);
  const [levelVersion, setLevelVersion] = useState(0);
  const [whereaboutsVersion, setWhereaboutsVersion] = useState(0);
  const [heardShares, setHeardShares] = useState<readonly HeardShare[]>([]);
  const [shownShares] = useState(() => new Set<string>());
  const userId = user.id;
  // The GM reads every item of the campaign's packs: a find changes nothing in the GM's rules.
  const player = user.roles[campaignId] !== 'gm';
  const changed = useCallback(() => setVersion((v) => v + 1), []);
  // Changes made on other devices (and this one) show without reloading the page.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let xpTimer: ReturnType<typeof setTimeout> | null = null;
    let levelTimer: ReturnType<typeof setTimeout> | null = null;
    let whereaboutsTimer: ReturnType<typeof setTimeout> | null = null;
    const bumpWhereabouts = () => {
      if (whereaboutsTimer) clearTimeout(whereaboutsTimer);
      whereaboutsTimer = setTimeout(() => setWhereaboutsVersion((v) => v + 1), SETTLE);
    };
    const bumpLevel = () => {
      if (levelTimer) clearTimeout(levelTimer);
      levelTimer = setTimeout(() => setLevelVersion((v) => v + 1), SETTLE);
    };
    const bump = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setVersion((v) => v + 1), SETTLE);
    };
    // A line about party XP, this device's own included (its command's answer says nothing of which table it wrote).
    const bumpXp = () => {
      if (xpTimer) clearTimeout(xpTimer);
      xpTimer = setTimeout(() => setXpVersion((v) => v + 1), SETTLE);
    };
    const listen = () => {
      const stopLog = watchLog(db, campaignId, (event) => {
        const rules = Boolean(event?.targetTable && RULES_TABLES.has(event.targetTable));
        if (rules) forgetCampaignSetting(campaignId);
        else if (player && mayMakeItemKnown(event)) void checkKnownItems(db, userId, campaignId, event?.requestId).then((forgot) => forgot && bump());
        if (event?.targetTable && PARTY_XP_TABLES.has(event.targetTable)) bumpXp();
        if (event?.targetTable && LEVEL_TABLES.has(event.targetTable)) bumpLevel();
        // This device's own lines too, as for party XP: a command's answer says nothing of which rows it wrote.
        if (movesWhereabouts(event)) bumpWhereabouts();
        const share = heardShareOf(event);
        if (share) setHeardShares((heard) => [...heard.slice(-19), share]);
        // A line of this device's own command: the screens reload for the command's answer (below), so not for it.
        // A change to the setting rules still reloads: the kept copy was forgotten only now.
        if (!rules && isOwnRequest(event?.requestId)) return;
        bump();
      });
      // What reaches players without a log line of theirs (M5 step 11): a place shown or hidden, a burnt message.
      const stopRows = watchRows(db, campaignId, LIVE_ROWS, bump);
      return () => {
        stopLog();
        stopRows();
      };
    };
    let stop = listen();
    // This device's own command has answered: reload at once, without the wait for its lines (ownWrites.ts). At once,
    // and not after the short wait of a log line: the reload then shares its requests with the tapped part's own
    // reload (readFetch.ts). Measured 2026-12-06, Next turn: 244 requests at once, 413 after the wait; 488 before.
    const stopOwn = onOwnWrite(() => setVersion((v) => v + 1));
    // A phone or tablet pauses the live connection while the screen is locked or another app is in front, and
    // changes made meanwhile never arrive (A12, M4b gate 2026-10-25). Coming back (visible, focused, online):
    // listen afresh and reload what's on screen.
    const back = () => {
      if (document.visibilityState !== 'visible') return;
      stop();
      stop = listen();
      // The setting rules are kept unless what they were read under moved meanwhile (#815): then they are forgotten,
      // and the screens read again for them.
      void checkCampaignSetting(db, userId, campaignId).then((forgot) => forgot && setVersion((v) => v + 1));
      setVersion((v) => v + 1);
      setXpVersion((v) => v + 1);
      setLevelVersion((v) => v + 1);
      setWhereaboutsVersion((v) => v + 1);
    };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    window.addEventListener('online', back);
    return () => {
      stop();
      stopOwn();
      if (timer) clearTimeout(timer);
      if (xpTimer) clearTimeout(xpTimer);
      if (levelTimer) clearTimeout(levelTimer);
      if (whereaboutsTimer) clearTimeout(whereaboutsTimer);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('focus', back);
      window.removeEventListener('online', back);
    };
  }, [db, userId, campaignId, player]);
  const value = useMemo(
    () => ({ db, user, campaignId, version, xpVersion, levelVersion, whereaboutsVersion, heardShares, shownShares, changed }),
    [db, user, campaignId, version, xpVersion, levelVersion, whereaboutsVersion, heardShares, shownShares, changed],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/**
 * Goes up by one after something changed (a new log entry from any device, or an undo), so a screen can reload its data.
 * In a tab kept drawn while another shows (SB-5) it holds, so the hidden parts read nothing; they read once when shown.
 */
export function useLogVersion(): number {
  return useHeldWhileHidden(useContext(Context)?.version ?? 0);
}

/** Goes up by one after a log line about party XP (from any device), or on coming back to the page: when to read it again. */
export function usePartyXpVersion(): number {
  return useContext(Context)?.xpVersion ?? 0;
}

/**
 * Goes up by one after a log line about levels, trainings, mentors, requests or the campaign's time (from any device),
 * or on coming back to the page: when the level notice reads its gate's facts again (review of #1049, nit 3).
 */
export function useLevelVersion(): number {
  return useContext(Context)?.levelVersion ?? 0;
}

/**
 * Goes up by one after a log line that can move a character or open or close an expedition (`movesWhereabouts`, from
 * any device), or on coming back to the page: when the play tab reads again where everyone is (STL27, #1464).
 */
export function useWhereaboutsVersion(): number {
  return useContext(Context)?.whereaboutsVersion ?? 0;
}

/**
 * The share-out records this screen has heard of since it opened, newest last (at most 20): each a log line's own row,
 * with the server's figures, so no clock is compared (LU4, story 32; review of #1049, nit 9).
 */
export function useHeardShares(): readonly HeardShare[] {
  return useContext(Context)?.heardShares ?? NO_SHARES;
}
const NO_SHARES: readonly HeardShare[] = [];

/** The share-outs whose "+N XP" has been shown this visit (kept beside `useHeardShares`); null outside a campaign. */
export function useShownShares(): Set<string> | null {
  return useContext(Context)?.shownShares ?? null;
}

/** Who is signed in, inside a campaign's screens (null outside them): what the kept setting rules are keyed by. */
export function useLogUserId(): string | null {
  return useContext(Context)?.user.id ?? null;
}

/**
 * Tells the campaign's screens that something changed on this device that brings no log line of this person's (a
 * player's forced march: its line is the GM's), so they reload as after a new entry.
 */
export function useLogChanged(): () => void {
  return useContext(Context)?.changed ?? noop;
}
const noop = () => undefined;

/** The top row's Log button, inside a campaign only. */
export function LogButton() {
  const log = useContext(Context);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  if (!log) return null;
  return (
    <>
      <button ref={button} type="button" className="log-button" aria-label="Log" aria-expanded={open} onClick={() => setOpen(true)}>
        <Icon name="open-book" />
      </button>
      {open && (
        <LogSheet
          onClose={() => {
            setOpen(false);
            // Back to the Log button without scrolling, so the screen keeps its place.
            button.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </>
  );
}

/** The whole log, full screen: from the top row's Log, and from the Log tab in a phone's tab bar (slice E). */
export function LogSheet({ onClose, above = null }: { onClose: () => void; /** What heads the log, above its lines: the find card on the phone's Log tab (K18c). */ above?: ReactNode }) {
  const log = useContext(Context);
  if (!log) return null;
  return (
    <LogPanel onClose={onClose}>
      {above}
      <LogView db={log.db} user={log.user} campaignId={log.campaignId} onChanged={log.changed} />
    </LogPanel>
  );
}

// How far a drag down must go before the log closes (px); a shorter one springs back.
const DRAG = 80;

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Full screen on every device; it follows a finger dragged down from its top, and a long enough drag, Escape or Close
 * closes it. `label` names it for screen readers (the log; Messages, M5b g4, opens in the same panel; the GM reference
 * screen, M5b g5, is its Reference variant).
 */
export function LogPanel({ onClose, children, label = 'Log' }: { onClose: () => void; children: ReactNode; label?: string }) {
  const [dragged, setDragged] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  // The latest onClose, so a re-render (an undo) doesn't run the opening effect again and move focus.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  // Once, on opening: focus moves into the panel, Tab stays inside it, Escape closes it, and the page behind
  // doesn't scroll under a finger.
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
      else if (event.key === 'Tab' && panel.current) {
        const stops = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute('disabled'));
        if (stops.length === 0) return;
        const first = stops[0]!;
        const last = stops[stops.length - 1]!;
        const at = document.activeElement;
        if (event.shiftKey && (at === first || at === panel.current)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && at === last) {
          event.preventDefault();
          first.focus();
        } else if (!panel.current.contains(at)) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  // The top strip (the handle and Close row) takes the drag; the log below scrolls as usual.
  const down = (event: PointerEvent) => {
    if ((event.target as HTMLElement).closest('button')) return;
    start.current = event.clientY;
    setDragging(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    if (start.current !== null) setDragged(Math.max(0, event.clientY - start.current));
  };
  const end = () => {
    start.current = null;
    setDragging(false);
    setDragged(0);
  };
  const up = (event: PointerEvent) => {
    if (start.current === null) return;
    const by = event.clientY - start.current;
    end();
    if (by > DRAG) onClose();
  };

  return (
    <div className="log-panel__backdrop" onClick={onClose}>
      <div
        ref={panel}
        className={dragging ? 'log-panel log-panel--dragging' : 'log-panel'}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        style={dragged > 0 ? { transform: `translateY(${dragged}px)` } : undefined}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="log-panel__top" data-testid="log-sheet-handle" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={end}>
          <span className="log-panel__handle" aria-hidden="true" />
          <CloseButton className="log-panel__close" onClose={onClose} />
        </div>
        <div className="log-panel__body">{children}</div>
      </div>
    </div>
  );
}
