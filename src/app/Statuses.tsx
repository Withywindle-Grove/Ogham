// Statuses on screen (M5 step 9; docs/05 "Status symbols"; docs/06 "Status symbols", Components; ruled 2026-10-25,
// 2026-10-29 D27, 2026-10-30 WA3; S4-7: pop-ups over nested collapsibles). Each status is a symbol (its first letter
// in a circle) whose ring drains as its timer runs; stacks show a small number; a secret timer shows the symbol
// without the fill to players (they never get its time). Tap one for its name, level, source, rules text, time left
// and how it ends, with Step up / Step down for one with levels and Remove for whoever may (the GM, or the
// character's owner). + Status picks one of the setting's conditions (a pop-up with a search bar) or takes a typed
// name, with an optional timer in rounds, turns, hours or days; the GM can keep it secret (Hide time left). Every
// change happens at once and is logged, its Undo in the log; only a status that leaves (removed, ended) keeps a toast
// with Undo (page 92 part 2, table 92-T). Derived statuses (B25, Can't cast) stay as they are.
// From the M5 gate (B6, ruled 2026-11-01): every status row shows its brief effect under its name, conditions sharing a
// pack `family` sit behind one row that opens the kinds, and a custom status (name, What it does, a time, Stacks) is
// kept in the campaign's homebrew as a condition, so it's offered next time.
// On the new Scene (SB25; gms-1 to gms-5, 2026-12-22): the Player tab's head draws the statuses as 84 px rings with no
// names; the GM's + stands at the row's end and opens `AddStatusSheet`, one list with a time row.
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
  ownTimeWords,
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
  searchConditions,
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
  type CharacterStatus,
  type Condition,
  type DurationChoice,
  type LengthFigures,
  type NewStatus,
  type StatusSecret,
  type StatusPart,
  type StatusTruth,
  defaultRoundsTimer,
} from '../modules/expedition/statusPlay.ts';
import { restWarning } from '../modules/expedition/ruleHitField.ts';
import { playersSeeWords, withTruths } from '../modules/expedition/statusTruth.ts';
import { SecretPartsGroup } from './StatusSecretParts.tsx';
import { saveHomebrewEntry } from '../modules/library/homebrew.ts';
import { entryByRef, type ResolvedEntry } from '../modules/library/stack.ts';
import { TIME_ROW_MAX, TimeRow, type TimeChosen } from '../ui/TimeRow.tsx';
import { BookPopUpScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { EyeToggle, ListRow, RowList, StatusSymbol, Stepper, Switch } from '../ui/parts.tsx';
import { StatusRing, StatusRingAdd, StatusRingMark, StatusRingMore, StatusRingRow, type RingLayout } from '../ui/StatusRing.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useKeyboardCover } from '../ui/keyboardCover.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { Icon } from '../ui/icons.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { useGmSettings } from './gmSettings.tsx';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useSeesAsGm } from './playerView.ts';
import { registry } from './services.ts';
import { DOWN_RING, headStatusList, ringView } from './statusRings.ts';
import { searchDone } from '../ui/searchDone.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import './Statuses.css';

/** The most rings the Player screen's head draws, on every width; with more, "+N" beside them (ps-5). */
const HEAD_RINGS = 4;

/** The lines behind a status's ⓘ (#1133 C-66, C-69; Francis, 2026-12-19). */
export const STATUS_INFO_WORDS = {
  timeLeft: 'Only the GM changes the time left.',
  counts: "It counts toward its caster's limit.",
  closeIt: (name: string) => `Close this and nothing changes: ${name} does not go on.`,
} as const;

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

// Reads that belong to one value of the campaign store, shared by all who draw from that value. The GM's Scene draws two
// status books from one value of his slice, and the marching order's can come on screen a moment after the strip's: then
// the two did not ask in the same moment, and the truths went twice, or not, as the timing fell (the request count's 15
// where 14 is the target; #2254). The list of statuses
// is the value here: each answer of the slice brings a new one, so a change is never missed.
const forValue = new WeakMap<object, Map<string, Promise<unknown>>>();

/** `load()` once for all asking with this key beside the same store value; an answer of null (a read that failed) is not kept. */
export function readOnceForValue<T>(value: object, key: string, load: () => Promise<T | null>): Promise<T | null> {
  const reads = forValue.get(value) ?? new Map<string, Promise<unknown>>();
  forValue.set(value, reads);
  const asked = reads.get(key) as Promise<T | null> | undefined;
  if (asked) return asked;
  const drop = () => void (reads.get(key) === read && reads.delete(key));
  const read: Promise<T | null> = load().then(
    (found) => {
      if (found === null) drop();
      return found;
    },
    (error: unknown) => {
      drop();
      throw error;
    },
  );
  reads.set(key, read);
  return read;
}

/** A row that may hold cover words: put on by the rules, with no condition named. One put on by a rest with no tone says no more than that (`fromSecretCondition`). */
const mayBeSecret = (status: CharacterStatus): boolean => status.conditionId === null && status.source !== 'typed';

/** A player's reads hold no truths (KG-5). */
const NO_TRUTHS: { truths: Map<string, StatusTruth> | null } = { truths: new Map() };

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
  /** The Player tab's head (gms-2): in the GM's view as the player too, the GM reads the true times and names. */
  gmInView = false,
): { book: StatusBook | null | 'error'; reload: () => void } {
  const [book, setBook] = useState<StatusBook | null | 'error'>(null);
  const [version, setVersion] = useState(0);
  // The GM's view as the player reads no secret timers (pg32-3), but for the Player tab's rings (gms-2).
  const gm = useSeesAsGm(user, campaignId, gmInView);
  const storedStatuses = stored?.statuses;
  const storedNow = stored ? (stored.scene.clock?.seconds ?? 0) : undefined;
  const storeUnread = stored === null;
  const storedParty = stored?.party;
  const storedNames = stored?.names;
  // The GM's Scene's slice (ST3c, #1203) gives the secret timers too.
  const storedSecrets = stored?.secrets;
  const onStore = stored !== undefined;
  // On the store (review S2 of the device copy loop): the settings and setting rules, which stay outside it (pa-9), are
  // read beside the book, and the book is drawn from the last read of them, so a change of the store's value (a tap
  // shown at once) draws at once, not one round trip later. A player's are read again with each value of the store. The
  // GM's settings are read again only when they change (`useGmSettings`, #2304), and his setting rules, kept on the
  // device, are taken again with the log; a read of them that fails keeps the last good one (this campaign's: each
  // campaign's screens mount afresh, SignedIn.tsx).
  const logVersion = useLogVersion();
  const gmOnStore = gm && onStore;
  const gmSettings = useGmSettings(db, campaignId, gmOnStore, refresh + version);
  const settingsWait = !onStore || (gmOnStore ? !gmSettings : storeUnread);
  const settingsStatuses = gmOnStore ? null : storedStatuses;
  const settingsNow = gmOnStore ? logVersion : storedNow;
  const [rules, setRules] = useState<{ settings: Awaited<ReturnType<typeof loadCampaignSettings>>; setting: CampaignSetting | null } | null>(null);
  useEffect(() => {
    if (settingsWait) return;
    let current = true;
    void Promise.all([gmSettings ? gmSettings.value : loadCampaignSettings(db, campaignId), loadCampaignSetting(db, user.id, campaignId)]).then(([settings, setting]) => {
      if (current) setRules((last) => ({ settings, setting: setting ?? (gmOnStore && last ? last.setting : null) }));
    });
    return () => {
      current = false;
    };
  }, [db, user.id, campaignId, refresh, version, gmOnStore, gmSettings, settingsWait, settingsStatuses, settingsNow]);
  // The GM's truths (KG-5) are read beside the book too, once per value of the store: the GM's Scene draws two status
  // books on his Scene's slice (ST3c, #1203), and both take the one read of that value (readOnceForValue), also when one
  // comes on screen later; read in the book's own effect, which runs again when this read lands, each book's went out on
  // its own. A reload of one book (`refresh`, `version`) reads afresh.
  const [gmTruths, setGmTruths] = useState<{ truths: Map<string, StatusTruth> | null; of: readonly CharacterStatus[] } | null>(null);
  useEffect(() => {
    if (!gmOnStore || storeUnread || !storedStatuses) return;
    let current = true;
    void readOnceForValue(storedStatuses, `truths:${campaignId}:${refresh}:${version}:${storedNow}`, () => loadStatusTruths(db, campaignId)).then((truths) => current && setGmTruths({ truths, of: storedStatuses }));
    return () => {
      current = false;
    };
  }, [db, campaignId, gmOnStore, refresh, version, storeUnread, storedStatuses, storedNow]);
  // A status just put on that may be from a secret condition shows the GM nothing until its truth is read (#1276): the
  // book waits for the truths of this value, so he never reads the players' cover words. Any other change draws at once.
  const truthOwed =
    gmOnStore && !!gmTruths && !!storedStatuses && gmTruths.of !== storedStatuses && storedStatuses.some((s) => mayBeSecret(s) && !gmTruths.of.some((was) => was.id === s.id));
  const storeTruths = gm ? (truthOwed ? null : gmTruths) : NO_TRUTHS;
  const aside = useMemo(() => (rules && storeTruths ? { ...rules, ...storeTruths } : null), [rules, storeTruths]);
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
 * One character's statuses, then a way to add one for the GM: `head` for the Player screen's head (84 px rings, the
 * GM's + at the row's end); `list` for the character overview (rows with their words, then + Status).
 */
export function CharacterStatuses({
  db,
  user,
  book,
  character,
  onChanged,
  list = false,
  head = false,
  everyRing = false,
  extra,
  onOpenLog,
  hp,
}: {
  db: Db;
  user: CurrentUser;
  book: StatusBook | null | 'error';
  character: StatusCharacter;
  onChanged: () => void;
  list?: boolean;
  /**
   * The Player screen's head (SB25; gms-1, gms-2; page 97, 97-G76, on a phone 97-H60, H61 and Q40): 84 px rings with no
   * names and no heading; a tap opens the details. Up to four show (ps-5); with more, four and "+N", which opens every
   * status. The GM sees the true time and the + here, in the view as the player too (an exception to pg32-3).
   */
  head?: boolean;
  /** With `head`, every status as a ring and no "+N" (another character's summary, 97-P18; #1692). */
  everyRing?: boolean;
  /** A ring drawn before the statuses in the head (the derived casting status). */
  extra?: ReactNode;
  /** The sheet's log line opens the log (the Player screen's Log); without it the line has no chevron. */
  onOpenLog?: () => void;
  /**
   * In the head, the hit points shown and the rules' `death.at` (`downAtOf`): at or below it, "Down" leads the rings
   * (pss-7, psb-2), worked out each time by `headStatusList`. `onDown`: its tap, on the new Player tab (#1841); without
   * it the ring has none (2026-11-28, B).
   */
  hp?: { current: number | null; downAt: number | null; onDown?: () => void };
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
  // In the GM's view as the player, the player's statuses and words (pg32-3), but for the Player tab's rings, where he
  // sees the truth and adds a status (gms-2). His acts there run as his.
  const viewer = useSeesAsGm(user, character.campaignId, head) ? 'gm' : 'player';
  const may = mayChangeStatus(user, character);
  // Adding is the GM's only (C1): a player asks aloud.
  const mayAdd = viewer === 'gm' && mayAddStatus(user, character);

  // Down needs nothing from the statuses: while they load, or if they can't be read, the head still says it.
  const downNow = head && headStatusList([], hp?.current ?? null, hp?.downAt ?? null).length > 0;
  const downRing = <StatusRing key="down" layout="head" {...DOWN_RING} words="" {...(hp?.onDown ? { label: `${DOWN_RING.name}. Details`, onOpen: hp.onDown } : { label: DOWN_RING.name })} />;
  if ((book === null || book === 'error') && downNow) {
    return (
      <div className="char-statuses char-statuses--head">
        <StatusRingRow>{downRing}</StatusRingRow>
      </div>
    );
  }
  if (book === null) return list ? <p className="auth__meta">Loading…</p> : null;
  if (book === 'error') return list ? <p className="auth__meta">Couldn't load the statuses. Check your connection and try again.</p> : null;
  const mine = book.statuses.filter((s) => s.actorId === character.id);
  const opened = mine.find((s) => s.id === open) ?? null;

  /**
   * Runs a status command. Sorted by page 92 part 2 (table 92-T): `wording`, or what it reads from the answer, is the toast with Undo (the same Undo as the
   * log) for a status that leaves the view (removed, ended by its last step); null for a change the screen shows (a
   * level, a time, an eye, a status added), which has no toast and its Undo in the log. A refusal is the pop-up from
   * the tapped `button` while it is on screen, else the error toast.
   */
  async function act<I, T, O>(command: Command<I, T, O>, input: I, wording: string | null | ((value: O) => string | null), button: Element | null = tappedButton()): Promise<boolean> {
    const result = await runCommand(registry, db, user, command, input);
    onChanged();
    if (!result.ok) {
      sayFailed(blocked.explain, show, result.message, button);
      return false;
    }
    const words = typeof wording === 'function' ? wording(result.value) : wording;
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

  /** What no rest will end, for the toast, read from the answer: "until rest" on a condition whose length is the GM's goes on with no end (#1274). */
  const noRestEnds = (status: NewStatus, rows: readonly CharacterStatus[]) => (status.untilRest && rows.some((row) => !row.untilRest) ? restWarning(status.name.trim(), false, []) : null);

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
            show(result.ok ? { text: [statusesEndedWords([shownName(ending)], book.names?.get(ending.actorId) ?? 'someone'), noRestEnds(asking.status, result.value)].filter(Boolean).join(' ') } : { text: result.message, error: true });
          }}
        />
      )}
      {adding && (
        <AddStatusSheet
          book={book}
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
            // The status shows in the list as the sheet shuts (92-7): no toast; Undo in the log. Only what the list can't say has one.
            if (await act(addStatus, { target: { campaignId: character.campaignId, characters: [character], secret: status.secret }, status }, (rows) => noRestEnds(status, rows), button)) setAdding(false);
          }}
          onCustom={async (custom) => {
            const button = tappedButton();
            const kept = await keepCustomStatus(db, user, character.campaignId, book.conditions, custom);
            if (!kept.ok) return sayFailed(blocked.explain, show, kept.message, button);
            const { condition } = kept;
            const status: NewStatus = { name: condition.name, condition, timer: custom.timer, secret: custom.secret, note: custom.does.trim() || null, untilRest: custom.untilRest };
            if (await act(addStatus, { target: { campaignId: character.campaignId, characters: [character], secret: status.secret }, status }, (rows) => noRestEnds(status, rows), button)) setAdding(false);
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

  if (head) {
    // The derived casting status leads, so it is always in view (and stays out of the "+N" sheet, which would otherwise
    // open a sheet over a sheet). Down (pss-7, psb-2) leads before it, as one of the rings in view and in the count, and
    // stays out of the sheet the same way.
    const listed = headStatusList(mine, hp?.current ?? null, hp?.downAt ?? null);
    const down = listed[0]?.kind === 'down';
    const others = listed.flatMap((r) => (r.kind === 'status' ? [r.status] : []));
    const leading = (down ? 1 : 0) + (extra ? 1 : 0);
    const count = others.length + leading;
    if (count === 0 && !mayAdd) return null;
    const shown = everyRing ? count : Math.min(count, HEAD_RINGS);
    return (
      <div className="char-statuses char-statuses--head">
        <StatusRingRow>
          {down && downRing}
          {extra}
          {others.slice(0, Math.max(0, shown - leading)).map((s) => ringOf(s, 'head'))}
          {count > shown && <StatusRingMore count={count - shown} onOpen={() => setAll(true)} />}
          {mayAdd && <StatusRingAdd label={`Add a status to ${character.name}`} onOpen={() => setAdding(true)} />}
        </StatusRingRow>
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
 * one action: Step up / Step down for one with levels; Remove for the character's player (not for a secret condition's
 * status, kpgc-2); End it now for the GM. A GM-only change is named in a line, not offered. The GM's sheet adds the time-left stepper for a timed status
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
  // Frame 83-2 (kpgc-2): a secret condition's status is the GM's alone to end, so its player gets no Remove, and no
  // step down that would end it.
  const mayStepDown = !secretToPlayer || at > 0;
  const remove = !secretToPlayer && (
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
        {rules && <p className="status-sheet__rules">{plainLinks(rules)}</p>}
        {status.note && status.note !== rules && <p className="status-sheet__rules">{plainLinks(status.note)}</p>}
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
          </>
        )}
        {viewer === 'gm' && may && onSetTime && <TimeLeftStepper status={status} book={book} onSetTime={onSetTime} />}
        {may && (levels || remove) && (
          <div className="dialog__actions">
            {/* #1133 C-24 (Francis, 2026-12-19): plus, minus and the cross at the left of the words. */}
            {levels && (
              <>
                <button type="button" className="button-secondary" onClick={() => onStep(1)}>
                  <Icon name="plus" size={20} />
                  Step up
                </button>
                {mayStepDown && (
                  <button type="button" className="button-secondary" onClick={() => onStep(-1)}>
                    <Icon name="minus" size={20} />
                    {at <= 0 ? 'Step down (ends it)' : 'Step down'}
                  </button>
                )}
              </>
            )}
            {remove}
          </div>
        )}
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

/** Saves a custom status into the campaign's homebrew as a condition (the GM's; logged as homebrew.save). */
async function saveCustomStatus(db: Db, user: CurrentUser, campaignId: string, data: Record<string, unknown>) {
  const campaignName = (await loadCampaignHeading(db, campaignId))?.name.trim() || 'Campaign';
  const saved = await runCommand(registry, db, user, saveHomebrewEntry, { campaignId, campaignName, kind: 'condition', data });
  if (saved.ok) forgetCampaignSetting(campaignId);
  return saved.ok ? { ok: true as const, value: saved.value } : { ok: false as const, message: saved.message };
}

/** Keeps a custom status in the campaign's homebrew as a condition (offered next time), and hands that condition back. */
export async function keepCustomStatus(db: Db, user: CurrentUser, campaignId: string, conditions: readonly Condition[], custom: CustomStatus): Promise<{ ok: true; condition: Condition } | { ok: false; message: string }> {
  const data = customCondition(conditions, custom.name, custom.does, custom.stacks);
  const saved = await saveCustomStatus(db, user, campaignId, data);
  if (!saved.ok) return saved;
  const condition = readCondition(saved.value, data);
  return condition ? { ok: true, condition } : { ok: false, message: "Couldn't keep that status. Try again." };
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

/** A row's symbol in its condition's tone, or its first letter (the screen reader hears the row's words instead). */
const RowSymbol = ({ of }: { of: Pick<Condition, 'name' | 'icon' | 'tone'> }) => (
  <span className="add-status__symbol" aria-hidden="true">
    <StatusRingMark name={of.name} icon={of.icon} tone={of.tone ?? null} fraction={null} bare />
  </span>
);

/** The most a level the ask takes goes to (the formula reader's own top). */
const LEVEL_MAX = 99;

/**
 * + Status's ask for a condition's length (pp-16; frame 64-C4, approved 2026-12-05), under "<Condition> on <who>" in the head: how the
 * length is worked out, a figure stepper for each figure its formula uses ("Caster's level", "Spell's level"),
 * filled from the last answer for that condition (else 1; the caster's level from the caster picked in "Whose?",
 * #631 ⚑2 ruled A), then, while the length still has dice, a stepper for the
 * roll ("Roll 1d6"; no frame, approved from a picture at sitting C, pp-27); the length it gives, with "Last time";
 * Back, and Add <condition> (the one accent). "Who slipped?" asks with it too (#1912, WhoSlippedSheet.tsx).
 */
export function LengthAsk({
  condition,
  last,
  casterLevel,
  units,
  busy,
  onBack,
  onAdd,
}: {
  condition: Condition;
  last: LengthFigures | null;
  /** The level of the caster picked in "Whose?": "Caster's level" starts there, not at the last answer. */
  casterLevel?: number | undefined;
  units: TimeUnits;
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
        <button type="button" className="button-secondary" onClick={onBack}>
          <Icon name="back" size={20} />
          Back
        </button>
        <button type="button" className="button-primary" onClick={add}>
          <Icon name="plus" size={20} />
          {busy ? 'Saving…' : `Add ${condition.name}`}
        </button>
      </div>
    </div>
  );
}

/**
 * + Status, the GM's list (SB25; gms-3, gms-5; page 97, 97-G77, 97-G78, 97-G80, on a phone 97-H32 to 97-H35). No title
 * and no Cancel: the search field, Custom and ✕ on one line; the time row; then the setting's conditions, each row one
 * tap that puts it on. A condition with a time of its own keeps it, shown at the right of its row; the time row serves
 * the others. Custom opens a form in place of the list. The search field never takes focus by itself (A4).
 *
 * One part for every place that adds a status: it knows whom only by name (`who`) and hands what was picked to `onAdd`
 * or `onCustom`, so a character, a foe or a trap's "+ Effect" can each keep it their own way.
 */
export function AddStatusSheet({
  book,
  who,
  noun = 'a status',
  casters,
  onClose,
  onAdd,
  onCustom,
  onWords,
  loadLast,
}: {
  book: Pick<StatusBook, 'offered' | 'units' | 'statuses'>;
  who: string;
  /** What the sheet adds, as a screen reader hears it: a trap's "an effect". */
  noun?: 'a status' | 'an effect';
  /** pp-17: the characters with a capped ability; a condition one of them caps asks "Whose?" first. */
  casters?: readonly Caster[] | undefined;
  onClose: () => void;
  onAdd: (status: NewStatus) => Promise<void> | void;
  onCustom: (custom: CustomStatus) => Promise<void> | void;
  /** A trap's "+ Effect" (gms-5; 97-G79): typed words give one more row, the first, for the caught player's alert alone. */
  onWords?: (words: string) => void;
  /** pp-16: the last figures given for a condition in the campaign, to fill the ask (Assumption 6); null for none. */
  loadLast: (conditionId: string) => Promise<LengthFigures | null>;
}) {
  useKeyboardCover();
  const [view, setView] = useState<
    | { kind: 'list' }
    | { kind: 'family'; name: string }
    | { kind: 'custom' }
    | { kind: 'whose'; condition: Condition; casters: Caster[]; from: 'list' | string }
    | { kind: 'ask'; condition: Condition; last: LengthFigures | null; caster: string | null; casterLevel?: number | undefined }
  >({ kind: 'list' });
  const [typed, setTyped] = useState('');
  const [time, setTime] = useState<TimeChosen<DurationChoice>>({ unit: 'removed', amount: null });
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
  const rows = useMemo(() => {
    const found = conditionRows(book.offered, typed);
    if (found.length > 0 || !onWords) return found;
    // Words for the alert name the condition they mean in passing ("Save vs poison"; 97-G79): any word finds it.
    const any = typed.split(/\s+/).filter((word) => word.length > 3);
    return conditionRows(book.offered.filter((c) => any.some((word) => searchConditions([c], word).length > 0)), '');
  }, [book.offered, typed, onWords]);
  const timed = time.amount !== null;

  /** The length from the time row (a condition's default rounds first): a timer, until rest, or none. */
  function chosenTime(condition: Condition | null): { timer: { seconds: number; unit: string } | null; untilRest: boolean } | string {
    const rounds = condition && defaultRoundsTimer(condition, book.units);
    if (rounds) return { timer: rounds, untilRest: false };
    if (time.amount === null) return { timer: null, untilRest: time.unit === 'rest' };
    const seconds = timerSeconds(time.amount, time.unit, book.units);
    if (seconds === null) return "That time can't be worked out. Pick another.";
    return { timer: { seconds, unit: time.unit }, untilRest: false };
  }

  /** A timer kept from players: the closed eye (drawn only beside a number), or the condition's own `durationHidden` (pp-16). */
  const keptSecret = (condition: Condition | null, timer: unknown) => ((timed && secret) || condition?.durationHidden === true) && timer !== null;

  const go = (to: typeof view) => {
    setView(to);
    setProblem(null);
  };

  /**
   * pp-17: a condition a character's ability caps asks "Whose?" first (`caster` undefined); then, with the caster (or
   * null for a condition no ability caps), its length as pp-16 reads it.
   */
  function add(condition: Condition, caster?: string | null) {
    if (caster === undefined) {
      const whose = castersFor(casters, condition.id);
      if (whose.length > 0) return go({ kind: 'whose', condition, casters: whose, from: view.kind === 'family' ? view.name : 'list' });
    }
    const by = caster ?? null;
    // pp-16: the condition's own length first (outside a fight); a formula with a level, or a roll, is asked.
    const plan = lengthPlan(condition, book.units);
    if (plan.kind === 'ask') {
      const casterLevel = by ? casters?.find((c) => c.id === by)?.level : undefined;
      void once(async () => setView({ kind: 'ask', condition, last: await loadLast(condition.id), caster: by, casterLevel }));
      return;
    }
    const length = plan.kind === 'set' ? plan : chosenTime(condition);
    if (typeof length === 'string') return setProblem(length);
    void once(() => onAdd({ name: condition.name, condition, timer: length.timer, untilRest: length.untilRest, secret: keptSecret(condition, length.timer), caster: by }));
  }

  function addCustom(event: FormEvent) {
    event.preventDefault();
    const name = customName.trim();
    if (!name) return setProblem('Give the status a name.');
    if (name.length > 80) return setProblem('Keep the name to 80 characters.');
    const known = book.offered.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (known) return setProblem(`${known.name} is in the list already: add it from there.`);
    const length = chosenTime(null);
    if (typeof length === 'string') return setProblem(length);
    void once(() => onCustom({ name, does: does.trim(), stacks, timer: length.timer, untilRest: length.untilRest, secret: keptSecret(null, length.timer) }));
  }

  const howLong = (
    <TimeRow
      units={durationChoices(book.units)}
      value={time}
      onChange={(value) => {
        setTime(value);
        setProblem(null);
      }}
      onLimit={(side) =>
        setProblem(side === 'max' ? `The number stops at ${TIME_ROW_MAX}.` : timed ? "It can't go under 1. For no time, tap Until removed." : 'There is no number yet. Tap + to start at 1.')
      }
      // Only a number has a time to hide.
      end={timed ? <EyeToggle label="Players see the time left" shown={!secret} onChange={(shown) => setSecret(!shown)} /> : null}
    />
  );

  const errorLine = problem && (
    <p className="form-error" role="alert">
      {problem}
    </p>
  );

  const conditionRow = (c: Condition) => {
    const own = ownTimeWords(c, book.units);
    const seen = playersSeeWords(c);
    const levels = c.levels?.map((l) => l.name).join(' → ');
    return (
      <li key={c.id}>
        <button type="button" className="add-status__row" aria-label={`Add ${c.name}`} aria-describedby={`add-status-${c.id}`} onClick={() => add(c)}>
          <RowSymbol of={c} />
          <span className="add-status__words" id={`add-status-${c.id}`}>
            <span className="add-status__row-name">{c.name}</span>
            {c.note && <span className="add-status__effect">{plainLinks(c.note)}</span>}
            {levels && <span className="add-status__effect">{levels}</span>}
            {/* KG-5 (P-4; frame 83-1): a secret condition says what players will read, with the closed eye. */}
            {seen && (
              <span className="add-status__effect add-status__players-see">
                <Icon name="eye-shut" size={16} />
                {seen}
              </span>
            )}
            {own && <span className="add-status__time">{own}</span>}
          </span>
        </button>
      </li>
    );
  };

  /** The step before this one, by its name: the head's Back goes to it. */
  let back: { to: string; go: () => void } | null = null;
  const toList = () => go({ kind: 'list' });
  const title = (words: string) => <h2 className="dialog__title">{words}</h2>;

  const family = view.kind === 'family' ? rows.flatMap((r) => (r.kind === 'family' && r.name === view.name ? [r] : []))[0] : undefined;

  let head: ReactNode;
  let body: ReactNode;
  if (view.kind === 'ask') {
    const asked = view.condition;
    head = title(`${asked.name} on ${who}`);
    body = (
      <LengthAsk
        condition={asked}
        last={view.last}
        casterLevel={view.casterLevel}
        units={book.units}
        busy={busy}
        onBack={toList}
        onAdd={(timer, figures) => void once(() => onAdd({ name: asked.name, condition: asked, timer, untilRest: false, secret: keptSecret(asked, timer), figures, caster: view.caster }))}
      />
    );
  } else if (view.kind === 'whose') {
    // pp-17 ("Whose?"; no frame, approved from a picture at sitting C, pp-27): one row a character with the ability,
    // what they have running under it; a tap goes on to the length, as a condition's row does.
    const asked = view.condition;
    const from = view.from;
    back = { to: from === 'list' ? 'the list' : from, go: () => go(from === 'list' ? { kind: 'list' } : { kind: 'family', name: from }) };
    head = title('Whose?');
    body = (
      <div className="add-status">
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
      </div>
    );
  } else if (view.kind === 'custom') {
    const name = customName.trim();
    back = { to: 'the list', go: toList };
    head = (
      <input
        className="field__input add-status__field"
        aria-label="Name"
        placeholder="Name"
        value={customName}
        maxLength={80}
        form="add-status-custom"
        onChange={(e) => {
          setCustomName(e.target.value);
          setProblem(null);
        }}
      />
    );
    body = (
      <form className="add-status" id="add-status-custom" onSubmit={addCustom} noValidate>
        <textarea className="field__input add-status__does" aria-label="What it does" placeholder="What it does" rows={3} maxLength={200} value={does} onChange={(e) => setDoes(e.target.value)} />
        {howLong}
        <Switch label="Stacks" on={stacks} onChange={setStacks} />
        {errorLine}
        <div className="dialog__actions">
          <button type="submit" className="button-primary">
            {busy ? 'Saving…' : name ? `Add ${name}` : 'Add'}
          </button>
        </div>
      </form>
    );
  } else if (view.kind === 'family' && family) {
    // The tapped row said which family, so its name is heard, not drawn (Francis, 22 Dec: no header that repeats the tap).
    back = { to: 'the list', go: toList };
    head = <h2 className="visually-hidden">{family.name}</h2>;
    body = (
      <div className="add-status">
        <ul className="add-status__list" aria-label={`Kinds of ${family.name}`}>
          {family.kinds.map(conditionRow)}
        </ul>
        {/* The time chosen on the list carries over (mockup b6, panel 2). */}
        {errorLine}
      </div>
    );
  } else {
    head = (
      <div className="dialog__line">
        <input
          className="field__input add-status__field"
          type="search" {...searchDone}
          aria-label="Find a status"
          placeholder="Find a status"
          value={typed}
          // The alert's own words may be as long as the database takes.
          maxLength={onWords ? 200 : 80}
          onChange={(e) => {
            setTyped(e.target.value);
            setProblem(null);
          }}
        />
        <button
          type="button"
          className="button-secondary add-status__custom"
          onClick={() => {
            setCustomName(typed.trim());
            go({ kind: 'custom' });
          }}
        >
          <Icon name="quill-ink" size={20} />
          Custom
        </button>
      </div>
    );
    body = (
      <div className="add-status">
        {howLong}
        {errorLine}
        <ul className="add-status__list" aria-label="Statuses">
          {onWords && typed.trim() && (
            <li>
              <button type="button" className="add-status__row" aria-label={`Write “${typed.trim()}” on the player’s alert`} onClick={() => onWords(typed.trim())}>
                <span className="add-status__symbol add-status__symbol--plus" aria-hidden="true">
                  <Icon name="plus" size={20} />
                </span>
                <span className="add-status__words">
                  <span className="add-status__row-name">{typed.trim()}</span>
                  <span className="add-status__effect">Only on the player’s alert.</span>
                </span>
              </button>
            </li>
          )}
          {rows.slice(0, 40).map((r) =>
            r.kind === 'condition' ? (
              conditionRow(r.condition)
            ) : (
              <li key={`family-${r.name}`}>
                <button type="button" className="add-status__row" aria-label={`${r.name}, ${r.kinds.length} kinds`} onClick={() => go({ kind: 'family', name: r.name })}>
                  <RowSymbol of={{ ...r.kinds[0]!, name: r.name }} />
                  <span className="add-status__words">
                    <span className="add-status__row-name">{r.name}</span>
                    <span className="add-status__effect">{`${r.kinds.length} kinds: ${r.kinds.map((k) => k.name).join(', ')}`}</span>
                    <span className="add-status__time" aria-hidden="true">
                      ›
                    </span>
                  </span>
                </button>
              </li>
            ),
          )}
          {rows.length > 40 && <li className="auth__meta">{`${rows.length - 40} more: type to narrow it down.`}</li>}
          {rows.length === 0 && <li className="auth__meta">{typed.trim() ? `No status called “${typed.trim()}”. Tap Custom to make it.` : 'This setting has no statuses of its own. Tap Custom to make one.'}</li>}
        </ul>
      </div>
    );
  }

  return (
    // A sheet from the foot on a phone, wherever it opens (97-H32); the wide card from 700 px.
    <SheetScope.Provider value>
      <Dialog label={view.kind === 'custom' ? `A custom status for ${who}` : `Add ${noun} to ${who}`} onClose={onClose} wide firstRow={head} onBack={back?.go} backTo={back?.to}>
        {body}
      </Dialog>
    </SheetScope.Provider>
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
