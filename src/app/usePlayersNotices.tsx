// The player's notices round the Scene (scene-build SB14, "Notifications"; #1689): the reads, the put away and its Undo.
// What a notice is, and which are put away, is playersNotices.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { loadPlayerMarks, loadSendPlaces, noticeKey, putNoticeAway, type PlayerMarks, type SendPlace } from '../modules/expedition/playerMarks.ts';
import { loadActorNames } from '../modules/expedition/statusPlay.ts';
import { loadTrapAlerts, type TrapAlert } from '../modules/expedition/trapState.ts';
import { loadPlayerCalls } from '../modules/library/callCards.ts';
import { loadSendGivers, type SendGiver } from '../modules/library/sentHooks.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogVersion, useNoticesVersion, useTrapVersion } from './campaignLog.tsx';
import { usePlayerOnly } from './playerOnly.tsx';
import { noticesOf, theirs, type LevelTile, type PlayersCalls, type PlayersNotice, type PlayersNoticesView, type VoteTold } from './playersNotices.ts';
import { registry } from './services.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';

/** What the store, or in the GM's view a read of his own, tells of the player: the calls, and what a trap did to them. */
type Told = { calls: PlayersCalls | null; trapAlerts: readonly TrapAlert[] };

/**
 * The player's notices, read while `active` (the Scene shows). `stored`: the calls and the trap alerts from the campaign
 * store on a player's own screen, null until its first answer; undefined in the GM's view, which reads that player's here. The
 * marks, the places and the givers are read again only after a log line about them (`useNoticesVersion`), so a move of the clock
 * reads nothing; but after a read of the marks that failed, the next log line of any kind reads them again.
 */
