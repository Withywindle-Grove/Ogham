// The vote's tile and the table's clock and runes in the component gallery (scene-build SB15; #1686; page 97, 97-P8,
// 97-P24, 97-P28, 97-P29, 97-P30, 97-Q11, approved 2026-12-21). Every clock here stands: none counts down. Invented names.
import type { ReactElement, ReactNode } from 'react';
import { NoticeTile } from '../app/PlayersNotices.tsx';
import { VoteTile } from '../app/PlayersVoteTile.tsx';
import type { PlayersVote } from '../app/playersVote.ts';
import { SCENE_VOTE_RESULT } from '../modules/expedition/sceneVotes.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { Runes } from '../ui/RuneTimer.tsx';

const nothing = () => {};
/** A clock that never moves: it was read, and it ends, far from now. */
const FAR = 8_000_000_000_000;
function vote(secondsLeft: number, over: Partial<PlayersVote> = {}, paused = false): PlayersVote {
  const clock = { overAt: paused ? null : FAR + secondsLeft * 1000, secondsLeft, readAt: FAR };
  return { held: { id: 'gallery-vote', campaignId: 'gallery', group: 1, result: null, endsAt: '', calledBy: null, secondsLeft, lengthSeconds: 180, myChoice: null, clock }, caller: 'Briar', mine: false, choice: null, watching: false, ...over }; // words: names
}
const LONG = 'Fenna of the Long Causeway below the Old Lantern'; // words: names

export function PlayersVoteSpecimens({ Specimen }: { Specimen: (props: { name: string; children: ReactNode }) => ReactElement }) {
  const box = (name: string, children: ReactNode) => (
    <Specimen name={name}>
      <BookFaces>
        <div className="players-notices">{children}</div>
      </BookFaces>
    </Specimen>
  );
  const tile = (name: string, shown: PlayersVote) => box(name, <VoteTile vote={shown} cast={() => Promise.resolve(null)} />);
  return (
    <>
      {tile('Another player’s', vote(161))}
      {tile('Voted', vote(161, { choice: 'nay' }))}
      {tile('The caller’s own', vote(161, { mine: true, choice: 'yay' }))}
      {tile('One who watches', vote(161, { watching: true }))}
      {tile('Time over', vote(0, { choice: 'yay' }))}
      {tile('Paused by the GM', vote(100, {}, true))}
      {tile('A very long name', vote(161, { caller: LONG }))}
      {box('The result', <NoticeTile notice={{ ref: { kind: 'vote', about: 'gallery-vote' }, kind: 'vote', title: SCENE_VOTE_RESULT.yays }} onPutAway={nothing} />)}
      {box('A phone’s runes', <Runes share={161 / 180} count={12} />)}
    </>
  );
}
