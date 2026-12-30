// The log from the top row (ruled 2026-10-23; full screen ruled 2026-10-24): every campaign screen's top row has
// a Log button beside ⋯, for the GM and players. The log opens full screen on every device, over the screen; it
// follows the finger and closes on a swipe down from near the top (or Close, or Escape). The screen behind stays
// as it was. The whole log is there, Verbose included; who sees what doesn't change (the database decides).
// CampaignLog wraps a campaign's screens: the TopRow finds it and shows the button. Live updates (2026-10-24):
// any new log entry this person may see, from another device, bumps `version` (once per burst), and so does each
// command of this device when it answers (its own lines then bump nothing, 2026-12-06), so the screens
// behind reload their data in place (useLogVersion); changed setting rules also make it forget the kept copy.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type PointerEvent } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import { listenAcrossReturns } from '../core/comingBack.ts';
import { lineHeard } from './heardLines.ts';
import { watchLog, watchRows } from '../core/events.ts';
import { isOwnRequest, onOwnWrite } from '../core/ownWrites.ts';
import type { Db } from '../core/supabase.ts';
import { Icon } from '../ui/icons.tsx';
import { CloseButton } from '../ui/parts.tsx';
import { useHeldWhileHidden } from '../ui/tabShown.ts';
import { TabGuard } from './TabGuard.tsx';
import { checkCampaignSetting, checkKnownItems, forgetCampaignSetting, mayMakeItemKnown } from './campaignSetting.ts';
import { addsHeard, allUp, BY_COUNT_ALONE, FIRST_VERSIONS, ownCounts, peopleHeard, someUp, TABLE_VERSION_NAMES, TABLE_VERSIONS, type TableVersions } from './logTableCounts.ts';
import { heardShareOf, type HeardShare } from './heardShares.ts';
import { LogView } from './LogView.tsx';
import { rowsAlone } from './rowsAlone.ts';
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
// The GM's timer (#1687) on a channel of its own, for players alone: they read no line of it, and a small part of the
// Scene reads it again, never the screens. Changes alone: the row is made once, with no timer in it, by the GM's first
// tap, which may be a vote's pause. The GM hears its lines.
const TIMER_ROWS = ['campaign_timers'] as const;
// How long to wait after a log entry before reloading, so one action's several entries reload once (ms).
const SETTLE = 400;

type CampaignLogValue = {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  version: number;
  tableVersions: TableVersions;
  heardShares: readonly HeardShare[];
  heardTakeBacks: readonly string[];
  /** The share-outs whose "+N XP" this visit has shown (review of #1049 delta, Important 4): once per visit, not per mount. */
  shownShares: Set<string>;
  changed: () => void;
};

const Context = createContext<CampaignLogValue | null>(null);

