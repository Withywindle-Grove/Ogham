// Statuses on screen (M5 step 9; docs/05 "Status symbols"; docs/06 "Status symbols", Components; ruled 2026-10-25,
// 2026-10-29 D27, 2026-10-30 WA3; S4-7: pop-ups over nested collapsibles). Each status is a symbol (its first letter
// in a circle) whose ring drains as its timer runs; stacks show a small number; a secret timer shows the symbol
// without the fill to players (they never get its time). Tap one for its name, level, source, rules text, time left
// and how it ends, with Step up / Step down for one with levels and Remove for whoever may (the GM, or the
// character's owner). + Status picks one of the setting's conditions (a pop-up with a search bar) or takes a typed
// name, with an optional timer in rounds, turns, hours or days; the GM can keep it secret (Hide time left). Every
// change happens at once and is logged, its Undo in the log; only a status that leaves (removed, ended) keeps a toast
// with Undo (page 92 part 2, table 92-T). Derived statuses (B25, Can't cast) stay as they are.
// From the M5 gate (B6, ruled 2026-11-01; mockup design/mockups/m5-gate/b6-statuses.html): the pop-up is wide (the
// whole screen on a phone) with the durations on one chip row (1 turn · 1 hour · Until rest · Until removed ·
// Other…), every status row shows its brief effect under its name, conditions sharing a pack `family` sit behind one
// row that opens the kinds, and a custom status (name, What it does, duration, Stacks) is kept in the campaign's
// homebrew as a condition, so it's offered next time.
import { useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { describeEntry, loadLogNames, loadTargetEnds } from '../core/events.ts';
import { loadCampaignHeading } from '../core/myCampaigns.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { whyNotUndone } from './undoWords.ts';
import { inUnit, toSeconds, type TimeUnits } from '../modules/expedition/clock.ts';
import { loadClockNow } from '../modules/expedition/lightPlay.ts';
import { campaignUnits, loadParty, type WentCharacter } from '../modules/expedition/play.ts';
import { anyCaps, capAsk, capAskTitle, capLine, capOn, capSource, castersFor, capsOfClass, runningUnder, runningWords, type CapAsk, type Caster } from '../modules/expedition/statusCaps.ts';
import {
  addStatus,
  askedLength,
  conditionLengthWords,
  conditionRows,
  conditionsOf,
  offeredConditions,
  customCondition,
  durationChoices,
  FIGURE_LABEL,
  lengthPlan,
  lengthSentence,
  lengthWords,
  loadClockEnds,
  loadActorNames,
  loadLastFigures,
  loadStatuses,
  loadStatusSecrets,
  loadStatusTruths,
  mayAddStatus,
  mayChangeStatus,
  readCondition,
  hideStatusPart,
  removeStatus,
  setStatusTime,
  showStatusPart,
  fromSecretCondition,
  shownName,
  statusEffect,
  statusesEndedWords,
  sourceWords,
  statusLabel,
  statusTime,
  stepStatus,
  symbolOf,
  timerOf,
  timerSeconds,
  timerUnits,
  type CharacterStatus,
  type Condition,
  type DurationChoice,
  type LengthFigures,
  type NewStatus,
  type StatusSecret,
  type StatusPart,
  type StatusTruth,
} from '../modules/expedition/statusPlay.ts';
import { playersSeeWords, withTruths } from '../modules/expedition/statusTruth.ts';
import { SecretPartsGroup } from './StatusSecretParts.tsx';
import { saveHomebrewEntry } from '../modules/library/homebrew.ts';
import { entryByRef, type ResolvedEntry } from '../modules/library/stack.ts';
import { BookPopUpScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ButtonRow, Chip, ListRow, RowList, StatusSymbol, Stepper, Switch, ToggleButton } from '../ui/parts.tsx';
import { StatusRing, StatusRingMark, StatusRingMore, StatusRingRow, type RingLayout } from '../ui/StatusRing.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { Icon } from '../ui/icons.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useSeesAsGm } from './playerView.ts';
import { registry } from './services.ts';
import { DOWN_RING, headStatusList, ringView } from './statusRings.ts';
import { searchDone } from '../ui/searchDone.ts';
import './Statuses.css';

/** The lines behind a status's ⓘ (#1133 C-66, C-69; Francis, 2026-12-19). */
export const STATUS_INFO_WORDS = {
  timeLeft: 'Only the GM changes the time left.',
  counts: "It counts toward its caster's limit.",
  closeIt: (name: string) => `Close this and nothing changes: ${name} does not go on.`,
} as const;

/** The Player screen's head shows every status up to this many; with more, some and "+N" (ps-5: "four in view"). */
export const HEAD_RINGS = 4;

/** Everything a screen needs to show statuses: those on now, the GM's secret timers, the clock, units and conditions. */
export interface StatusBook {
  campaignId: string;
  statuses: CharacterStatus[];
  secrets: ReadonlyMap<string, StatusSecret>;
  /**
   * KG-5: the truths of the statuses from secret conditions, by status id: the GM's device only (empty for a player
   * and the GM's view as the player). `statuses` already have them laid over (`withTruths`); the sheet's "What
   * players see" reads the parts from here. Left out: none.
   */
  truths?: ReadonlyMap<string, StatusTruth>;
  now: number;
  units: TimeUnits;
  conditions: Condition[];
  /** What + Status offers (pp-4): `conditions` less those an option switched off, which only a status already on looks up. */
  offered: Condition[];
  /**
   * pp-17: the characters in play whose class has an ability with a `cap`, each cap at their level ("Whose?", the count,
   * the sheet's line); read only when the setting has a cap at all. Absent: no cap counts.
   */
  casters?: Caster[];
  /** pp-17: the names of the campaign's characters and hirelings, for "on whom" (read with `casters`). */
  names?: ReadonlyMap<string, string>;
}

/**
 * pp-17: the casters and the names of the characters in play, when a class of the setting carries a `cap`. `stored`: the
 * party and the names from the campaign store (perf P3d, #738), read there instead.
 */
async function loadCasters(
  db: Db,
  campaignId: string,
  all: readonly ResolvedEntry[] | undefined,
  stored?: { party: WentCharacter[]; names: ReadonlyMap<string, string> },
): Promise<Pick<StatusBook, 'casters' | 'names'>> {
  if (!anyCaps(all)) return {};
  const [party, actors] = stored ? [stored.party, stored.names] : await Promise.all([loadParty(db, campaignId), loadActorNames(db, campaignId)]);
  // Unread, the caps count nothing on this device until the next read (the add still goes on, uncounted).
  if (!party) return {};
  // A ward may be on anyone the reader sees, a hireling too: their names from every actor read, the party's as a fallback.
  return {
    casters: party.flatMap((c) => {
      const caps = capsOfClass(entryByRef(all, 'class', c.classRef)?.data ?? null, c.level);
      return caps.length > 0 ? [{ id: c.ref.id, name: c.name, caps, level: c.level }] : [];
    }),
    names: new Map([...party.map((c) => [c.ref.id, c.name] as const), ...(actors ?? [])]),
  };
}

// Reads of one moment, shared (keep pack gaps, the request count gate). The GM's Scene draws two status books, the
// time strip's and the marching order's, and both read again with the same reload. Their reads leave in the same run
// of the screen's effects, but the strip's table pins (a database function) leave between them, and the connection
// never joins a read to one sent before a database function (readFetch.ts), so each read went twice. A read asked
// in the same run of effects as an equal one, before anything else has run, takes that one's answer: no write and
// no live update can come between them, so it is as fresh as its own would be. The next task asks afresh.
const sameMoment = new WeakMap<Db, Map<string, Promise<unknown>>>();

/** `load()` once for all asking with this key in the same moment (before the next microtask); a later ask reads again. */
export function readOnceThisMoment<T>(db: Db, key: string, load: () => Promise<T>): Promise<T> {
  let reads = sameMoment.get(db);
  if (!reads) {
    reads = new Map();
    sameMoment.set(db, reads);
  }
  const asked = reads.get(key) as Promise<T> | undefined;
  if (asked) return asked;
  const read = load();
  reads.set(key, read);
  const mine = reads;
  queueMicrotask(() => {
    if (mine.get(key) === read) mine.delete(key);
  });
  return read;
}

/**
 * The campaign's statuses as this person may see them (a player's device never gets secret timers). `stored`: a
 * player's own Scene on the campaign store (perf P3a) gives the statuses and the clock read there (null: its first
 * read is still out, so nothing is read yet), and the casters' party and names (perf P3d, #738); the GM's own Scene
 * gives the same from his Scene's slice, with the secret timers (ST3c, #1203); the campaign's
 * settings and setting rules stay outside the store (pa-9) and are read here as before.
 */
