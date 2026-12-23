// The player's notices round the Scene (scene-build SB14, "Notifications"; #1689): the reads, the put away and its Undo.
// What a notice is, and which are put away, is playersNotices.ts. The Quest sheet holds the same hooks and rumours, so it
// is read here too, with the archive's tap (SB17; #1691; playersQuest.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { archiveHook, loadPlayerMarks, loadSendPlaces, noticeKey, putNoticeAway, type PlayerMarks, type SendPlace } from '../modules/expedition/playerMarks.ts';
import { loadPlayerCalls } from '../modules/library/callCards.ts';
import { loadSentHooks, type SentHooks } from '../modules/library/sentHooks.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useNoticesVersion } from './campaignLog.tsx';
import { usePlayerOnly } from './playerOnly.tsx';
import { archiveKey, noticesOf, theirs, type LevelTile, type PlayersCalls, type PlayersNotice, type PlayersNoticesView, type VoteTold } from './playersNotices.ts';
import { questOf, type QuestCard } from './playersQuest.ts';
import { registry } from './services.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';

/**
 * The player's notices, read while `active` (the Scene shows). `stored`: the calls from the campaign store on a
 * player's own screen, null until its first answer; undefined in the GM's view, which reads that player's here. The
 * marks, the places, the givers and the ends are read again only after a log line about them (`useNoticesVersion`) or as
 * the Quest sheet opens, so a move of the clock reads nothing.
 */
export function usePlayersNotices({
  db,
  user,
  campaignId,
  playerId,
  active,
  stored,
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
  stored: PlayersCalls | null | undefined;
  vote: VoteTold | null;
  level: LevelTile | null;
  units: TimeUnits;
}): PlayersNoticesView {
  const show = useToast();
  const playerOnly = usePlayerOnly();
  const version = useNoticesVersion();
  const inView = playerId !== user.id;
  const whose = `${campaignId} ${playerId}`;

  const [again, setAgain] = useState(0);
  // `calls` null: they couldn't be read.
  const [ownCalls, setOwnCalls] = useState<{ whose: string; calls: PlayersCalls | null } | null>(null);
  const onStore = stored !== undefined;
  useEffect(() => {
    if (!active || onStore) return;
    let current = true;
    void loadPlayerCalls(db, campaignId, playerId).then((found) => current && setOwnCalls((last) => ({ whose, calls: found ?? (last?.whose === whose ? last.calls : null) })));
    return () => {
      current = false;
    };
  }, [db, campaignId, playerId, whose, active, onStore, version, again]);
  const calls = onStore ? stored : ownCalls?.whose === whose ? ownCalls.calls : null;
  const sendIds = useMemo(() => theirs(calls, playerId).map((s) => s.id).join(' '), [calls, playerId]);

  const [read, setRead] = useState<{ whose: string; marks: PlayerMarks | null; places: ReadonlyMap<string, SendPlace> | null; sent: SentHooks | null; missed: boolean } | null>(null);
  // This device's own taps, until a read begun after the last of them answers: a tile goes at once, and a read already
  // on its way never brings it back.
  const [tapped, setTapped] = useState<ReadonlyMap<string, boolean>>(new Map());
  const taps = useRef({ begun: 0, waiting: 0 });
  const hasHook = useMemo(() => theirs(calls, playerId).some((s) => s.kind === 'hook'), [calls, playerId]);
  const wanted = active && (sendIds !== '' || level !== null || vote !== null);
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    const begun = taps.current.begun;
    const settled = taps.current.waiting === 0;
    void Promise.all([
      loadPlayerMarks(db, campaignId, playerId),
      sendIds === '' ? null : loadSendPlaces(db, campaignId, inView ? playerId : undefined),
      // A rumour has no giver and no end. In the GM's view this answers every send's: only this player's are drawn (`theirs`).
      hasHook ? loadSentHooks(db, campaignId) : null,
    ]).then(([marks, places, sent]) => {
      if (!current) return;
      // A read that failed keeps the last good one.
      setRead((last) => {
        const kept = last?.whose === whose ? last : null;
        const missed = !marks || (sendIds !== '' && !places) || (hasHook && !sent);
        return { whose, marks: marks ?? kept?.marks ?? null, places: places ?? kept?.places ?? null, sent: sent ?? kept?.sent ?? null, missed };
      });
      if (marks && settled && begun === taps.current.begun) setTapped(new Map());
    });
    return () => {
      current = false;
    };
  }, [db, campaignId, playerId, whose, inView, wanted, sendIds, hasHook, version, again]);

  const own = read?.whose === whose ? read : null;
  // Before the first read is in, nothing is drawn: a notice put away on another device never shows for a moment.
  const { open, closed } = useMemo(
    () => (own ? noticesOf({ calls, playerId, marks: own.marks, places: own.places, sent: own.sent, vote, level, units, tapped }) : { open: [], closed: [] }),
    [own, calls, playerId, vote, level, units, tapped],
  );

  const quest = useMemo(
    () => questOf({ calls: own ? calls : null, playerId, marks: own?.marks ?? null, places: own?.places ?? null, sent: own?.sent ?? null, units, tapped }),
    [own, calls, playerId, units, tapped],
  );
  const callsUnread = !onStore && ownCalls?.whose === whose && ownCalls.calls === null;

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

  const archive = ({ send }: QuestCard) => {
    if (blocked('archiveHook')) return;
    const key = archiveKey(send.id);
    if (tapped.get(key) === true) return;
    let row: ChangeTarget | null = null;
    void tap(key, true, async () => {
      const result = await runCommand(registry, db, user, archiveHook, { send });
      row = answeredRow(result);
      return result.ok ? null : result.message;
    }).then((done) => {
      if (!done) return;
      show({
        text: 'Archived',
        onUndo: () => void tap(key, false, async () => whyNotUndone(await undoAnswered((on) => undoLatest(registry, db, user, campaignId, archiveHook.name, on), row))),
      });
    });
  };

  return {
    open,
    closed,
    putAway,
    quest: {
      ...quest,
      loading: !callsUnread && (calls === null || (sendIds !== '' && !own)),
      unread: callsUnread || (own?.missed ?? false),
      open: () => setAgain((n) => n + 1),
      archive,
    },
    sheet: playerOnly.sheet,
  };
}
