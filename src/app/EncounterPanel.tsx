// The encounter panel (scene-build SB7, "The panel"; page 97, frames 97-G13, 97-G19, 97-G81, 97-G82, 97-H3, 97-H36 and
// 97-H37; #1679), which takes the place of the "An encounter" card (sf-4, F-059). The same panel for an encounter from a
// table's row and for one met at a place, on the place page (EncounterStage.tsx) and in the Urgent pop-up:
//   * its head, one line that stays in view: the encounter's name, the eye that shows the row's words to the players, and
//     the open book, which opens the setting's encounter rules;
//   * a box for each creature or person, a row for each treasure not given yet, then the run's results;
//   * its foot: Start encounter and Done until an answer stands; from the first answer on, Reroll and Resolve encounter.
//     With nobody to meet, Done alone.
// It has no ✕: a tap on the place's card under it brings the place back. The GM's alone.
import { useEffect, useRef, type ReactNode } from 'react';
import type { TreasureStack } from '../modules/expedition/treasureHere.ts';
import type { EncounterResult } from '../modules/expedition/encounterResults.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
import { WordsWithDice } from '../ui/StatWords.tsx';
import { useAccentTurn } from './accentTurn.tsx';
import type { BookDetail } from './BookDetail.tsx';
import { CreatureBox } from './CreatureBox.tsx';
import { ENCOUNTER_MARK } from './encounterMark.ts';
import { useInPopUp } from './inPopUp.ts';
import { TreasureRow, type TreasureInfo } from './TreasureHere.tsx';
import './EncounterPanel.css';

/** What an encounter has to give, as the panel and Resolve draw it (useEncounterTreasure.tsx). */
export interface TreasureToGive {
  /** What is left; empty until what went is read. */
  stacks: readonly TreasureStack[];
  /** What went has been read, so an empty list means that nothing is left. */
  ready: boolean;
  infoOf: (stack: TreasureStack) => TreasureInfo;
  onOpen: (stack: TreasureStack) => void;
  onGive: (stack: TreasureStack, button: Element) => void;
  /** Sends all that is left to the party stash; whether it went. */
  onStash: (button: Element | null) => Promise<boolean>;
  busy: boolean;
  /** The last change was a Destroy: with nothing left, Resolve then stays open, so that Undo shows the thing again. */
  destroyed?: boolean;
}

/** The run on a panel: what it said, and its buttons. The caller gives it only where the party can meet someone. */
export interface EncounterPanelLoop {
  /** The newest run's results, one a line (es-2); null while no answer stands. */
  results: readonly EncounterResult[] | null;
  onStart: () => void;
  onAgain: () => void;
  onResolve: () => void;
  /** Counts the runs that ended here; a new one brings the results and the foot into view (97-G81). */
  ended: number;
}

/** A creature the packs have, or the words for one they don't. */
export type PanelCreature = BookDetail | { missing: string };

export function EncounterPanel({
  name,
  spoken = name,
  more,
  notes = [],
  eye,
  rules,
  creatures,
  treasure,
  loop,
  quiet,
  onDone,
}: {
  name: string;
  /** The panel's spoken name, which says that it is an encounter. */
  spoken?: string;
  /** The row's words, where they say more than the name. */
  more: string | null;
  /** The row's own lines under it: how many, its note, a link no pack has, who is awake. */
  notes?: readonly string[];
  eye?: ReactNode;
  /** The open book, or nothing where the setting has no encounter rules. */
  rules?: ReactNode;
  creatures: readonly PanelCreature[];
  treasure: TreasureToGive | null;
  loop: EncounterPanelLoop | null;
  /** The quiet lines over the foot: the table's row with "Change ›", Roll, Who is awake, what the players see. */
  quiet?: ReactNode;
  onDone: () => void;
}) {
  const foot = useRef<HTMLDivElement>(null);
  const inPopUp = useInPopUp();
  const ended = loop?.ended ?? 0;
  const lines = loop?.results?.length ?? 0;
  // The last answer is read a moment after its run ends, so a new line brings the foot back into view too.
  useEffect(() => {
    if (ended > 0 && lines > 0) foot.current?.scrollIntoView?.({ block: 'nearest' });
  }, [ended, lines]);
  const answered = loop !== null && loop.results !== null;
  const { turn } = useAccentTurn(!inPopUp, true);
  const start = !answered && loop && (
    <button type="button" className="button-primary" aria-haspopup="dialog" onClick={loop.onStart}>
      <Icon name={ENCOUNTER_MARK} size={24} />
      Start encounter
    </button>
  );
  return (
    <section ref={turn} className="encounter-panel" aria-label={spoken}>
      <div className="encounter-panel__head">
        <h3 className="encounter-panel__name">{name}</h3>
        {(eye || rules) && (
          <div className="encounter-panel__tools">
            {eye}
            {rules}
          </div>
        )}
      </div>
      {more && <p className="encounter-panel__words"><WordsWithDice text={more} /></p>}
      {notes.map((note) => (
        <p key={note} className="encounter-panel__note">
          <WordsWithDice text={note} />
        </p>
      ))}
      {creatures.length > 0 && (
        <ul className="encounter-panel__list" aria-label="Who they meet">
          {creatures.map((c, i) => (
            <li key={i}>{'missing' in c ? <p className="encounter-panel__missing">{c.missing}</p> : <CreatureBox detail={c} />}</li>
          ))}
        </ul>
      )}
      {treasure && treasure.stacks.length > 0 && (
        <ul className="encounter-panel__list" aria-label="Treasure">
          {treasure.stacks.map((stack) => (
            <TreasureRow key={stack.id} stack={stack} info={treasure.infoOf(stack)} onOpen={() => treasure.onOpen(stack)} onGive={(button) => treasure.onGive(stack, button)} />
          ))}
        </ul>
      )}
      {loop?.results && (
        <dl className="encounter-panel__results">
          {loop.results.map((r) => (
            <div key={r.step} className="encounter-panel__result">
              <dt>{r.step}</dt>
              <dd>{r.words}</dd>
            </div>
          ))}
        </dl>
      )}
      {quiet}
      <div ref={foot} className="encounter-panel__foot">
        <ButtonGroup>
          {!answered && (
            // Alone it is the accent on the place page; in the pop-up it never is (F-059's tiers).
            <button type="button" className={loop || inPopUp ? 'button-secondary' : 'button-primary'} onClick={onDone}>
              <Icon name="check-mark" size={24} />
              Done
            </button>
          )}
          {/* The main button is the last one (std-6). */}
          {start}
          {answered && (
            <button type="button" className="button-secondary" aria-haspopup="dialog" onClick={loop.onAgain}>
              <Icon name="anticlockwise-rotation" size={24} />
              Reroll
            </button>
          )}
          {answered && (
            <button type="button" className="button-primary" aria-haspopup="dialog" onClick={loop.onResolve}>
              <Icon name="check-mark" size={24} />
              Resolve encounter
            </button>
          )}
        </ButtonGroup>
      </div>
    </section>
  );
}
