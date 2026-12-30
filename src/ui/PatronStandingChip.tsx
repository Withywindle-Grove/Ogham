// The patron's standing on its page (specs/magic-tab.md, MGT12; page 104, frames 104-F1, F2 and Q21): the icon and one
// word, glowing gold in favour and red in disfavour. A tap says why.
import { PatronIcon } from './PatronIcon.tsx';
import type { PatronWords } from '../modules/library/magicTabFields.ts';
import './PatronStandingChip.css';

/** The word for a standing. */
export const standingWord = (favoured: boolean) => (favoured ? 'Favoured' : 'Disfavoured');

export function PatronStandingChip({ favoured, words, onOpen }: { favoured: boolean; words: PatronWords; onOpen: () => void }) {
  return (
    <button type="button" className={`patron-chip${favoured ? '' : ' patron-chip--disfavoured'}`} aria-haspopup="dialog" onClick={onOpen}>
      <PatronIcon favoured={favoured} words={words} quiet />
      {standingWord(favoured)}
    </button>
  );
}