export function useStatusBook(
  db: Db,
  user: CurrentUser,
  campaignId: string,
  refresh: number,
  stored?: { statuses: CharacterStatus[]; scene: { clock: { seconds: number } | null }; party?: WentCharacter[]; names?: ReadonlyMap<string, string>; secrets?: Map<string, StatusSecret> } | null,
): { book: StatusBook | null | 'error'; reload: () => void } {
  const [book, setBook] = useState<StatusBook | null | 'error'>(null);
  const [version, setVersion] = useState(0);
  // The GM's view as the player reads no secret timers: it shows the player's statuses exactly (pg32-3).
  const gm = useSeesAsGm(user, campaignId);
  const storedStatuses = stored?.statuses;
  const storedNow = stored ? (stored.scene.clock?.seconds ?? 0) : undefined;
  const storeUnread = stored === null;
  const storedParty = stored?.party;
  const storedNames = stored?.names;
  // The GM's Scene's slice (ST3c, #1203) gives the secret timers too.
  const storedSecrets = stored?.secrets;
  const onStore = stored !== undefined;
  // On the store (review S2 of the device copy loop): the settings and setting rules, which stay outside it (pa-9), are
  // read beside the book, again with each value of the store as before, and the book is drawn from the last read of
  // them, so a change of the store's value (a tap shown at once) draws at once, not one round trip later. The GM's
  // truths (KG-5) are read here too, once per value of the store: the GM's Scene draws two status books on his Scene's
  // slice (ST3c, #1203), and both read them in this same moment (readOnceThisMoment), so one request serves both; read
  // in the book's own effect, which runs again when this read lands, each book's went out on its own.
  const [aside, setAside] = useState<{ settings: Awaited<ReturnType<typeof loadCampaignSettings>>; setting: CampaignSetting | null; truths: Map<string, StatusTruth> | null } | null>(null);
  useEffect(() => {
    if (!onStore || storeUnread) return;
    let current = true;
    void Promise.all([
      loadCampaignSettings(db, campaignId),
      loadCampaignSetting(db, user.id, campaignId),
      gm ? readOnceThisMoment(db, `truths:${campaignId}`, () => loadStatusTruths(db, campaignId)) : Promise.resolve(new Map<string, StatusTruth>()),
    ]).then(([settings, setting, truths]) => current && setAside({ settings, setting, truths }));
    return () => {
      current = false;
    };
  }, [db, user.id, campaignId, gm, refresh, version, onStore, storeUnread, storedStatuses, storedNow]);
  useEffect(() => {
    if (storeUnread || (onStore && !aside)) return;
    let current = true;
    void Promise.all([
      // Shared with the other status books reading in this same moment (readOnceThisMoment): one request each.
      storedStatuses ?? readOnceThisMoment(db, `statuses:${campaignId}`, () => loadStatuses(db, campaignId)),
      gm ? (storedSecrets ?? readOnceThisMoment(db, `secrets:${campaignId}`, () => loadStatusSecrets(db, campaignId))) : Promise.resolve(new Map<string, StatusSecret>()),
      storedNow ?? loadClockNow(db, campaignId),
      aside ? aside.settings : loadCampaignSettings(db, campaignId),
      aside ? aside.setting : loadCampaignSetting(db, user.id, campaignId),
      // KG-5: the GM's device reads the truth of a secret condition's statuses (the row holds what players read), so
      // every GM reader shows it; a player's, and the GM's view as the player, read none.
      aside ? aside.truths : gm ? readOnceThisMoment(db, `truths:${campaignId}`, () => loadStatusTruths(db, campaignId)) : Promise.resolve(new Map<string, StatusTruth>()),
    ]).then(async ([statuses, secrets, now, settings, setting, truths]) => {
      if (!current) return;
      if (!statuses || !secrets || !truths || now === null) return setBook('error');
      const caps = await loadCasters(db, campaignId, setting?.all, storedParty && storedNames ? { party: storedParty, names: storedNames } : undefined);
      if (!current) return;
      setBook({
        campaignId,
        // pp-16 (64-C3): a status whose time is up has no ring, never "ran out": the database ends it with the clock's
        // move, and a read caught in the middle of that move drops it here at once.
        statuses: withTruths(statuses, truths).filter((s) => timerOf(s, secrets, now)?.remaining !== 0),
        secrets,
        truths,
        now,
        units: campaignUnits(settings ?? null, setting?.rulesSets ?? []),
        conditions: conditionsOf(setting?.all ?? []),
        offered: offeredConditions(setting?.all ?? []),
        ...caps,
      });
    });
    return () => {
      current = false;
    };
  }, [db, user.id, campaignId, gm, refresh, version, storedStatuses, storedNow, storeUnread, storedParty, storedNames, storedSecrets, onStore, aside]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { book, reload };
}

/**
 * pp-16 (64-C3, 64-C6): one toast, with no Undo, when statuses of this character end on their own since this device's
 * last read, on the Player screen (the player's, and the GM's view of it), as the light's burnout toast did: "Reed-pollen
 * sneeze ended for Bram.", several in one move "3 statuses ended: …". The ring has gone with the read; a status that
 * left it is read once more, and only an end by the clock (not removed, stepped off, rested off or undone) toasts. The
 * first read only notes what is on; a read that fails keeps the last one. pp-17 (`replaced`, the player's view): an
 * effect ended by "Which ward ends?" toasts the same way ("Mist ward ended for Bram Underhollow.").
 */
export function useStatusEndToast(db: Db, book: StatusBook | null | 'error', character: { id: string; name: string }, options: { replaced?: boolean } = {}): void {
  const replaced = options.replaced === true;
  const show = useToast();
  const seen = useRef<{ id: string; on: Map<string, CharacterStatus> } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!book || book === 'error') return;
    const on = new Map(book.statuses.filter((s) => s.actorId === character.id).map((s) => [s.id, s]));
    const before = seen.current?.id === character.id ? seen.current.on : null;
    const mark = { id: character.id, on };
    seen.current = mark;
    if (!before) return;
    const gone = [...before.values()].filter((s) => !on.has(s.id));
    if (gone.length === 0) return;
    void loadClockEnds(db, gone.map((s) => s.id)).then((found) => {
      if (!alive.current || seen.current?.id !== mark.id) return;
      // Not read, or still on in the database (a read caught mid-move): looked at again after the next read.
      for (const s of gone) if (!found || found.on.has(s.id)) seen.current.on.set(s.id, s);
      // pp-17: a ward ended by "Which ward ends?" toasts the wearer's player too; the GM, who chose it, has the
      // choice's own toast, so their view leaves it out (one toast each).
      const ended = found ? gone.filter((s) => found.ended.has(s.id) || (replaced && found.replaced.has(s.id))) : [];
      if (ended.length > 0) show({ text: statusesEndedWords(ended.map(shownName), character.name) });
    });
    // Only a new read of the statuses looks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book]);
}

/** A status's symbol as this viewer sees it: the ring drains with its timer, unless the timer is hidden from them. */
export function OneStatusSymbol({ status, book, viewer }: { status: CharacterStatus; book: StatusBook; viewer: 'gm' | 'player' }) {
  const time = statusTime(status, book.secrets, book.now, book.units, viewer);
  const fill = time.shown?.fillPercent ?? null;
  return <StatusSymbol name={shownName(status)} symbol={symbolOf(status)} left={fill} of={fill === null ? undefined : 100} stacks={status.stacks} label={statusLabel(status, time)} />;
}

/**
 * The symbols of one character's statuses, read only (inside the marching order's character button): up to `limit`,
 * then "+N". Nothing when there are none.
 */
export function StatusMarks({ book, actorId, viewer, limit = 2 }: { book: StatusBook | null | 'error'; actorId: string; viewer: 'gm' | 'player'; limit?: number }) {
  if (!book || book === 'error') return null;
  const mine = book.statuses.filter((s) => s.actorId === actorId);
  if (mine.length === 0) return null;
  const more = mine.length - limit;
  return (
    <span className="status-marks">
      {mine.slice(0, limit).map((s) => (
        <OneStatusSymbol key={s.id} status={s} book={book} viewer={viewer} />
      ))}
      {more > 0 && <span className="status-marks__more" aria-label={`${more} more ${more === 1 ? 'status' : 'statuses'}`}>{`+${more}`}</span>}
    </span>
  );
}

/** "Weary ×2, Dazed": one character's statuses in words, for a screen reader's label (empty without any). */
export function statusWordsOf(book: StatusBook | null | 'error', actorId: string): string {
  if (!book || book === 'error') return '';
  return book.statuses
    .filter((s) => s.actorId === actorId)
    .map((s) => `${shownName(s)}${s.stacks > 1 ? ` ×${s.stacks}` : ''}`)
    .join(', ');
}

