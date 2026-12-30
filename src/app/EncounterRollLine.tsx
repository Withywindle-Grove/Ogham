// A roll in the pack's words on an encounter's sheets (#1678; page 97, frames 97-G11 and 97-G14 to 97-G17): its die at
// the left, the dice in it in bold. The app rolls nothing.
import { DICE_ROLL } from '../modules/expedition/encounterStepWords.ts';
import { DieGlyph, dieOf } from '../ui/dice.tsx';
import './EncounterRun.css';

const DICE = new RegExp(`(${DICE_ROLL.source})`, 'gi');

export function RollLine({ children, die }: { children: string; /** The die drawn, where the words name none. */ die?: string }) {
  const drawn = dieOf(die ?? children);
  return (
    <p className="encounter-roll">
      {drawn && <DieGlyph die={drawn} />}
      {/* Cut at each roll, every second piece is one. */}
      <span>{children.split(DICE).map((words, i) => (i % 2 === 1 ? <strong key={i}>{words.replace('*', '×')}</strong> : words))}</span>
    </p>
  );
}
