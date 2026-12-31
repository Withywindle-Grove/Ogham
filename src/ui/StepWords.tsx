// The book's own words on a creation step, or in a pop-up opened from one (#2500; std-40): the open book's blocks, each
// lead bold and in ink, as the book prints it. It adds no box: its blocks stand where it stands.
import type { TableOf } from '../modules/expedition/placeRules.ts';
import type { RuleTextBlocks } from '../modules/library/ruleText.ts';
import { BookBlocks } from './BookBlocks.tsx';
import './StepWords.css';

export function StepWords({ text, tableOf }: { text: RuleTextBlocks; tableOf?: TableOf | undefined }) {
  return (
    <div className="step-words">
      <BookBlocks text={text} {...(tableOf ? { tableOf } : {})} />
    </div>
  );
}
