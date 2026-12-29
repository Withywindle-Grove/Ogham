// The words of a stat line and of a stat block, in the one look (97-G13, approved 2026-12-21 and 2026-12-29): a label in the
// book-label colour, its value in ink, a die's glyph before each die. `WordsWithDice` is the stat block's too
// (src/app/StatBlock.tsx); `BookStatLine` is a line that the book prints, on the GM's place card (BookRows.tsx, #2486).
import { Fragment, type ReactNode } from 'react';
import { textRuns, type TextRun } from '../modules/library/linkMarks.ts';
import type { RuleBlock } from '../modules/library/ruleText.ts';
import { statLineWords, type StatNames, type StatWord } from '../modules/library/statLineWords.ts';
import { InStyle } from './BookMarks.tsx';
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

/** The line's words from one place to another, each in the book's own bold, italic or underline (#2366). */
function inStyles(runs: readonly TextRun[], from: number, to: number, dice: boolean): ReactNode {
  let at = 0;
  return runs.map(({ text, style }, i) => {
    const own = text.slice(Math.max(from - at, 0), Math.max(to - at, 0));
    at += text.length;
    return own && (
      <InStyle key={i} style={style}>
        {dice ? <WordsWithDice text={own} /> : own}
      </InStyle>
    );
  });
}

/** The line's figures, each word with the places in the line where it starts and ends. */
function placed(figures: readonly StatWord[][]) {
  let at = 0;
  return figures.map((figure) => figure.map((word) => ({ ...word, from: at, end: (at += word.text.length) })));
}

/** A stat line as the book prints it, every word of it; `names`: what its stat block calls its figures, null without one. */
function StatLineWords({ line, names }: { line: string; names: StatNames | null }) {
  const runs = textRuns(line);
  return (
    <>
      {placed(statLineWords(runs.map((run) => run.text).join(''), names)).map((figure, i) => {
        // The space after a figure stands outside it: the line may break there.
        const space = /\s*$/.exec(figure.at(-1)!.text)![0];
        const short = figure.reduce((sum, { text }) => sum + text.length, 0) - space.length < SHORT_PAIR;
        const words = figure.map(({ kind, from, end }, w) => {
          const to = w === figure.length - 1 ? end - space.length : end;
          return kind === 'words' ? (
            <Fragment key={w}>{inStyles(runs, from, to, true)}</Fragment>
          ) : (
            <span key={w} className={kind === 'label' ? 'stat-block__label' : 'book-rows__entry book-rows__stat-name'}>
              {inStyles(runs, from, to, false)}
            </span>
          );
        });
        return (
          <Fragment key={i}>
            <span className={short ? 'stat-block__pair--short' : undefined}>{words}</span>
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
  const words = <StatLineWords line={block.text} names={names} />;
  if (statBlockId === null || !onCreature) return <p className="book-rows__p book-rows__stat">{words}</p>;
  return (
    <button type="button" className="book-rows__stat book-rows__stat--tap" onClick={(event) => onCreature(statBlockId, event.currentTarget)}>
      {words}
    </button>
  );
}
