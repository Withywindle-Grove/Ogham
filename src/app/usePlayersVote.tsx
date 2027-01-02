// The player's vote, kept for the whole screen (scene-build SB15; #1686): the read, the ballot's taps, and the ask for
// its end at 0:00. What is shown of it is playersVote.ts and PlayersVoteTile.tsx.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { GroupOf } from '../core/partyGroups.ts';
import type { Db } from '../core/supabase.ts';
import { loadGroupMembers, loadWatchedGroup } from '../modules/expedition/groupPlay.ts';
import { loadMarchers, type Marcher } from '../modules/expedition/marchingPlay.ts';
import { castSceneBallot, endSceneVote, loadSceneVotes, SCENE_VOTE_RESULT, type SceneVote, type SceneVoteChoice } from '../modules/expedition/sceneVotes.ts';
import { useVotesVersion } from './campaignLog.tsx';
import { callerName, heldVote, voteFor, type HeldVote, type PlayersVoteView } from './playersVote.ts';
import type { VoteTold } from './playersNotices.ts';
import { registry } from './services.ts';

/** Who is in the party and in which group: from the campaign store, or read beside the votes in the GM's view. */
interface Party {
  members: GroupOf | null;
  marchers: readonly Marcher[];
  /** The group this player watches, with no character in play (#2685); none or null while they play one. */
  watches?: number | null;
}

interface Answer extends Partial<Party> {
  whose: string;
  votes: readonly HeldVote[];
  /** The open vote this device last had, so that its result is seen wherever the character's group goes. */
  followed: string | null;
}

/**
 * The player's vote while `active`. `playerId`: the player whose screen it is, or whose the GM looks at. `party`: the
 * store's, null until it says who plays and who only watches, and no vote shows before that; undefined in the GM's view. `beat` changes with each answer of the Scene's own
 * reads: a vote that is open is read again with it, so that a pause by the GM shows (it writes no line for a player);
 * with no vote open, only a line about a vote reads.
 */
