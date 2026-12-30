// The words of a stat line and of a stat block, in the one look (97-G13, approved 2026-12-21 and 2026-12-29): a label in the
// book-label colour, its value in ink, a die's glyph before each die. `WordsWithDice` is the stat block's too
// (src/app/StatBlock.tsx); `BookStatLine` is a line that the book prints, on the GM's place card (BookRows.tsx, #2486).
import { Fragment, type ReactNode } from 'react';
import { plainLinks } from '../modules/library/linkMarks.ts';
import type { RuleBlock } from '../modules/library/ruleText.ts';
import { statLineWords, type StatNames } from '../modules/library/statLineWords.ts';
import { DieGlyph, isDieSize } from './dice.tsx';
import './StatWords.css';

/** A label and its value shorter than this never break inside; a longer one (an attacks line) wraps. */
export const SHORT_PAIR = 30;

// "1d6", "2d8", "d20", and "2 in 6": a die the app draws gets its glyph before it; one it has none for (d3) none. Either
// way an average after it ("2d8 (9)", "1d3 (2)") stays with it on its line (finding 12, page 44; #111's review), and so
// does the bracket it stands in ("(1d4").
const DIE = /(\(?)(\b\d*d(\d+)\b(?: \(\d+\))?|\b\d+ in (\d+)\b)/g;

/**
 * Words with a die's glyph before each die they name, at text size. A local helper for the stat block: the shared one
 * comes with piece 1 and replaces it (docs/plans/dec-5-encounters.md, Departures, 5c).
 */
export function WordsWithDice({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let at = 0;
  for (const match of text.matchAll(DIE)) {
    const size = Number(match[3] ?? match[4]);
    if (match.index > at) out.push(text.slice(at, match.index));
    out.push(
      <span key={match.index} className="stat-block__die">
        {match[1]}
        {isDieSize(size) && <DieGlyph die={size} size={16} />}
        {match[2]}
      </span>,
    );
    at = match.index + match[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return <>{out}</>;
}

/** A stat line as the book prints it, every word of it; `names`: what its stat block calls its figures, null without one. */
function StatLineWords({ text, names }: { text: string; names: StatNames | null }) {
  return (
    <>
      {statLineWords(text, names).map((figure, i) => {
        // The space after a figure stands outside it: the line may break there.
        const space = /\s*$/.exec(figure.at(-1)!.text)![0];
        const words = figure.map((word, w) => (w === figure.length - 1 ? { ...word, text: word.text.trimEnd() } : word));
        const short = words.reduce((sum, { text: own }) => sum + own.length, 0) < SHORT_PAIR;
        return (
          <Fragment key={i}>
            <span className={short ? 'stat-block__pair--short' : undefined}>
              {words.map(({ kind, text: own }, w) =>
                kind === 'words' ? (
                  <WordsWithDice key={w} text={own} />
                ) : (
                  <span key={w} className={kind === 'label' ? 'stat-block__label' : 'book-rows__entry book-rows__stat-name'}>
                    {own}
                  </span>
                ),
              )}
            </span>
            {space}
          </Fragment>
        );
      })}
    </>
  );
}

/**
 * The book's stat line, its words as printed, its labels and dice in the stat block's look (#2486): a button that opens
 * its creature, where the pack names one and a tap can open it. `names`: what its stat block calls its figures.
 */
export function BookStatLine({ block, names, onCreature }: { block: Extract<RuleBlock, { kind: 'statLine' }>; names: StatNames | null; onCreature?: (statBlockId: string, button: Element) => void }) {
  const { statBlockId } = block;
  const words = <StatLineWords text={plainLinks(block.text)} names={names} />;
  if (statBlockId === null || !onCreature) return <p className="book-rows__p book-rows__stat">{words}</p>;
  return (
    <button type="button" className="book-rows__stat book-rows__stat--tap" onClick={(event) => onCreature(statBlockId, event.currentTarget)}>
      {words}
    </button>
  );
}
