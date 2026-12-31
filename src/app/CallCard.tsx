// The players' prompt slot: the revealed result's card, and the find card's place at the slot's end. A call to adventure
// and a rumour stood here too (row P7 of docs/plans/dec-9-the-players-scene.md) until they became tiles over the place's
// card (#1689; PlayersNotices.tsx); their old card and its folded rows are gone (#1693).
import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from '../ui/icons.tsx';
import type { RevealedWords } from '../modules/expedition/reminderPlay.ts';
import { StackedButton } from '../ui/parts.tsx';
import { useAccentTurn } from './accentTurn.tsx';
import { ENCOUNTER_MARK } from './encounterMark.ts';
import { withRevealGlow } from './revealGlow.ts';
import '../ui/bookFaces.css';
import './CallCard.css';

/**
 * The revealed result on the players' Scene (sf-7b; page 44's EN5, approved 2026-11-26), in the prompt slot: the crossed
 * swords, "An encounter", the words the GM sent (A1's `revealed_words`: the words and nothing of the check) and
 * "Got it", which puts the card away on this device (sf-23); it has the main color when it is the first
 * such button on the page (std-26). The order read is heading, "Got it", words, at every width,
 * so a screen reader meets the heading first and once; CallCard.css puts "Got it" where EN5 draws it.
 */
export function RevealedCard({ reveal, onGotIt }: { reveal: RevealedWords & { /** It arrives now (ST5, spd-4): the reveal glow. */ glow?: boolean }; onGotIt: () => void }) {
  const { turn, mine } = useAccentTurn();
  return (
    <div ref={turn} className={withRevealGlow('call-card call-card--encounter book-faces', reveal.glow === true)} data-prompt-id={`reveal-${reveal.id}`}>
      <span className="call-card__mark">
        <Icon name={ENCOUNTER_MARK} size={28} />
      </span>
      <div className="call-card__body">
        <h3 className="call-card__heading">An encounter</h3>
        <StackedButton icon="check-mark" label="Got it" variant={mine ? 'primary' : 'secondary'} aria-label="Got it: An encounter" className="call-card__got-it" onClick={onGotIt} />
        <div className="call-card__text">
          <p className="call-card__words">{reveal.words}</p>
        </div>
      </div>
    </div>
  );
}

/**
 * The find card's place, last in the players' prompt slot (K18d; p45-23). The card is drawn with `live={false}`: this is
 * its one live region, on the page whenever the slot is, empty and without room, so the session's first find is a change
 * inside a region the screen reader already watches.
 */
export function FindInPromptSlot({ find }: { find: ReactNode }) {
  // After the find card's "Got it" its button goes: focus, if it fell to the page, moves to the first notice tile's
  // button (#1689).
  const hadFind = useRef(false);
  useEffect(() => {
    const had = hadFind.current;
    hadFind.current = !!find;
    if (!had || find) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    document.querySelector<HTMLElement>('.notice-tile__away')?.focus();
  }, [find]);
  return (
    <div className={`calls-slot${find ? '' : ' calls-slot--empty'}`}>
      <div className="calls-slot__live" role="status">
        {find}
      </div>
    </div>
  );
}