export function usePlayersVote({ db, user, campaignId, playerId, characterId, active, party, beat }: { db: Db; user: CurrentUser; campaignId: string; playerId: string; characterId: string; active: boolean; party: Party | null | undefined; beat: unknown }): PlayersVoteView & { result: VoteTold | null; /** They have no character in play, and watch a group (#2685). */ watching: boolean } {
  const version = useVotesVersion();
  const inView = playerId !== user.id;
  const readsParty = party === undefined;
  const whose = `${campaignId} ${playerId}`;
  const [answer, setAnswer] = useState<Answer | null>(null);
  // This device's own tap, until a read begun after the last one answers: a read already on its way never undoes it.
  const [tapped, setTapped] = useState<{ vote: string; choice: SceneVoteChoice } | null>(null);
  const taps = useRef({ begun: 0, waiting: 0, last: Promise.resolve() as Promise<unknown> });
  // The newest read asked for (an older answer is dropped), the wait before one more try, and how many tries failed.
  const asked = useRef({ read: 0, again: undefined as ReturnType<typeof setTimeout> | undefined, failed: 0 });

  const [retry, setRetry] = useState(0);
  /** One more read, a little later each time: 2 seconds, then twice as long, half a minute at the most. */
  const readLater = useCallback(() => {
    const ask = asked.current;
    ask.failed += 1;
    clearTimeout(ask.again);
    ask.again = setTimeout(() => setRetry((n) => n + 1), Math.min(30_000, 1000 * 2 ** ask.failed));
  }, []);

  const read = useCallback(() => {
    const ask = asked.current;
    clearTimeout(ask.again);
    const mine = (ask.read += 1);
    const begun = taps.current.begun;
    const settled = taps.current.waiting === 0;
    void Promise.all([loadSceneVotes(db, campaignId), readsParty ? loadGroupMembers(db, campaignId) : null, readsParty ? loadMarchers(db, campaignId) : null, inView ? loadWatchedGroup(db, campaignId, playerId) : null]).then(([votes, members, marchers, watches]) => {
      if (mine !== ask.read) return;
      if (votes === null) return readLater();
      const at = Date.now();
      const running = votes.find((v) => v.result === null)?.id;
      // An open one's own ask for its end counts its tries (below).
      if (!running) ask.failed = 0;
      setAnswer((last) => {
        const same = last?.whose === whose ? last : null;
        return {
          whose,
          followed: running ?? same?.followed ?? null,
          votes: votes.map((v) => heldVote(v, at, same?.votes.find((was) => was.id === v.id))),
          ...(readsParty ? { members: members ?? same?.members ?? null, marchers: marchers ?? same?.marchers ?? [], watches } : {}),
        };
      });
      if (settled && begun === taps.current.begun) setTapped(null);
    });
  }, [db, campaignId, playerId, inView, whose, readsParty, readLater]);

  useEffect(() => {
    if (!active) return;
    const ask = asked.current;
    read();
    return () => {
      // Whatever is on its way is for another screen now.
      ask.read += 1;
      clearTimeout(ask.again);
    };
  }, [active, read, version, retry]);

  const { vote, group } = useMemo(() => {
    // One who only watches must not see its buttons for a moment.
    if (party === null) return { vote: null, group: null };
    const own = active && answer?.whose === whose ? answer : null;
    const from: Party | null = party ?? (own?.marchers ? { members: own.members ?? null, marchers: own.marchers, watches: own.watches } : null);
    return { vote: own ? voteFor(own.votes, from?.members ?? null, characterId, inView, own.followed, from?.watches ?? null) : null, group: from };
  }, [active, answer, whose, party, characterId, inView]);
  const open = vote && vote.result === null ? vote : null;
  const watching = typeof group?.watches === 'number';

  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = open !== null;
  });
  useEffect(() => {
    if (isOpen.current) read();
  }, [beat, read]);

  /** The vote as a command answered it, at once: its result, when that ended it. */
  const take = useCallback((now: SceneVote, choice?: SceneVoteChoice) => {
    setAnswer((last) => last && { ...last, votes: last.votes.map((v) => (v.id === now.id ? { ...v, result: now.result, ...(choice ? { myChoice: choice } : {}) } : v)) });
  }, []);

  // 0:00, or opened later with its time over: this device asks the database to end it. Any number may; the result is one.
  // One who watches ends nothing: their device reads again until another's has.
  useEffect(() => {
    if (!open || open.clock.overAt === null) return;
    const ask = asked.current;
    const { id } = open;
    const wait = Math.max(0, open.clock.overAt - Date.now());
    if (wait > 0) ask.failed = 0;
    let current = true;
    const timer = setTimeout(() => {
      if (watching) return readLater();
      void runCommand(registry, db, user, endSceneVote, { vote: { id, campaignId } }).then((ended) => {
        if (!current) return;
        if (ended.ok && ended.value.result) return take(ended.value);
        // No answer, or not over by the database's clock (the GM held it): read it again.
        readLater();
      });
    }, wait);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [db, user, campaignId, open, watching, take, readLater]);

  const result = useMemo(() => (vote?.result ? { about: vote.id, title: SCENE_VOTE_RESULT[vote.result] } : null), [vote]);
  const shown = open && tapped?.vote === open.id ? tapped.choice : (open?.myChoice ?? null);
  const called = open !== null && open.calledBy === playerId;

  async function cast(choice: SceneVoteChoice): Promise<string | null> {
    if (!open || choice === shown) return null;
    const { id } = open;
    const begun = (taps.current.begun += 1);
    taps.current.waiting += 1;
    setTapped({ vote: id, choice });
    // One after another, so the last tap is the one that stands.
    const sent = taps.current.last.then(() => runCommand(registry, db, user, castSceneBallot, { vote: { id, campaignId }, choice }));
    taps.current.last = sent;
    const answered = await sent;
    taps.current.waiting -= 1;
    if (answered.ok) {
      take(answered.value, choice);
      return null;
    }
    if (begun === taps.current.begun) setTapped(null);
    read();
    return answered.message;
  }

  return {
    vote: open && {
      held: open,
      caller: group && callerName(open, group.marchers, group.members),
      mine: called,
      // The Yay of the one who called is no secret: it is given with the call.
      choice: called ? 'yay' : shown,
      watching,
    },
    result,
    watching,
    cast,
    refresh: read,
  };
}