export function usePlayersNotices({
  db,
  user,
  campaignId,
  playerId,
  active,
  stored,
  names,
  vote,
  level,
  units,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** Whose notices: the signed-in player, or in the GM's view the character's player. */
  playerId: string;
  active: boolean;
  stored: Told | null | undefined;
  /** The characters' names by id, for a player with alerts for more than one. */
  names: ReadonlyMap<string, string> | undefined;
  vote: VoteTold | null;
  level: LevelTile | null;
  units: TimeUnits;
}): PlayersNoticesView {
  const show = useToast();
  const playerOnly = usePlayerOnly();
  const version = useNoticesVersion();
  const inView = playerId !== user.id;
  const whose = `${campaignId} ${playerId}`;

  const [ownTold, setOwnTold] = useState<{ whose: string; told: Told; names?: ReadonlyMap<string, string> | undefined } | null>(null);
  const onStore = stored !== undefined;
  const trapVersion = useTrapVersion();
  useEffect(() => {
    if (!active || onStore) return;
    let current = true;
    void Promise.all([
      loadPlayerCalls(db, campaignId, playerId),
      // The names only where the alerts are for more than one character, since only then does a tile say whose it is.
      loadTrapAlerts(db, campaignId, playerId).then(async (alerts) => ({ alerts, names: new Set(alerts?.map((a) => a.characterId)).size > 1 ? await loadActorNames(db, campaignId) : null })),
    ]).then(([calls, { alerts, names: read }]) => {
      if (!current) return;
      // A read that failed keeps the last good one.
      setOwnTold((last) => {
        const kept = last?.whose === whose ? last : null;
        return { whose, told: { calls: calls ?? kept?.told.calls ?? null, trapAlerts: alerts ?? kept?.told.trapAlerts ?? [] }, names: read ?? kept?.names };
      });
    });
    return () => {
      current = false;
    };
  }, [db, campaignId, playerId, whose, active, onStore, version, trapVersion]);
  const whoseNames = onStore ? names : ownTold?.names;
  const told = onStore ? stored : ownTold?.whose === whose ? ownTold.told : null;
  const calls = told?.calls ?? null;
  const alerts = told?.trapAlerts ?? null;
  const sendIds = useMemo(() => theirs(calls, playerId).map((s) => s.id).join(' '), [calls, playerId]);

  const [read, setRead] = useState<{ whose: string; marks: PlayerMarks | null; places: ReadonlyMap<string, SendPlace> | null; givers: ReadonlyMap<string, SendGiver> | null } | null>(null);
  // This device's own taps, until a read begun after the last of them answers: a tile goes at once, and a read already
  // on its way never brings it back.
  const [tapped, setTapped] = useState<ReadonlyMap<string, boolean>>(new Map());
  const taps = useRef({ begun: 0, waiting: 0 });
  const [again, setAgain] = useState(0);
  const hasHook = useMemo(() => theirs(calls, playerId).some((s) => s.kind === 'hook'), [calls, playerId]);
  const wanted = active && (sendIds !== '' || level !== null || vote !== null || !!alerts?.length);
  // The newest read of the marks got no answer.
  const missed = useRef(false);
  useEffect(() => {
    missed.current = false;
    if (!wanted) return;
    let current = true;
    const begun = taps.current.begun;
    const settled = taps.current.waiting === 0;
    void Promise.all([
      loadPlayerMarks(db, campaignId, playerId),
      sendIds === '' ? null : loadSendPlaces(db, campaignId, inView ? playerId : undefined),
      // A rumour has no giver. In the GM's view this answers every send's: only this player's are drawn (`theirs`).
      hasHook ? loadSendGivers(db, campaignId) : null,
    ]).then(([marks, places, givers]) => {
      if (!current) return;
      missed.current = marks === null;
      // A read that failed keeps the last good one.
      setRead((last) => {
        const kept = last?.whose === whose ? last : null;
        return { whose, marks: marks ?? kept?.marks ?? null, places: places ?? kept?.places ?? null, givers: givers ?? kept?.givers ?? null };
      });
      if (marks && settled && begun === taps.current.begun) setTapped(new Map());
    });
    return () => {
      current = false;
    };
  }, [db, campaignId, playerId, whose, inView, wanted, sendIds, hasHook, version, again]);

  const log = useLogVersion();
  useEffect(() => {
    if (missed.current) setAgain((n) => n + 1);
  }, [log]);

  const own = read?.whose === whose ? read : null;
  // Until the marks were read once, nothing is drawn: a notice put away never shows, for a moment or after a read that
  // failed (#1958).
  const { open, closed } = useMemo(
    () => (own?.marks ? noticesOf({ calls, playerId, marks: own.marks, places: own.places, givers: own.givers, vote, alerts, names: whoseNames, level, units, tapped }) : { open: [], closed: [] }),
    [own, calls, playerId, vote, alerts, whoseNames, level, units, tapped],
  );

  /** Shows `away` at once, sends it, and puts the notice back where it was if it was refused or got no answer. */
  const tap = useCallback(async (key: string, away: boolean, send: () => Promise<string | null>) => {
    taps.current.begun += 1;
    taps.current.waiting += 1;
    setTapped((now) => new Map(now).set(key, away));
    const refused = await send();
    taps.current.waiting -= 1;
    if (refused !== null) {
      setTapped((now) => new Map(now).set(key, !away));
      show({ text: refused, error: true });
    }
    setAgain((n) => n + 1);
    return refused === null;
  }, [show]);

  const { blocked } = playerOnly;
  const putAway = (notice: PlayersNotice) => {
    if (blocked('putNoticeAway')) return;
    const key = noticeKey(notice.ref);
    if (tapped.get(key) === true) return;
    let row: ChangeTarget | null = null;
    void tap(key, true, async () => {
      const result = await runCommand(registry, db, user, putNoticeAway, { campaignId, ...notice.ref });
      row = answeredRow(result);
      return result.ok ? null : result.message;
    }).then((done) => {
      if (!done) return;
      show({
        text: 'Put away under Notices',
        onUndo: () => void tap(key, false, async () => whyNotUndone(await undoAnswered((on) => undoLatest(registry, db, user, campaignId, putNoticeAway.name, on), row))),
      });
    });
  };

  return { open, closed, putAway, sheet: playerOnly.sheet };
}