/** Who a status screen is about. */
export interface StatusCharacter {
  id: string;
  campaignId: string;
  name: string;
  ownerUserId: string | null;
}

/**
 * One character's statuses: each a tappable symbol (or, `list`, a row with its words), then + Status for whoever may.
 * The Player screen's header, the character overview.
 */
export function CharacterStatuses({
  db,
  user,
  book,
  character,
  onChanged,
  list = false,
  rings = false,
  inView,
  extra,
  onOpenLog,
  hp,
  crowded = 'bare',
  named = false,
}: {
  db: Db;
  user: CurrentUser;
  book: StatusBook | null | 'error';
  character: StatusCharacter;
  onChanged: () => void;
  list?: boolean;
  /**
   * The Player screen's Statuses row (plan m5b-creation-retest-3 F, R3-6): each status a Status ring under the heading
   * "Statuses"; with none (and no `extra`), neither the row nor its heading is drawn.
   */
  rings?: boolean;
  /**
   * The Player screen's head (dec-13 C2, ps-5; frames P1 and P2): with `rings`, the rings sit beside the portrait with
   * no heading. Up to four show; with more, this many show and "+N" opens every status. One or two read their name and
   * time in words beside the ring; three or more as `crowded` says.
   */
  inView?: number;
  /**
   * In the head, how three or more are drawn: `bare` (the ring alone, ps-5) or `tile` (the name and time left under
   * each ring, 64-C1, pp-16). The head's rings on their own row (one column) are tiles; beside the portrait (a tablet
   * held sideways, the 96 px head) they stay bare (Francis, 6 Dec, "C": the aligned top, ls-1, is kept). `big`: every
   * count is the 84 px ring alone (another character's summary, 97-P18).
   */
  crowded?: 'bare' | 'tile' | 'big';
  /**
   * In the head on a tablet and a PC (mpd-4; frames 89-D1, 89-D3): every count drawn `named`, the ring over its name,
   * never its time; the time stays in each ring's spoken name and on its tap. Over `crowded` and the one-or-two words.
   */
  named?: boolean;
  /** Rings drawn before the statuses in the row (the derived casting status); in the head, drawn in the given layout. */
  extra?: ReactNode | ((layout: RingLayout) => ReactNode);
  /** The sheet's log line opens the log (the Player screen's Log); without it the line has no chevron. */
  onOpenLog?: () => void;
  /**
   * In the head, the hit points shown and the rules' `death.at` (`downAtOf`): at or below it, "Down" leads the rings
   * (pss-7, psb-2), worked out each time by `headStatusList`. No tap until M6 builds the death panel (2026-11-28, B).
   */
  hp?: { current: number | null; downAt: number | null };
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // pp-17: "Which ward ends?", open while a capped effect waits on the caster's choice (nothing is added until then).
  const [asking, setAsking] = useState<{ ask: CapAsk; status: NewStatus } | null>(null);
  // The head's "+N" sheet: every status, each a tile that opens its own sheet (dec-13 C2).
  const [all, setAll] = useState(false);
  // The GM's time-left taps, one after another, so quick taps land in the order they were made.
  const timeTaps = useRef<Promise<unknown>>(Promise.resolve());
  const show = useToast();
  // A refusal or an error back while its button is on screen: the pop-up from that button (page 92 part 2, 92-8).
  const blocked = useBlockedSheet();
  // In the GM's view as the player, the player's statuses and words (pg32-3); his acts there still run as his.
  const viewer = useSeesAsGm(user, character.campaignId) ? 'gm' : 'player';
  const may = mayChangeStatus(user, character);
  // + Status is the GM's only (C1): a player asks aloud. Not in the GM's view as the player, as the player's (M3c).
  const mayAdd = viewer === 'gm' && mayAddStatus(user, character);

  const head = rings && inView !== undefined;
  // Down needs nothing from the statuses: while they load, or if they can't be read, the head still says it.
  const downNow = head && headStatusList([], hp?.current ?? null, hp?.downAt ?? null).length > 0;
  const downRing = (layout: RingLayout) => <StatusRing key="down" layout={layout} {...DOWN_RING} words="" label={DOWN_RING.name} />;
  if ((book === null || book === 'error') && downNow) {
    return (
      <div className="char-statuses char-statuses--head">
        <StatusRingRow>{downRing(named ? 'named' : 'beside')}</StatusRingRow>
      </div>
    );
  }
  if (book === null) return list ? <p className="auth__meta">Loading…</p> : null;
  if (book === 'error') return list ? <p className="auth__meta">Couldn't load the statuses. Check your connection and try again.</p> : null;
  const mine = book.statuses.filter((s) => s.actorId === character.id);
  const opened = mine.find((s) => s.id === open) ?? null;

  /**
   * Runs a status command. Sorted by page 92 part 2 (table 92-T): `words` is the toast with Undo (the same Undo as the
   * log) for a status that leaves the view (removed, ended by its last step); null for a change the screen shows (a
   * level, a time, an eye, a status added), which has no toast and its Undo in the log. A refusal is the pop-up from
   * the tapped `button` while it is on screen, else the error toast.
   */
  async function act<I, T, O>(command: Command<I, T, O>, input: I, words: string | null, button: Element | null = tappedButton()): Promise<boolean> {
    const result = await runCommand(registry, db, user, command, input);
    onChanged();
    if (!result.ok) {
      sayFailed(blocked.explain, show, result.message, button);
      return false;
    }
    if (words === null) return true;
    show({
      text: words,
      onUndo: async () => {
        // The row the command answers (#711; FX3-15, #941): Undo on one status leaves another's change of the same kind,
        // and a secret timer's time is undone on the GM's row, where its change is.
        const on = result.target;
        const notUndone = whyNotUndone(on ? await undoLatest(registry, db, user, character.campaignId, command.name, on) : { kind: 'nothing' });
        onChanged();
        if (notUndone) show({ text: notUndone, error: true });
      },
    });
    return true;
  }

  const sheets = (
    <>
      {blocked.sheet}
      {opened && (
        <StatusSheet
          status={opened}
          book={book}
          viewer={viewer}
          may={may}
          character={character}
          db={db}
          user={user}
          onOpenLog={
            onOpenLog
              ? () => {
                  setOpen(null);
                  onOpenLog();
                }
              : undefined
          }
          onClose={() => setOpen(null)}
          onStep={async (step) => {
            const last = step === -1 && (opened.level ?? 0) <= 0;
            // The last step down ends it (it leaves the view: toast with Undo); another level shows on the sheet (no toast).
            if (await act(stepStatus, { character, status: opened, step }, last ? `${shownName(opened)} ended on ${character.name}` : null)) {
              if (last) setOpen(null);
            }
          }}
          onRemove={async () => {
            if (await act(removeStatus, { character, status: opened }, viewer === 'gm' ? `Ended ${shownName(opened)} on ${character.name}` : `Removed ${shownName(opened)} from ${character.name}`)) setOpen(null);
          }}
          onSetTime={(secondsLeft) => {
            // The time left shows on the sheet (92-7): no toast. The tapped button is taken now, before the queue's wait.
            const button = tappedButton();
            const next = timeTaps.current.then(() => act(setStatusTime, { character, status: opened, secondsLeft }, null, button));
            timeTaps.current = next;
            return next;
          }}
          // An eye is an on/off control (92-6): no toast; the eye changes, a second tap undoes.
          onEye={(_truth, part, showing) => act(showing ? showStatusPart : hideStatusPart, { character, status: opened, part }, null)}
        />
      )}
      {asking && (
        <CapAskSheet
          ask={asking.ask}
          status={asking.status}
          wearer={character.name}
          book={book}
          viewer={viewer}
          onClose={() => setAsking(null)}
          onEnd={async (ending) => {
            const result = await runCommand(registry, db, user, addStatus, { target: { campaignId: character.campaignId, characters: [character], secret: asking.status.secret }, status: { ...asking.status, endStatus: ending.id } });
            onChanged();
            setAsking(null);
            // One toast, with no Undo: the caster has just chosen it (pp-17); the log's Undo takes both back.
            show(result.ok ? { text: statusesEndedWords([shownName(ending)], book.names?.get(ending.actorId) ?? 'someone') } : { text: result.message, error: true });
          }}
        />
      )}
      {adding && (
        <AddStatus
          book={book}
          gm={viewer === 'gm'}
          who={character.name}
          casters={book.casters}
          loadLast={(conditionId) => loadLastFigures(db, character.campaignId, conditionId, book.secrets)}
          onClose={() => setAdding(false)}
          onAdd={async (status) => {
            // A status the character has already, that neither stacks nor steps up, changes nothing: the pop-up from Add
            // says so and the sheet stays open (⚑ 3 of #1337's review, ruled "as recommended", 18 Dec).
            const button = tappedButton();
            const before = mine.find((s) => (status.condition ? s.conditionId === status.condition.id : s.conditionId === null && s.name.toLowerCase() === status.name.trim().toLowerCase()));
            if (before && !before.stacking && !before.levels) return blocked.explain(`${character.name} has ${status.condition?.name ?? status.name.trim()} already`, '', button);
            // pp-17: at the cap, before anything changes, the caster is asked which running effect ends.
            const ask = capAsk(book.statuses, book.casters, { casterId: status.caster, conditionId: status.condition?.id, wearerId: character.id });
            if (ask) {
              setAdding(false);
              setAsking({ ask, status });
              return;
            }
            // The status shows in the list as the sheet shuts (92-7): no toast; Undo in the log.
            if (await act(addStatus, { target: { campaignId: character.campaignId, characters: [character], secret: status.secret }, status }, null, button)) setAdding(false);
          }}
          onCustom={async (custom) => {
            // Kept in the campaign's homebrew as a condition (offered next time), then given like one.
            const data = customCondition(book.conditions, custom.name, custom.does, custom.stacks);
            const button = tappedButton();
            const saved = await saveCustomStatus(db, user, character.campaignId, data);
            if (!saved.ok) return sayFailed(blocked.explain, show, saved.message, button);
            const condition = readCondition(saved.value, data);
            if (!condition) return sayFailed(blocked.explain, show, "Couldn't keep that status. Try again.", button);
            const status: NewStatus = { name: condition.name, condition, timer: custom.timer, secret: custom.secret, note: custom.does.trim() || null, untilRest: custom.untilRest };
            if (await act(addStatus, { target: { campaignId: character.campaignId, characters: [character], secret: status.secret }, status }, null, button)) setAdding(false);
          }}
        />
      )}
    </>
  );

  const addButton = mayAdd && (
    <button type="button" className="button-secondary button-secondary--small char-statuses__add" onClick={() => setAdding(true)} aria-label={`Add a status to ${character.name}`}>
      + Status
    </button>
  );

  const ringOf = (s: CharacterStatus, layout: RingLayout, onOpen = () => setOpen(s.id)) => {
    const view = ringView(s, book, viewer);
    return (
      <StatusRing
        key={s.id}
        layout={layout}
        name={view.name}
        icon={view.icon}
        tone={view.tone}
        fraction={view.fraction}
        endless={view.endless}
        words={view.words}
        label={`${statusLabel(s, statusTime(s, book.secrets, book.now, book.units, viewer))}. Details`}
        onOpen={onOpen}
      />
    );
  };
  const extraOf = (layout: RingLayout) => (typeof extra === 'function' ? extra(layout) : extra);

  if (head) {
    // The Player screen's head (dec-13 C2, ps-5; frames P1 and P2): the rings beside the portrait, no heading. Up to
    // four in view; with more, `inView` of them and "+N", which opens every status. The derived casting status leads,
    // so it is always in view (and stays out of the "+N" sheet, which would otherwise open a sheet over a sheet).
    // Down (pss-7, psb-2) leads before it, as one of the rings in view and in the count, and stays out of the sheet
    // the same way (it has no tap of its own until M6).
    const listed = headStatusList(mine, hp?.current ?? null, hp?.downAt ?? null);
    const down = listed[0]?.kind === 'down';
    const others = listed.flatMap((r) => (r.kind === 'status' ? [r.status] : []));
    const leading = (down ? 1 : 0) + (extra ? 1 : 0);
    const count = others.length + leading;
    if (count === 0 && !addButton) return null;
    const shown = count <= HEAD_RINGS ? count : Math.min(inView, count);
    // One or two: the name and time in words beside the ring (P2); three or more: the ring alone (P1), or on their own
    // row the tile, its name and time left under each ring (64-C1, approved 2026-12-05; story 85 of the loop).
    // On a tablet and a PC every count is `named` (mpd-4).
    const layout: RingLayout = named ? 'named' : crowded === 'big' ? 'big' : count <= 2 ? 'beside' : crowded;
    return (
      <div className="char-statuses char-statuses--head">
        {count > 0 && (
          <StatusRingRow>
            {down && downRing(layout)}
            {extraOf(layout)}
            {others.slice(0, Math.max(0, shown - leading)).map((s) => ringOf(s, layout))}
            {count > shown && <StatusRingMore count={count - shown} onOpen={() => setAll(true)} />}
          </StatusRingRow>
        )}
        {addButton}
        {all && (
          <Dialog label="Statuses" onClose={() => setAll(false)}>
            <StatusRingRow>
              {mine.map((s) =>
                ringOf(s, 'tile', () => {
                  setAll(false);
                  setOpen(s.id);
                }),
              )}
            </StatusRingRow>
          </Dialog>
        )}
        {sheets}
      </div>
    );
  }

  if (rings) {
    // Encumbrance is not a status (R3-6): the Pack's load bar tracks it, so nothing here adds one.
    const any = mine.length > 0 || Boolean(extra);
    if (!any && !addButton) return null;
    return (
      <section className="char-statuses char-statuses--rings" aria-labelledby={any ? `statuses-${character.id}` : undefined}>
        {any && (
          <>
            <h2 id={`statuses-${character.id}`} className="play-block__title">
              Statuses
            </h2>
            <StatusRingRow>
              {extraOf('tile')}
              {mine.map((s) => ringOf(s, 'tile'))}
            </StatusRingRow>
          </>
        )}
        {addButton}
        {sheets}
      </section>
    );
  }

  return (
    <div className={list ? 'char-statuses char-statuses--list' : 'char-statuses'}>
      {list && mine.length === 0 && <p className="overview__words">No statuses</p>}
      {list ? (
        <ul className="char-statuses__rows">
          {mine.map((s) => {
            const time = statusTime(s, book.secrets, book.now, book.units, viewer);
            const effect = statusEffect(s, book.conditions);
            return (
              <li key={s.id}>
                <button type="button" className="char-statuses__row" onClick={() => setOpen(s.id)} aria-label={`${statusLabel(s, time)}${effect ? `. ${effect}` : ''}. Details`}>
                  <OneStatusSymbol status={s} book={book} viewer={viewer} />
                  <span className="char-statuses__words">
                    <span>{`${shownName(s)}${s.stacks > 1 ? ` ×${s.stacks}` : ''}`}</span>
                    {/* B6: the brief effect under the name, for the GM and the player. */}
                    {effect && <span className="char-statuses__effect">{effect}</span>}
                    {/* KG-4 (P-3): a secret condition's secret length has no time words for a player. */}
                    {(time.words ?? time.ends) && <span className="auth__meta">{time.words ?? time.ends}</span>}
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        mine.map((s) => (
          <button key={s.id} type="button" className="char-statuses__symbol" onClick={() => setOpen(s.id)} aria-label={`${statusLabel(s, statusTime(s, book.secrets, book.now, book.units, viewer))}. Details`}>
            <OneStatusSymbol status={s} book={book} viewer={viewer} />
          </button>
        ))
      )}
      {addButton}
      {sheets}
    </div>
  );
}

/** Who put a status on and its newest log line, from its own history (null while loading or when it can't be read). */
function useStatusLog(db: Db, user: CurrentUser, campaignId: string, status: CharacterStatus): { setBy: string | null; line: string | null } | null {
  const [log, setLog] = useState<{ setBy: string | null; line: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([loadTargetEnds(db, campaignId, 'character_statuses', status.id), loadLogNames(db, campaignId, user.id)]).then(([ends, names]) => {
      if (!live || !ends) return;
      const first = ends.first.main.actorUserId;
      const setBy = !first ? null : first === user.id ? 'You' : (names.people.get(first) ?? null);
      setLog({ setBy, line: describeEntry(ends.newest, names, registry) });
    });
    return () => {
      live = false;
    };
  }, [db, user.id, campaignId, status.id, status.version]);
  return log;
}

/**
 * A status tapped (plan m5b-creation-retest-3 F, R3-6; mockup players/02): the big ring, "<n> of <m> <units> left",
 * how it ends, what it does, Source, Set by (none on a player's sheet of a secret condition's status, frame 83-2), its log line (a chevron to the log where the screen has one), then the
 * one action: Step up / Step down for one with levels; Remove for the character's player; End it now for the GM. A
 * GM-only change is named in a line, not offered. The GM's sheet adds the time-left stepper for a timed status
 * (`TimeLeftStepper`, status.setTime; follow-up to the rings).
 */
function StatusSheet({
  status,
  book,
  viewer,
  may,
  character,
  db,
  user,
  onOpenLog,
  onClose,
  onStep,
  onRemove,
  onSetTime,
  onEye,
}: {
  status: CharacterStatus;
  book: StatusBook;
  viewer: 'gm' | 'player';
  may: boolean;
  character: StatusCharacter;
  db: Db;
  user: CurrentUser;
  onOpenLog?: () => void;
  onClose: () => void;
  onStep: (step: 1 | -1) => void;
  onRemove: () => void;
  /** The GM's stepper: the new time left in seconds and in words; true when it went through. */
  onSetTime?: (secondsLeft: number, words: string) => Promise<boolean>;
  /** KG-5: the GM shows or hides one secret part (status.show, status.hide); true when it went through. */
  onEye?: (truth: StatusTruth, part: StatusPart, showing: boolean) => Promise<boolean>;
}) {
  const time = statusTime(status, book.secrets, book.now, book.units, viewer);
  // KG-5 (P-5): the truth of a status from a secret condition, on the GM's own device only.
  const truth = viewer === 'gm' ? book.truths?.get(status.id) : undefined;
  // Frame 83-3: while the pack keeps its length secret, the group's row says so; the head gives the time alone.
  // KG-5: a secret condition's secret length says it is the GM's on its eye row, so the count leaves the mark out.
  const view = ringView(status, book, viewer, { hiddenNote: !truth?.parts.includes('duration') });
  const count = view.count;
  const rules = statusEffect(status, book.conditions);
  const levels = status.levels;
  const at = status.level ?? 0;
  const log = useStatusLog(db, user, character.campaignId, status);
  const timed = time.words !== null;
  // pp-16 (64-C2): how its length was worked out, where it was; a condition's words for its length; how it ends. KG-4
  // (P-3): none for a player when a secret condition keeps its length secret.
  const lengthLine = lengthWords(status, book.secrets, book.units, viewer, book.conditions) ?? (timed ? null : conditionLengthWords(status, book.conditions, book.units)) ?? time.ends;
  const bookLines = useContext(BookPopUpScope);
  const cap = capLine(status, book.statuses, book.casters, book.names, character.id);
  // Frame 83-2 (Francis, sitting C, 2026-12-12): a player's sheet of a secret condition's status gives its Source as
  // "The GM", then the log line, with no Set by row; read from the row alone, so the player's device learns nothing new.
  const secretToPlayer = viewer === 'player' && fromSecretCondition(status);
  const source = secretToPlayer ? 'The GM' : (capSource(status, book.casters) ?? sourceWords(status));
  const setBy = secretToPlayer ? null : (log?.setBy ?? null);
  const timeInfo = viewer === 'player' && timed && !bookLines;
  const remove = (
    <button type="button" className="button-secondary" onClick={onRemove}>
      <Icon name="cancel" size={20} />
      {viewer === 'gm' ? 'End it now' : 'Remove'}
    </button>
  );
  return (
    // The status's word as the title; whose it is on the first line (Design on #553, 2026-11-07).
    <Dialog label={shownName(status)} onClose={onClose}>
      <div className="status-sheet">
        <div className="status-sheet__head">
          <StatusRingMark name={view.name} icon={view.icon} tone={view.tone} fraction={view.fraction} endless={view.endless} secret={view.secret} big />
          <div>
            <p className="status-sheet__line">{character.name}</p>
            {/* #1133 C-66 (Francis, 2026-12-19): who changes the time left, behind an ⓘ beside the time (a player's
                sheet, outside the book's pop-ups, where voice rule 16 leaves it out). */}
            {count && (
              <p className="status-sheet__line status-sheet__count">
                {count}
                {timeInfo && (
                  <>
                    {' '}
                    <InfoWords title="Time left" words={STATUS_INFO_WORDS.timeLeft} />
                  </>
                )}
              </p>
            )}
            {/* pp-17 (64-D2): a capped effect says how many of its caster's run, and on whom. */}
            {cap && <p className="status-sheet__line">{cap}</p>}
            {levels && <p className="status-sheet__line">{`${status.name}, level ${at + 1} of ${levels.length}`}</p>}
            {status.stacks > 1 && <p className="status-sheet__line">{`${status.stacks} stacks`}</p>}
            {lengthLine && <p className="auth__meta">{lengthLine}</p>}
          </div>
        </div>
        {/* KG-4: a level whose name is kept from players is left out of the list; the count above stays. */}
        {levels?.some((l) => l.name) && (
          <ol className="status-sheet__levels" aria-label="Levels, in order">
            {levels.map((l, i) =>
              l.name ? (
                <li key={l.id} aria-current={i === at ? 'step' : undefined} className={i === at ? 'status-sheet__level status-sheet__level--now' : 'status-sheet__level'}>
                  {i === at ? `${l.name} (now)` : l.name}
                </li>
              ) : null,
            )}
          </ol>
        )}
        {rules && <p className="status-sheet__rules">{rules}</p>}
        {status.note && status.note !== rules && <p className="status-sheet__rules">{status.note}</p>}
        {truth && onEye && (
          <SecretPartsGroup
            truth={truth}
            lengthWords={(timed ? statusTime(status, book.secrets, book.now, book.units, viewer, { hiddenNote: false }).words : null) ?? conditionLengthWords(status, book.conditions, book.units) ?? time.ends}
            onEye={(part, showing) => onEye(truth, part, showing)}
          />
        )}
        {bookLines ? (
          // In the book's pop-ups (tfb-1; page M2, frame M2k): "Source" and "Set by" as the book's labelled lines, the
          // log line a row that leads to the log; no line on who changes the time left (voice rule 16, tfw-2; his fix
          // of 2026-11-19).
          <>
            <p className="book-line">
              <span className="book-label">Source</span> {source}
            </p>
            {setBy && (
              <p className="book-line">
                <span className="book-label">Set by</span> {setBy}
              </p>
            )}
            {log?.line && <RowList label="About this status">{onOpenLog ? <ListRow title={log.line} onOpen={onOpenLog} openLabel={`Log: ${log.line}. Open the log`} /> : <ListRow title={log.line} />}</RowList>}
          </>
        ) : (
          <>
            <RowList label="About this status">
              <ListRow label title="Source" sub={source} />
              {setBy && <ListRow label title="Set by" sub={setBy} />}
              {log?.line && (onOpenLog ? <ListRow label title="Log" sub={log.line} onOpen={onOpenLog} openLabel={`Log: ${log.line}. Open the log`} /> : <ListRow label title="Log" sub={log.line} />)}
            </RowList>
            {!count && timeInfo && <InfoWords title="Time left" words={STATUS_INFO_WORDS.timeLeft} end />}
          </>
        )}
        {viewer === 'gm' && may && onSetTime && <TimeLeftStepper status={status} book={book} onSetTime={onSetTime} />}
        <div className="dialog__actions status-sheet__actions">
          {/* #1133 C-24 (Francis, 2026-12-19): plus, minus and the cross at the left of the words. With levels, the three
              are one button group (la-4; #1133 rule 3), one height and one width, as the list too (`evenRows`); alone, End
              it now (or Remove) keeps its own width at the foot's right (ft-1). */}
          {may && levels && (
            <ButtonGroup evenRows>
              <button type="button" className="button-secondary" onClick={() => onStep(1)}>
                <Icon name="plus" size={20} />
                Step up
              </button>
              <button type="button" className="button-secondary" onClick={() => onStep(-1)}>
                <Icon name="minus" size={20} />
                {at <= 0 ? 'Step down (ends it)' : 'Step down'}
              </button>
              {remove}
            </ButtonGroup>
          )}
          {may && !levels && remove}
        </div>
      </div>
    </Dialog>
  );
}

/** The most the time-left stepper goes to, in the status's own unit. */
const TIME_LEFT_MAX = 999;

/**
 * The GM's time-left stepper (follow-up to the status rings; plan m5b-creation-retest-3 F): − N + in the status's own
 * unit ("turns left"), each tap at once, no toast (the time shows; Undo in the log; 92-7). Shown only for a timer the GM can read in a unit the clock
 * has (a secret one too: it stays in the GM's table). A tap at 1 or at the top stays tappable and says why: ending it
 * is End it now.
 */
function TimeLeftStepper({ status, book, onSetTime }: { status: CharacterStatus; book: StatusBook; onSetTime: (secondsLeft: number, words: string) => Promise<boolean> }) {
  const timer = timerOf(status, book.secrets, book.now);
  const left = timer && timer.remaining !== null ? inUnit(timer.remaining, timer.unit, book.units) : null;
  const live = left?.value ?? null;
  // The number tapped to, shown while the book still holds the time it was tapped from (or until the step fails).
  const [pending, setPending] = useState<{ from: number; to: number } | null>(null);
  const [limit, setLimit] = useState<'min' | 'max' | null>(null);
  if (!left || live === null) return null;
  const unitWord = (n: number) => `${left.unit}${n === 1 ? '' : 's'}`;
  const value = pending && pending.from === live ? pending.to : live;
  const change = (to: number) => {
    setLimit(null);
    const seconds = toSeconds({ value: to, unit: left.unit }, book.units);
    if (seconds === null || seconds < 1) return;
    setPending({ from: live, to });
    void onSetTime(seconds, `${to} ${unitWord(to)} left`).then((done) => {
      if (!done) setPending(null);
    });
  };
  return (
    <div className="status-sheet__time">
      <p className="status-sheet__time-label" aria-hidden="true">
        Time left
      </p>
      <div className="status-sheet__time-row">
        <Stepper label={`${left.unit}s left`} value={value} min={1} max={TIME_LEFT_MAX} onChange={change} onLimit={setLimit} />
        <span aria-hidden="true">{unitWord(value)}</span>
      </div>
      {limit && (
        <p className="auth__meta" role="status">
          {limit === 'min' ? `It can't go under 1 ${left.unit}. To end it now, tap End it now.` : `The stepper stops at ${TIME_LEFT_MAX} ${left.unit}s.`}
        </p>
      )}
    </div>
  );
}

const UNIT_LABEL: Record<string, string> = { round: 'Rounds', turn: 'Turns', hour: 'Hours', day: 'Days' };

/** Saves a custom status into the campaign's homebrew as a condition (the GM's; logged as homebrew.save). */
async function saveCustomStatus(db: Db, user: CurrentUser, campaignId: string, data: Record<string, unknown>) {
  const campaignName = (await loadCampaignHeading(db, campaignId))?.name.trim() || 'Campaign';
  const saved = await runCommand(registry, db, user, saveHomebrewEntry, { campaignId, campaignName, kind: 'condition', data });
  if (saved.ok) forgetCampaignSetting(campaignId);
  return saved.ok ? { ok: true as const, value: saved.value } : { ok: false as const, message: saved.message };
}

/** What the custom status's form gives: a name, what it does, Stacks, and how long. */
export interface CustomStatus {
  name: string;
  does: string;
  stacks: boolean;
  timer: { seconds: number; unit: string } | null;
  untilRest: boolean;
  secret: boolean;
}

/** "Dazed → Reeling → Out cold · 3 levels", "stacks", "3 rounds": what a condition's row says beside its name. */
function conditionMeta(c: Condition): string {
  if (c.levels) return `${c.levels.map((l) => l.name).join(' → ')}, ${c.levels.length} levels`;
  return [c.stacks ? 'stacks' : '', c.defaultRounds ? `${c.defaultRounds} ${c.defaultRounds === 1 ? 'round' : 'rounds'}` : ''].filter(Boolean).join(', ');
}

/** The letter in a circle for a row of the pop-up (no timer yet; the screen reader hears the row's words instead). */
const RowSymbol = ({ name }: { name: string }) => (
  <span className="add-status__symbol" aria-hidden="true">
    <StatusSymbol name={name} symbol={(name.trim().charAt(0) || '•').toUpperCase()} />
  </span>
);

/** The most a level the ask takes goes to (the formula reader's own top). */
const LEVEL_MAX = 99;

/**
 * + Status's ask for a condition's length (pp-16; frame 64-C4, approved 2026-12-05): "<Condition> on <who>", how the
 * length is worked out, a figure stepper for each figure its formula uses ("Caster's level", "Spell's level"),
 * filled from the last answer for that condition (else 1; the caster's level from the caster picked in "Whose?",
 * #631 ⚑2 ruled A), then, while the length still has dice, a stepper for the
 * roll ("Roll 1d6"; no frame, approved from a picture at sitting C, pp-27); the length it gives, with "Last time";
 * Back, and Add <condition> (the one accent).
 */
function LengthAsk({
  condition,
  last,
  casterLevel,
  units,
  who,
  busy,
  onBack,
  onAdd,
}: {
  condition: Condition;
  last: LengthFigures | null;
  /** The level of the caster picked in "Whose?": "Caster's level" starts there, not at the last answer. */
  casterLevel?: number | undefined;
  units: TimeUnits;
  who: string;
  busy: boolean;
  onBack: () => void;
  onAdd: (timer: { seconds: number; unit: string }, figures: LengthFigures) => void;
}) {
  const needs = lengthPlan(condition, units);
  const figureNames = needs.kind === 'ask' ? needs.figures : [];
  const [answers, setAnswers] = useState<LengthFigures>(() =>
    Object.fromEntries(figureNames.map((f) => [f, f === 'level' && casterLevel !== undefined ? Math.min(LEVEL_MAX, Math.max(1, casterLevel)) : (last?.[f] ?? 1)])),
  );
  const [roll, setRoll] = useState(1);
  const [limit, setLimit] = useState<string | null>(null);
  const before = askedLength(condition, units, answers);
  const worked = before.dice ? askedLength(condition, units, { ...answers, roll }) : before;
  const span = worked.timer ? inUnit(worked.timer.seconds, worked.timer.unit, units) : null;
  const lastWords = last && figureNames.every((f) => last[f] !== undefined) ? ` Last time: ${figureNames.map((f) => (figureNames.length > 1 ? `${FIGURE_LABEL[f].toLowerCase()} ${last[f]}` : String(last[f]))).join(', ')}.` : '';
  const sentence = lengthSentence(condition.duration, units);
  const add = () => {
    if (!worked.timer) return setLimit(figureNames.length > 0 ? 'That gives no time at all. Step the figure up.' : "That length can't be worked out. Go back and pick How long instead.");
    onAdd(worked.timer, worked.figures);
  };
  return (
    <div className="add-status add-status--ask">
      <h3 className="add-status__title">{`${condition.name} on ${who}`}</h3>
      {sentence && <p>{sentence}</p>}
      {figureNames.map((f) => (
        <div key={f} className="add-status__figure">
          <span className="label" aria-hidden="true">
            {FIGURE_LABEL[f]}
          </span>
          <Stepper
            label={FIGURE_LABEL[f]}
            value={answers[f] ?? 1}
            min={1}
            max={LEVEL_MAX}
            onChange={(value) => {
              setLimit(null);
              setAnswers((a) => ({ ...a, [f]: value }));
            }}
            onLimit={(side) => setLimit(side === 'min' ? `${FIGURE_LABEL[f]} starts at 1.` : `${FIGURE_LABEL[f]} stops at ${LEVEL_MAX}.`)}
          />
        </div>
      ))}
      {before.dice && (
        <div className="add-status__figure">
          <span className="label" aria-hidden="true">{`Roll ${before.dice}`}</span>
          <Stepper
            label={`Roll ${before.dice}`}
            value={roll}
            min={1}
            max={TIME_LEFT_MAX}
            onChange={(value) => {
              setLimit(null);
              setRoll(value);
            }}
            onLimit={(side) => setLimit(side === 'min' ? 'The roll starts at 1.' : `The roll stops at ${TIME_LEFT_MAX}.`)}
          />
        </div>
      )}
      <p className="auth__meta" role="status">
        {span ? `${span.value} ${span.unit}${span.value === 1 ? '' : 's'}.${lastWords}` : `No time at that figure.${lastWords}`}
      </p>
      {limit && (
        <p className="auth__meta" role="alert">
          {limit}
        </p>
      )}
      <div className="dialog__actions">
        {/* #1133 C-25 (Francis, 2026-12-19): the back arrow and the plus at the left of the words. */}
        {/* One button group (la-4; #1133 rule 3): one height, one width, as the list too (`evenRows`). */}
        <ButtonGroup evenRows>
          <button type="button" className="button-secondary" onClick={onBack}>
            <Icon name="back" size={20} />
            Back
          </button>
          <button type="button" className="button-primary" onClick={add}>
            <Icon name="plus" size={20} />
            {busy ? 'Saving…' : `Add ${condition.name}`}
          </button>
        </ButtonGroup>
      </div>
    </div>
  );
}

/**
 * + Status (M5 gate B6; a wide pop-up, the whole screen on a phone): How long on one chip row, then the setting's
 * conditions, each with its brief effect and Add; a family row opens its kinds; + Custom status… gives a name, What
 * it does, how long and Stacks. The search field never takes focus by itself (A4). A condition's own default rounds
 * win over the chips. For the GM, Hide time left when it has a timer.
 */
function AddStatus({
  book,
  gm,
  who,
  casters,
  onClose,
  onAdd,
  onCustom,
  loadLast,
}: {
  book: StatusBook;
  gm: boolean;
  who: string;
  /** pp-17: the characters with a capped ability; a condition one of them caps asks "Whose?" first. */
  casters?: readonly Caster[];
  onClose: () => void;
  onAdd: (status: NewStatus) => Promise<void> | void;
  onCustom: (custom: CustomStatus) => Promise<void> | void;
  /** pp-16: the last figures given for a condition in the campaign, to fill the ask (Assumption 6); null for none. */
  loadLast: (conditionId: string) => Promise<LengthFigures | null>;
}) {
  const [view, setView] = useState<
    | { kind: 'list' }
    | { kind: 'family'; name: string }
    | { kind: 'custom' }
    | { kind: 'whose'; condition: Condition; casters: Caster[]; from: 'list' | string }
    | { kind: 'ask'; condition: Condition; last: LengthFigures | null; caster: string | null; casterLevel?: number | undefined }
  >({ kind: 'list' });
  const [typed, setTyped] = useState('');
  const [duration, setDuration] = useState<DurationChoice>('removed');
  const units = timerUnits(book.units);
  const [unit, setUnit] = useState<string>(units[0] ?? 'turn');
  const [amount, setAmount] = useState('');
  const [secret, setSecret] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // One add at a time: a second tap while the first is saving does nothing (it would stack twice).
  const [busy, setBusy] = useState(false);
  async function once(run: () => Promise<void> | void) {
    if (busy) return;
    setBusy(true);
    try {
      await run();
    } finally {
      setBusy(false);
    }
  }
  const [customName, setCustomName] = useState('');
  const [does, setDoes] = useState('');
  const [stacks, setStacks] = useState(false);
  const rows = useMemo(() => conditionRows(book.offered, typed), [book.offered, typed]);
  const choices = durationChoices(book.units);
  const timed = duration === 'turn' || duration === 'hour' || duration === 'other';

  /** The chosen length: a timer, until rest, or none; a problem in words when Other… can't be read. */
  function chosenTime(condition: Condition | null): { timer: { seconds: number; unit: string } | null; untilRest: boolean } | string {
    if (condition?.defaultRounds && units.includes('round')) {
      const seconds = timerSeconds(condition.defaultRounds, 'round', book.units);
      if (seconds) return { timer: { seconds, unit: 'round' }, untilRest: false };
    }
    if (duration === 'removed') return { timer: null, untilRest: false };
    if (duration === 'rest') return { timer: null, untilRest: true };
    const [value, inUnit] = duration === 'other' ? [Number(amount), unit] : [1, duration];
    const seconds = duration !== 'other' || /^\d+$/.test(amount.trim()) ? timerSeconds(value, inUnit, book.units) : null;
    if (seconds === null) return `How many ${UNIT_LABEL[inUnit]?.toLowerCase() ?? inUnit}? A whole number from 1 to 9999.`;
    return { timer: { seconds, unit: inUnit }, untilRest: false };
  }

  /** A timer kept from players: the GM's Hide time left, or the condition's own `durationHidden` (pp-16). */
  const keptSecret = (condition: Condition | null, timer: unknown) => gm && (secret || condition?.durationHidden === true) && timer !== null;

  /**
   * pp-17: a condition a character's ability caps asks "Whose?" first (`caster` undefined); then, with the caster (or
   * null for a condition no ability caps), its length as pp-16 reads it.
   */
  function add(condition: Condition, caster?: string | null) {
    if (caster === undefined) {
      const whose = castersFor(casters, condition.id);
      if (whose.length > 0) {
        setProblem(null);
        setView({ kind: 'whose', condition, casters: whose, from: view.kind === 'family' ? view.name : 'list' });
        return;
      }
    }
    const by = caster ?? null;
    // pp-16: the condition's own length first (outside a fight); a formula with a level, or a roll, is asked.
    const plan = lengthPlan(condition, book.units);
    if (plan.kind === 'ask') {
      const casterLevel = by ? casters?.find((c) => c.id === by)?.level : undefined;
      void once(async () => setView({ kind: 'ask', condition, last: await loadLast(condition.id), caster: by, casterLevel }));
      return;
    }
    const time = plan.kind === 'set' ? plan : chosenTime(condition);
    if (typeof time === 'string') return setProblem(time);
    void once(() => onAdd({ name: condition.name, condition, timer: time.timer, untilRest: time.untilRest, secret: keptSecret(condition, time.timer), caster: by }));
  }

  function addCustom(event: FormEvent) {
    event.preventDefault();
    const name = customName.trim();
    if (!name) return setProblem('Give the status a name.');
    if (name.length > 80) return setProblem('Keep the name to 80 characters.');
    const known = book.offered.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (known) return setProblem(`${known.name} is in the list already: add it from there.`);
    const time = chosenTime(null);
    if (typeof time === 'string') return setProblem(time);
    void once(() => onCustom({ name, does: does.trim(), stacks, timer: time.timer, untilRest: time.untilRest, secret: gm && secret && time.timer !== null }));
  }

  const howLong = (
    <div className="add-status__how-long">
      <span className="label" id="add-status-how-long">
        How long
      </span>
      {/* One row, never wrapping: it scrolls sideways on a phone. */}
      <div className="add-status__durations" role="group" aria-labelledby="add-status-how-long">
        {choices.map((c) => (
          <Chip
            key={c.value}
            pressed={duration === c.value}
            onClick={() => {
              setDuration(c.value);
              setProblem(null);
            }}
          >
            {c.label}
          </Chip>
        ))}
      </div>
      {duration === 'other' && (
        <>
          <ButtonRow
            label="Timer"
            options={units.map((u) => ({ value: u, label: UNIT_LABEL[u] ?? u }))}
            value={unit}
            onChange={(value) => {
              setUnit(value);
              setProblem(null);
            }}
          />
          <label className="field">
            <span className="label">{`How many ${UNIT_LABEL[unit]?.toLowerCase() ?? unit}`}</span>
            <input className="field__input field__input--short" inputMode="numeric" value={amount} maxLength={4} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} />
          </label>
        </>
      )}
      {gm && timed && <Switch label="Hide time left from players" on={secret} onChange={setSecret} />}
    </div>
  );

  const errorLine = problem && (
    <p className="form-error" role="alert">
      {problem}
    </p>
  );

  // + Status is the GM's (C1); the line is never drawn in the GM's view as the player, which has no + Status.
  const seenBy = (c: Condition) => (gm ? playersSeeWords(c) : null);
  const conditionRow = (c: Condition) => {
    const meta = conditionMeta(c);
    return (
      <li key={c.id} className="add-status__row">
        <RowSymbol name={c.name} />
        <span className="add-status__words">
          <span className="add-status__row-name">{c.levels ? meta : meta ? `${c.name}, ${meta}` : c.name}</span>
          {c.note && <span className="add-status__effect">{c.note}</span>}
          {/* KG-5 (P-4; frame 83-1): a secret condition says what players will read, with the closed eye. */}
          {seenBy(c) && (
            <span className="add-status__effect add-status__players-see">
              <Icon name="eye-shut" size={16} />
              {seenBy(c)}
            </span>
          )}
        </span>
        <button type="button" className="button-secondary add-status__add" aria-label={`Add ${c.name}`} onClick={() => add(c)}>
          Add
        </button>
      </li>
    );
  };

  const back = (title: string, meta?: string) => (
    <div className="add-status__back">
      <button
        type="button"
        className="dialog__back"
        aria-label="Back to the list"
        onClick={() => {
          setView({ kind: 'list' });
          setProblem(null);
        }}
      >
        <span aria-hidden="true">‹</span>
      </button>
      <h3 className="add-status__title">{title}</h3>
      {meta && <span className="auth__meta">{meta}</span>}
    </div>
  );

  const close = (
    <div className="dialog__actions">
      <button type="button" className="button-secondary button-secondary--small" onClick={onClose}>
        <Icon name="cancel" size={20} />
        Cancel
      </button>
    </div>
  );

  if (view.kind === 'ask') {
    const asked = view.condition;
    return (
      <Dialog label={`Add a status to ${who}`} onClose={onClose} wide>
        <LengthAsk
          condition={asked}
          last={view.last}
          casterLevel={view.casterLevel}
          units={book.units}
          who={who}
          busy={busy}
          onBack={() => {
            setView({ kind: 'list' });
            setProblem(null);
          }}
          onAdd={(timer, figures) => void once(() => onAdd({ name: asked.name, condition: asked, timer, untilRest: false, secret: keptSecret(asked, timer), figures, caster: view.caster }))}
        />
      </Dialog>
    );
  }

  if (view.kind === 'whose') {
    // pp-17 ("Whose?"; no frame, approved from a picture at sitting C, pp-27): one row a character with the ability,
    // what they have running under it; a tap goes on to the length, as a condition's Add does.
    const asked = view.condition;
    const from = view.from;
    return (
      <Dialog label={`Add a status to ${who}`} onClose={onClose} wide>
        <div className="add-status">
          <div className="add-status__back">
            <button
              type="button"
              className="dialog__back"
              aria-label={from === 'list' ? 'Back to the list' : `Back to ${from}`}
              onClick={() => {
                setView(from === 'list' ? { kind: 'list' } : { kind: 'family', name: from });
                setProblem(null);
              }}
            >
              <span aria-hidden="true">‹</span>
            </button>
            <h3 className="add-status__title">Whose?</h3>
          </div>
          {/* #1133 C-69 (Francis, 2026-12-19): the fact stays; the cap's rule behind an ⓘ beside it. */}
          <p>
            {`${asked.name} on ${who}.`} <InfoWords title="Its caster's limit" words={STATUS_INFO_WORDS.counts} />
          </p>
          <ul className="cap-ask__rows" aria-label="Whose it is">
            {view.casters.map((c) => {
              const cap = capOn(c, asked.id)!;
              const counted = runningWords(runningUnder(book.statuses, c.id, cap).length, cap.count);
              return (
                <li key={c.id}>
                  <button type="button" className="button-secondary cap-ask__row" aria-label={`${c.name}, ${cap.ability}: ${counted}`} onClick={() => add(asked, c.id)}>
                    <span className="cap-ask__name">{c.name}</span>
                    <span className="cap-ask__sub">{`${cap.ability}: ${counted}`}</span>
                  </button>
                </li>
              );
            })}
            {/* #631 ⚑1, ruled A: a capped condition from a scroll or a potion goes on with no caster, counted by no one. */}
            <li>
              <button type="button" className="button-secondary cap-ask__row" aria-label="No one's (not counted)" onClick={() => add(asked, null)}>
                <span className="cap-ask__name">No one's (not counted)</span>
              </button>
            </li>
          </ul>
          {errorLine}
          {close}
        </div>
      </Dialog>
    );
  }

  if (view.kind === 'custom') {
    return (
      <Dialog label={`Add a status to ${who}`} onClose={onClose} wide>
        <form className="add-status" onSubmit={addCustom} noValidate>
          {back('Custom status')}
          <label className="field">
            <span className="label">Name</span>
            <input className="field__input" value={customName} maxLength={80} placeholder="Soaked" onChange={(e) => {
                setCustomName(e.target.value);
                setProblem(null);
              }}
            />
          </label>
          <label className="field">
            <span className="label">What it does</span>
            <input className="field__input" value={does} maxLength={200} placeholder="Can't light a fire until dried off." onChange={(e) => setDoes(e.target.value)} />
          </label>
          {howLong}
          <ToggleButton label="Stacks" on={stacks} onChange={setStacks} />
          {errorLine}
          <div className="dialog__actions">
            {/* #1133 C-25 (Francis, 2026-12-19): the plus and the cross at the left of the words. */}
            {/* One button group (la-4; #1133 rule 3): one height, one width, as the list too (`evenRows`). */}
            <ButtonGroup evenRows>
              <button type="submit" className="button-primary">
                <Icon name="plus" size={20} />
                {busy ? 'Saving…' : `Add to ${who}`}
              </button>
              <button type="button" className="button-secondary button-secondary--small" onClick={onClose}>
                <Icon name="cancel" size={20} />
                Cancel
              </button>
            </ButtonGroup>
          </div>
        </form>
      </Dialog>
    );
  }

  const family = view.kind === 'family' ? rows.flatMap((r) => (r.kind === 'family' && r.name === view.name ? [r] : []))[0] : undefined;
  if (view.kind === 'family' && family) {
    return (
      <Dialog label={`Add a status to ${who}`} onClose={onClose} wide>
        <div className="add-status">
          {back(family.name, `${family.kinds.length} kinds`)}
          <ul className="add-status__list" aria-label={`Kinds of ${family.name}`}>
            {family.kinds.map(conditionRow)}
          </ul>
          {/* The duration chosen on the first screen carries over (mockup b6, panel 2). */}
          {errorLine}
          {close}
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog label={`Add a status to ${who}`} onClose={onClose} wide>
      <div className="add-status">
        <label className="field">
          <span className="label">Find a status</span>
          <input
            className="field__input"
            type="search" {...searchDone}
            value={typed}
            maxLength={80}
            placeholder="Search statuses…"
            onChange={(e) => {
              setTyped(e.target.value);
              setProblem(null);
            }}
          />
        </label>
        {howLong}
        <ul className="add-status__list" aria-label="Statuses">
          {rows.slice(0, 40).map((r) =>
            r.kind === 'condition' ? (
              conditionRow(r.condition)
            ) : (
              <li key={`family-${r.name}`}>
                <button type="button" className="add-status__family" aria-label={`${r.name}, ${r.kinds.length} kinds`} onClick={() => setView({ kind: 'family', name: r.name })}>
                  <RowSymbol name={r.name} />
                  <span className="add-status__words">
                    <span className="add-status__row-name">{`${r.name}, ${r.kinds.length} kinds`}</span>
                    <span className="add-status__effect">{r.kinds.map((k) => k.name).join(', ')}</span>
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
              </li>
            ),
          )}
          {rows.length > 40 && <li className="auth__meta">{`${rows.length - 40} more: type to narrow it down.`}</li>}
          {rows.length === 0 && <li className="auth__meta">{typed.trim() ? `No status called “${typed.trim()}”. Make it a custom status below.` : 'This setting has no statuses of its own. Make a custom one below.'}</li>}
          <li>
            <button
              type="button"
              className="add-status__family"
              onClick={() => {
                setCustomName(typed.trim());
                setProblem(null);
                setView({ kind: 'custom' });
              }}
            >
              <span className="add-status__symbol add-status__symbol--plus" aria-hidden="true">
                +
              </span>
              <span className="add-status__words">
                {/* #1133 C-68 (Francis, 2026-12-19): no line under it; its fields say what it asks. */}
                <span className="add-status__row-name">Custom status</span>
              </span>
              <span aria-hidden="true">›</span>
            </button>
          </li>
        </ul>
        {errorLine}
        {close}
      </div>
    </Dialog>
  );
}

/**
 * "Which ward ends?" (pp-17; frames 64-D1, D3, approved 2026-12-05; the GM's view from a picture at sitting C, pp-27):
 * a pop-up you act in (tfb-1: the centred card on a tablet, the sheet from the foot on a phone, the book's red heading
 * on the Player tab), titled from the ability. A line with the count and what goes on where; one full-width row a
 * running effect, the oldest first and named so ("The oldest. 2 turns left"); a row ends that one and puts the new one
 * on in one request. Nothing picked first, no accent, no Got it; ✕, Escape or a tap outside close it with nothing
 * changed. A named exception to hard rule 10 (09's [ui] line): the caster's choice, not the app's. In this loop the GM
 * is the one asked (pp-25), so the line names the caster.
 */
function CapAskSheet({
  ask,
  status,
  wearer,
  book,
  viewer,
  onClose,
  onEnd,
}: {
  ask: CapAsk;
  status: NewStatus;
  wearer: string;
  book: StatusBook;
  viewer: 'gm' | 'player';
  onClose: () => void;
  onEnd: (ending: CharacterStatus) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const newName = status.condition?.name ?? status.name.trim();
  const end = async (ending: CharacterStatus) => {
    // One choice: a second tap while the first is saving does nothing.
    if (busy) return;
    setBusy(true);
    try {
      await onEnd(ending);
    } finally {
      setBusy(false);
    }
  };
  return (
    // 64-D3: on a phone the sheet from the foot, wherever it opens (the Scene's card, where the GM asks, included).
    <SheetScope.Provider value>
      <Dialog label={capAskTitle(ask.cap.ability)} onClose={onClose}>
        <div className="cap-ask">
          {/* #1133 C-69 (Francis, 2026-12-19): what closing does, behind an ⓘ beside the cap's line. */}
          <p>
            {`${ask.caster.name}'s ${ask.cap.ability}: ${runningWords(ask.running.length, ask.cap.count)}. End one, and ${newName} goes on ${wearer}.`}{' '}
            <InfoWords title="If you close this" words={STATUS_INFO_WORDS.closeIt(newName)} />
          </p>
          <ul className="cap-ask__rows" aria-label={`Running ${ask.cap.ability}, the oldest first`}>
            {ask.running.map((s, i) => {
              const time = statusTime(s, book.secrets, book.now, book.units, viewer);
              const left = time.words ?? time.ends.replace(/\.$/, '');
              const on = `${shownName(s)} on ${book.names?.get(s.actorId) ?? 'someone'}`;
              return (
                <li key={s.id}>
                  <button type="button" className="button-secondary cap-ask__row" aria-label={`End ${on}${i === 0 ? ', the oldest' : ''}, ${left}`} onClick={() => void end(s)}>
                    <span className="cap-ask__name">{on}</span>
                    <span className="cap-ask__sub">{i === 0 ? `The oldest. ${left}` : left}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}
