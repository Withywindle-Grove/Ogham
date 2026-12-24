// The player-only actions in the GM's view as the player (tfg-5, d5-21, pg32-5, pg32-6; page 32, M3f, M3f2, M3i, M3j,
// approved 2026-11-21). In the view each such button stays as the player sees it (never disabled, hard rule 7); a tap
// opens a pop-up to read, "Only Sam can …", its one line, then "Got it". The three that point somewhere carry a plain
// button before "Got it" that names the place their words name: "Go to Waiting for you" for the two requests, "Go to
// Waiting for approval" for a sheet change (⚑ 51, ruled (a) 2026-11-22; one name for the place, audit fix 1,
// 2026-11-24). Nothing is logged: nothing happened. On the GM's own character none opens. M3f2's words, word for word,
// but one: taking back a sheet change names Waiting for approval, where it lands. The ninth ("New" on a find) has no
// button and so no pop-up. Got it, ✕ or Escape puts focus back on the button that opened it (audit fix 3a).
import { useState, type ReactNode } from 'react';
import { BlockedSheet } from '../ui/BlockedSheet.tsx';
import { usePlayerView, type WaitingTarget } from './playerView.ts';
import { possessive } from '../core/nameWords.ts';

export type PlayerOnlyAct = 'askChange' | 'sendRequest' | 'takeBackRequest' | 'chooseCharacter' | 'takeBackChange' | 'answerOffer' | 'stayHere' | 'undoPurchase' | 'putNoticeAway' | 'archiveHook' | 'callVote' | 'castBallot' | 'suggest' | 'answerRest';

/** Where a pop-up's go-there button leads, by the name its words give the place. */
export type PlayerOnlyPlace = 'Waiting for you' | 'Waiting for approval';

/** A pop-up's title and line, and the place it points to, if any (M3f2; ⚑ 51). */
export function playerOnlyWords(act: PlayerOnlyAct, player: string, character: string): { title: string; why: string; goTo: PlayerOnlyPlace | null } {
  switch (act) {
    case 'askChange':
      return { title: `Only ${player} can ask for a change`, why: `A change ${player} asks for comes to you to approve. To change ${possessive(character)} sheet yourself, use Edit in ⋯ on Players.`, goTo: null };
    case 'sendRequest':
      return { title: `Only ${player} can send this request`, why: `A request goes from ${player} to you. When ${player} sends it, it waits for you in Waiting for you.`, goTo: 'Waiting for you' };
    case 'takeBackRequest':
      return { title: `Only ${player} can take back this request`, why: 'You can answer it instead: it waits for you in Waiting for you.', goTo: 'Waiting for you' };
    case 'chooseCharacter':
      return { title: `Only ${player} can choose who they play`, why: `${player} picks from Your characters on their own screen.`, goTo: null };
    case 'takeBackChange':
      return { title: `Only ${player} can take back this change`, why: `${player} asked you for it. You can answer it instead: Approve or Refuse it in Waiting for approval.`, goTo: 'Waiting for approval' };
    case 'answerOffer':
      return { title: `Only ${player} can answer your offer`, why: `${player} accepts or declines it on their own screen.`, goTo: null };
    case 'stayHere':
      return { title: `Only ${player} can choose where ${character} stays`, why: `${player} picks a lodging on their own screen.`, goTo: null };
    case 'undoPurchase':
      return { title: `Only ${player} can undo this purchase`, why: `The purchase was ${possessive(player)}, so its Undo is too.`, goTo: null };
    // The Scene's notices (#1689): words of their own, no frame draws them.
    case 'putNoticeAway':
      return { title: `Only ${player} can put this away`, why: `${player} puts a notice away on their own screen.`, goTo: null };
    // The Quest sheet's archive (#1691): words of their own, no frame draws them.
    case 'archiveHook':
      return { title: `Only ${player} can archive this`, why: `${player} archives a hook on their own screen, for themselves alone.`, goTo: null };
    // The Scene's suggestions (#1690): words of their own, no frame draws them.
    case 'suggest':
      return { title: `Only ${player} can suggest this`, why: `${player} suggests a rest, a wait or a way on from their own screen.`, goTo: null };
    // The Scene's votes (#1686). A ballot is secret from the GM too, so the words never say whether one was given.
    case 'callVote':
      return { title: 'Only the caller can call a vote', why: 'The caller’s player calls it on their own screen.', goTo: null };
    case 'castBallot':
      return { title: `Only ${player} can vote here`, why: `${player} votes on their own screen. The ballot is secret, so it doesn’t show here.`, goTo: null };
    // The caller's answer to a rest (#1684).
    case 'answerRest':
      return { title: `Only ${player} can answer here`, why: 'You can answer for the party too: open Rest in ⋯ on your own Scene.', goTo: null };
  }
}

/**
 * A screen's player-only pop-up: `blocked(act, at)` opens it and says true inside the GM's view of a player's character
 * (the caller then does nothing else), and says false anywhere else, the GM's own character included (pg32-7c), so the
 * button acts as it always has. `at` is where the go-there button opens. Render `sheet` once in the screen.
 */
export function usePlayerOnly(): { sheet: ReactNode; blocked: (act: PlayerOnlyAct, at?: WaitingTarget) => boolean } {
  const view = usePlayerView();
  const [open, setOpen] = useState<{ act: PlayerOnlyAct; at: WaitingTarget } | null>(null);
  // Focus goes back to the button that opened it as it closes (audit fix 3a): the Dialog's own rule now.
  const close = () => setOpen(null);
  const words = open && view?.player ? playerOnlyWords(open.act, view.player, view.character) : null;
  const goTo = view?.goToWaiting;
  const sheet =
    open && words ? (
      <BlockedSheet
        title={words.title}
        why={words.why}
        reading
        onClose={close}
        action={
          words.goTo && goTo ? (
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                setOpen(null);
                goTo(open.at);
              }}
            >
              Go to {words.goTo}
            </button>
          ) : undefined
        }
      />
    ) : null;
  return {
    sheet,
    blocked: (act, at = null) => {
      if (!view?.player) return false;
      setOpen({ act, at });
      return true;
    },
  };
}
