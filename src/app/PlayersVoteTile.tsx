// The open vote on the players' Scene (scene-build SB15; #1686; page 97, 97-P24, 97-P28, 97-P29, 97-Q11, approved
// 2026-12-21): one glowing tile over the notices, with who asks, the clock, Yay, Nay and Abstain, and the runes. No
// count and no voter's name is on it, because this device is never sent one (hard rule 5).
import { useContext, useRef, type ReactNode } from 'react';
import type { SceneVoteChoice } from '../modules/expedition/sceneVotes.ts';
import { Icon } from '../ui/icons.tsx';
import { Runes, TimerFigure, useSecondsLeft } from '../ui/RuneTimer.tsx';
import { useAccentTurn } from './accentTurn.tsx';
import { useLeftWithFocus } from './leftWithFocus.ts';
import { usePlayerOnly } from './playerOnly.tsx';
import { PLAYERS_VOTE_WORDS, PlayersVoteContext, type PlayersVote, type PlayersVoteView } from './playersVote.ts';
import { Mark } from './PlayersNotices.tsx';
import { usePartRefusal } from './refusal.tsx';
import { usePhone } from './useWide.ts';
import './PlayersVoteTile.css';

const CHOICES: readonly { choice: SceneVoteChoice; word: string; mark: ReactNode }[] = [
  { choice: 'yay', word: 'Yay', mark: <Icon name="tick" size={24} /> },
  { choice: 'nay', word: 'Nay', mark: <Icon name="cross" size={24} /> },
  { choice: 'abstain', word: 'Abstain', mark: <span aria-hidden="true">⋯</span> },
];

/**
 * The open vote's tile; nothing while none is open, or outside `PlayersVoteContext`. `onGone`: it left the page with
 * the focus in it (the last ballot ends the vote), so the focus needs a new place.
 */
export function PlayersVoteTile({ onGone }: { onGone: () => void }) {
  const view = useContext(PlayersVoteContext);
  return view?.vote ? <VoteTile key={view.vote.held.id} vote={view.vote} cast={view.cast} onGone={onGone} /> : null;
}

/**
 * One tap votes, and another changes it while the vote is open. The vote of the one who called is Yay from the start: Nay and
 * Abstain look closed to them (97-P28) and say why. In the GM's view of a player nothing is chosen but the
 * Yay of the one who called, because a ballot is hidden from the GM, and a tap says whose it is. To one who watches
 * (108-1; #2685) it is the title, the time and the runes: no buttons, and no red edge, which says "answer this".
 */
export function VoteTile({ vote, cast, onGone }: { vote: PlayersVote; cast: PlayersVoteView['cast']; onGone?: () => void }) {
  const words = PLAYERS_VOTE_WORDS;
  const { clock } = vote.held;
  const seconds = useSecondsLeft(clock);
  const phone = usePhone();
  const refusal = usePartRefusal();
  const playerOnly = usePlayerOnly();
  const tile = useRef<HTMLElement>(null);
  useLeftWithFocus(tile, onGone);
  // The chosen answer shows its color whatever else is on the page, so every other button is plain (std-26).
  const { turn } = useAccentTurn(vote.choice !== null, !vote.watching);
  const title = vote.mine ? words.explain : words.calls(vote.caller);

  async function tap(choice: SceneVoteChoice) {
    if (playerOnly.blocked('castBallot')) return;
    if (vote.mine) return choice === 'yay' ? undefined : refusal.refuse(words.callerSaidYay, words.callerSaidYayWhy);
    // At 0:00 the buttons stay as they were until the result is in (97-P29).
    if (seconds === 0) return refusal.refuse(words.ended);
    const refused = await cast(choice);
    if (refused !== null) refusal.failed(refused);
  }

  return (
    <section ref={tile} className={`notice-tile vote-tile ${vote.watching ? 'vote-tile--read tile-surface' : 'raised-tile--glowing'}`} aria-label={title} onClickCapture={refusal.heard}>
      <div className="notice-tile__head">
        <Mark kind="vote" />
        <h3 className="notice-tile__title vote-tile__title">{title}</h3>
        <TimerFigure seconds={seconds} paused={clock.overAt === null} />
      </div>
      {!vote.watching && (
        <div ref={turn} className="vote-tile__choices" role="group" aria-label={words.answer}>
          {CHOICES.map(({ choice, word, mark }) => {
            const chosen = vote.choice === choice;
            const closed = vote.mine && !chosen;
            return (
              <button
                key={choice}
                type="button"
                className={`${chosen ? 'button-primary' : 'button-secondary'} vote-tile__choice${closed ? ' vote-tile__choice--closed' : ''}`}
                aria-pressed={chosen}
                aria-disabled={closed}
                onClick={() => void tap(choice)}
              >
                {mark}
                {word}
              </button>
            );
          })}
        </div>
      )}
      <Runes share={seconds / vote.held.lengthSeconds} count={phone ? 12 : 24} />
      {refusal.sheet}
      {playerOnly.sheet}
    </section>
  );
}