export function CampaignLog({ db, user, campaignId, children }: { db: Db; user: CurrentUser; campaignId: string; children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const [tableVersions, setTableVersions] = useState(FIRST_VERSIONS);
  const [heardShares, setHeardShares] = useState<readonly HeardShare[]>([]);
  const [heardTakeBacks, setHeardTakeBacks] = useState<readonly string[]>([]);
  const [shownShares] = useState(() => new Set<string>());
  const userId = user.id;
  // The GM reads every item of the campaign's packs: a find changes nothing in the GM's rules.
  const player = user.roles[campaignId] !== 'gm';
  const changed = useCallback(() => setVersion((v) => v + 1), []);
  // Changes made on other devices (and this one) show without reloading the page.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tableTimers = new Map<keyof TableVersions, ReturnType<typeof setTimeout>>();
    // A line about some tables (or a change of a row followed below), this device's own included (its command's answer says nothing of which table it wrote).
    const bumpTable = (name: keyof TableVersions) => {
      clearTimeout(tableTimers.get(name));
      tableTimers.set(name, setTimeout(() => setTableVersions((v) => someUp(v, [name])), SETTLE));
    };
    const own = ownCounts();
    const bumpTables = (table: string, requestId?: string) => {
      for (const name of TABLE_VERSION_NAMES) if (TABLE_VERSIONS[name].has(table) && !own.heard(requestId, name)) bumpTable(name);
    };
    const bump = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setVersion((v) => v + 1), SETTLE);
    };
    let heardLines: string[] = [];
    const alone = rowsAlone(changed, SETTLE);
    let returned = false; // A change between a return's reads and its new channels has no line here: read once more (`BY_COUNT_ALONE`).
    const listen = (joined: () => void) => {
      // Both channels are in: the log's and the rows'.
      const waitFor = new Set(['log', 'rows']);
      const ready = (channel: string) => {
        if (!waitFor.delete(channel) || waitFor.size > 0) return;
        joined();
        if (player || !returned) return;
        returned = false;
        lineHeard(campaignId, null);
        setTableVersions((v) => someUp(v, BY_COUNT_ALONE));
      };
      const stopLog = watchLog(db, campaignId, (event) => {
        alone.line();
        // Heard on both the old and the new channel while they change over on a return: taken once
        // (the last 50 lines are remembered).
        if (event?.id && heardLines.includes(event.id)) return;
        if (event?.id) heardLines = [...heardLines.slice(-49), event.id];
        lineHeard(campaignId, event ?? null);
        const rules = Boolean(event?.targetTable && RULES_TABLES.has(event.targetTable));
        if (rules) forgetCampaignSetting(campaignId);
        else if (player && mayMakeItemKnown(event)) void checkKnownItems(db, userId, campaignId, event?.requestId).then((forgot) => forgot && bump());
        if (event?.targetTable) bumpTables(event.targetTable, event.requestId);
        if (peopleHeard(event) && !own.heard(event?.requestId, 'people')) bumpTable('people');
        if (addsHeard(event)) bumpTable('added');
        const tookBack = event?.type === 'added.takeBack' ? event.requestId : undefined;
        if (tookBack) setHeardTakeBacks((heard) => (heard.includes(tookBack) ? heard : [...heard.slice(-19), tookBack]));
        const share = heardShareOf(event);
        if (share) setHeardShares((heard) => [...heard.slice(-19), share]);
        // A line of this device's own command: the screens reload for the command's answer (below), so not for it.
        // A change to the setting rules still reloads: the kept copy was forgotten only now.
        if (!rules && isOwnRequest(event?.requestId)) return;
        bump();
      }, () => ready('log'));
      // What reaches players without a log line of theirs (M5 step 11): a place shown or hidden, a burnt message.
      const heardRow = (table: string) => {
        bumpTables(table);
        if (player || !alone.row(table)) bump();
      };
      const stopRows = watchRows(db, campaignId, LIVE_ROWS, heardRow, () => ready('rows'));
      const stopTimer = player ? watchRows(db, campaignId, TIMER_ROWS, () => bumpTable('timer'), undefined, 'UPDATE') : noop;
      return () => {
        stopLog();
        stopRows();
        stopTimer();
      };
    };
    // This device's own command has answered: reload at once, without the wait for its lines (ownWrites.ts). At once,
    // and not after the short wait of a log line: the reload then shares its requests with the tapped part's own
    // reload (readFetch.ts). Measured 2026-12-06, Next turn: 244 requests at once, 413 after the wait; 488 before.
    // What the GM changes of the campaign's own row, the hooks or the players is read at once too (`ownCounts`, #2304).
    const stopOwn = onOwnWrite((id, table) => {
      setVersion((v) => v + 1);
      const names = own.answered(id, table);
      for (const name of names) clearTimeout(tableTimers.get(name));
      setTableVersions((v) => (names.length > 0 ? someUp(v, names) : v));
    });
    // A phone or tablet pauses the live connection while the screen is locked or another app is in front, and
    // changes made meanwhile never arrive (A12, M4b gate 2026-10-25). Coming back (visible, focused, online):
    // reload what's on screen at once, and listen afresh just after, each once per return (comingBack.ts, #1602).
    const back = () => {
      returned = true;
      lineHeard(campaignId, null);
      // The setting rules are kept unless what they were read under moved meanwhile (#815): then they are forgotten,
      // and the screens read again for them.
      void checkCampaignSetting(db, userId, campaignId).then((forgot) => forgot && setVersion((v) => v + 1));
      setVersion((v) => v + 1);
      setTableVersions(allUp);
    };
    const stop = listenAcrossReturns(listen, back);
    return () => {
      stop();
      stopOwn();
      if (timer) clearTimeout(timer);
      alone.stop();
      for (const waiting of tableTimers.values()) clearTimeout(waiting);
    };
  }, [db, userId, campaignId, player, changed]);
  const value = useMemo(
    () => ({ db, user, campaignId, version, tableVersions, heardShares, heardTakeBacks, shownShares, changed }),
    [db, user, campaignId, version, tableVersions, heardShares, heardTakeBacks, shownShares, changed],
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
export const usePartyXpVersion = (): number => useContext(Context)?.tableVersions.xp ?? 0;

/** A kind of line's own count (`TABLE_VERSIONS`; up on coming back too), held while the part is kept drawn but hidden. */
export const useVersionOf = (kind: keyof typeof FIRST_VERSIONS): number => useHeldWhileHidden(useContext(Context)?.tableVersions[kind] ?? 0);

/** Goes up by one after a log line about a place's shown book rows or a group's members (from any device), or on coming back. */
export const useBookRowVersion = (): number => useVersionOf('bookRow');

/** Goes up by one after a log line about a magic item's shown rows (from any device of the GM's), or on coming back. */
export const useMagicRowVersion = (): number => useVersionOf('magicRow');

/** Goes up by one after a log line about a shown picture or a group's members (from any device of the GM's), or on coming back. */
export const useBookPicturesVersion = (): number => useVersionOf('bookPictures');

/** Goes up by one after a log line about what a dungeon's doors are worked out from (`TABLE_VERSIONS.doors`), or on coming back. */
export const useDoorsVersion = (): number => useContext(Context)?.tableVersions.doors ?? 0;

/** Goes up by one after a picture shown to a group, hidden or put away (from any device), or on coming back to the page. */
export const usePicturesVersion = (): number => useVersionOf('pictures');

/** Goes up by one after a log line about a suggestion on the Scene (sent, passed on, put away), or on coming back to the page. */
export const useSuggestionsVersion = (): number => useVersionOf('suggestions');

/** Goes up by one after a log line about a group's night (its start, an encounter, its end or an Undo), or on coming back to the page. */
export const useNightsVersion = (): number => useVersionOf('nights');

/**
 * Goes up by one after a log line about levels, trainings, mentors, requests or the campaign's time (from any device),
 * or on coming back to the page: when the level notice reads its gate's facts again (review of #1049, nit 3).
 */
export const useLevelVersion = (): number => useContext(Context)?.tableVersions.level ?? 0;

/** The same for the level's tile on the Scene (#1689), which a move of the clock alone never reads again. */
export const useSceneLevelVersion = (): number => useContext(Context)?.tableVersions.levelScene ?? 0;

/** Goes up by one after a log line about the player's notices (`TABLE_VERSIONS.notices`), or on coming back to the page. */
export const useNoticesVersion = (): number => useContext(Context)?.tableVersions.notices ?? 0;

/** Goes up by one after a trap changed, or that undone (`TABLE_VERSIONS.traps`), or on coming back to the page. */
export const useTrapVersion = (): number => useContext(Context)?.tableVersions.traps ?? 0;

/** Goes up by one after a log line about a vote of the Scene (called, ended or undone), or on coming back to the page. */
export const useVotesVersion = (): number => useContext(Context)?.tableVersions.votes ?? 0;

/** Goes up by one after the GM's timer changed (started, held, let go on, stopped), or on coming back to the page. */
export const useTimerVersion = (): number => useContext(Context)?.tableVersions.timer ?? 0;

/**
 * The share-out records this screen has heard of since it opened, newest last (at most 20): each a log line's own row,
 * with the server's figures, so no clock is compared (LU4, story 32; review of #1049, nit 9).
 */
export function useHeardShares(): readonly HeardShare[] {
  return useContext(Context)?.heardShares ?? NO_SHARES;
}
const NO_SHARES: readonly HeardShare[] = [];

/** The GM's take-backs of what a player added that this screen has heard of since it opened, by their request, newest last (#1843). */
export const useHeardTakeBacks = (): readonly string[] => useContext(Context)?.heardTakeBacks ?? NO_REQUESTS;
const NO_REQUESTS: readonly string[] = [];

/** Goes up by one after a log line that can change the GM's note on what a player added (`addsHeard`), or on coming back. */
export const useAddedVersion = (): number => useVersionOf('added');

/** Goes up by one after a log line about a request to switch characters (from any device), or on coming back. */
export const useSwitchesVersion = (): number => useVersionOf('switches');

/** The share-outs whose "+N XP" has been shown this visit (kept beside `useHeardShares`); null outside a campaign. */
export const useShownShares = (): Set<string> | null => useContext(Context)?.shownShares ?? null;

/** Who is signed in, inside a campaign's screens (null outside them): what the kept setting rules are keyed by. */
export const useLogUserId = (): string | null => useContext(Context)?.user.id ?? null;

/** Whether the person signed in is this campaign's GM (his view of a player too); false outside a campaign's screens. */
export const useReaderIsGm = (campaignId: string | null): boolean => useContext(Context)?.user.roles[campaignId ?? ''] === 'gm';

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
      <TabGuard><LogView db={log.db} user={log.user} campaignId={log.campaignId} onChanged={log.changed} /></TabGuard>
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
