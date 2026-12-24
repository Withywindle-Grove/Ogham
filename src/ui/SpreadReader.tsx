// The spread's reader (#2118; Francis, 24 Dec 2026, "One page"; page 72's look, frames 72-B6, 72-B7 and P3, without
// the pages and the chevrons of fx2-21 and es-5): a class's or a kindred's spread as the book prints it, whole, on one
// page that scrolls. The words take the full width, and the source line stands at their end. A table whose first column
// is the level marks the character's own level's row bold; a link mark is a link where the caller can open it (fx2-22),
// else its label.
// Its parts are the pop-up's body (the children of a Dialog, whose head stays in view as the words scroll), or of
// creation's side panel beside the list (FX2-11b, #758): there the panel's head and foot stay in view the same way
// (SpreadReader.css). The encounter rules are read in it too (es-3).
import { Fragment, useLayoutEffect, useRef, type ReactNode } from 'react';
import { plainLinks, type LinkMark } from '../modules/library/linkMarks.ts';
import type { RuleBlock } from '../modules/library/ruleText.ts';
import { BookTable } from './creation.tsx';
import { LinkInText } from './LinkInText.tsx';
import { RuleText } from './RuleText.tsx';
import './SpreadReader.css';

/** The source line under a book entry's words (cef-6): "From your setting’s rules: Fen Rules, p. 41.", a full stop added. */
export const settingSourceLine = (source: string): string => `From your setting’s rules: ${source}${/[.!?]$/.test(source) ? '' : '.'}`;

/** A link the caller can open, and what a tap does (the Link in text, pw-5). Without it every link is its label. */
export interface SpreadLinks {
  canOpen: (link: LinkMark) => boolean;
  onOpen: (link: LinkMark) => void;
}

/** A level as a table's first cell gives it: "3", "1 to 4", "1-4", "1–4", "9+"; null for anything else. */
function levelSpan(cell: string): [number, number] | null {
  const words = cell.trim();
  let m = /^(\d+)$/.exec(words);
  if (m) return [Number(m[1]), Number(m[1])];
  m = /^(\d+)\s*(?:to|-|–|—)\s*(\d+)$/.exec(words);
  if (m) return [Number(m[1]), Number(m[2])];
  m = /^(\d+)\s*\+$/.exec(words);
  if (m) return [Number(m[1]), Infinity];
  return null;
}

/**
 * The row of a level table that holds the character's level (fx2-18: "the character's row bold"): a table, not rolled
 * on (no die), whose first column is headed by the level ("Level") and whose every first cell reads as a level or a
 * span of levels. The first row that holds it; null for any other table, or without a level.
 */
export function ownLevelRow(block: Extract<RuleBlock, { kind: 'table' }>, level: number | undefined): number | null {
  if (level === undefined || block.die) return null;
  if (!/\blevels?\b/i.test(block.columns[0] ?? '')) return null;
  const spans = block.rows.map((row) => levelSpan(row[0] ?? ''));
  if (spans.length === 0 || spans.some((s) => s === null)) return null;
  const found = spans.findIndex((s) => s !== null && level >= s[0] && level <= s[1]);
  return found < 0 ? null : found;
}

/** The header block: the run of labelled lines the spread opens with (two or more), drawn as one grid. */
const headerLength = (blocks: readonly RuleBlock[]) => {
  const n = blocks.findIndex((b) => b.kind !== 'lead');
  const run = n === -1 ? blocks.length : n;
  return run > 1 ? run : 0;
};

/** Words with their link marks: a link the caller can open is a tap (the Link in text), else its label. */
function Words({ text, links }: { text: string; links: SpreadLinks | undefined }) {
  if (!links || !text.includes('[[')) return <>{plainLinks(text)}</>;
  return <LinkInText text={text} canOpen={links.canOpen} onOpen={links.onOpen} />;
}

/** One block of the spread, drawn whole. */
function Block({ block, level, links }: { block: RuleBlock; level: number | undefined; links: SpreadLinks | undefined }) {
  const words = (text: string) => <Words text={text} links={links} />;
  switch (block.kind) {
    case 'h':
      return <h3 className="book-subhead spread-reader__heading">{block.text}</h3>;
    case 'lead':
      return (
        <p className="book-line spread-reader__line">
          <span className="book-label">{block.lead}</span> {words(block.text)}
        </p>
      );
    case 'p':
      return <p className="book-paragraph spread-reader__p">{words(block.text)}</p>;
    case 'list': {
      const lines = block.items.map((item, n) => <li key={n}>{words(item)}</li>);
      return block.numbered ? <ol className="book-list spread-reader__list">{lines}</ol> : <ul className="book-list spread-reader__list">{lines}</ul>;
    }
    case 'table': {
      const own = ownLevelRow(block, level);
      return (
        <BookTable
          title={block.title}
          head={block.columns}
          rows={block.rows.map((row) => row.map((cell, k) => <Fragment key={k}>{words(cell)}</Fragment>))}
          titleStart
          {...(own !== null ? { marked: own, markedSpoken: ', your level' } : {})}
        />
      );
    }
    case 'source':
      return null;
    default:
      // A boxed aside or a table named by id: the shared rule text draws it.
      return <RuleText text={{ blocks: [block] }} className="rule-text--book" />;
  }
}

/**
 * The spread on one page: the blocks (`spreadBlocks`, spread.ts), the source line at their end ("From your setting's
 * rules: Fen Almanac, pp. 18 to 19."), and `foot`, the caller's button where it has one (Pick in creation; Got it under
 * the encounter rules), which stays in view. `level`: the character's, for its row in a level table (the Player tab;
 * not in creation).
 */
export function SpreadReader({ name, blocks, source, foot, level, links }: { name: string; blocks: readonly RuleBlock[]; source: string; foot?: ReactNode; level?: number; links?: SpreadLinks }) {
  const words = useRef<HTMLDivElement>(null);
  const header = headerLength(blocks);

  // Creation's side panel sits lower than where it sticks until the page scrolls: it takes the room it has where it is,
  // so Pick is in sight when the entry opens (72-B7), after a size change too. An entry opened in the panel of another
  // starts at its top.
  useLayoutEffect(() => {
    const panel = words.current?.closest<HTMLElement>('.creation-step__side > .entry-panel');
    const side = panel?.parentElement;
    if (!panel || !side) return;
    panel.scrollTop = 0;
    const fit = () => {
      const lower = side.getBoundingClientRect().top - parseFloat(getComputedStyle(side).top);
      side.style.setProperty('--side-lower', `${Math.max(0, Number.isFinite(lower) ? lower : 0)}px`);
    };
    fit();
    let open = true;
    void document.fonts?.ready.then(() => {
      if (open) fit();
    });
    window.addEventListener('resize', fit);
    return () => {
      open = false;
      window.removeEventListener('resize', fit);
      side.style.removeProperty('--side-lower');
    };
  }, []);

  return (
    <>
      {/* The words take focus as the pop-up opens (Dialog's first stop): the reader starts at their top, and the arrow
          keys scroll them. Without it, focus would go to a link or a table that may be out of sight. */}
      <div ref={words} className="spread-reader" role="group" aria-label={name} tabIndex={0}>
        {header > 0 && (
          <div className="spread-reader__header">
            {blocks.slice(0, header).map((b, i) =>
              b.kind === 'lead' ? (
                <Fragment key={i}>
                  <span className="book-label">{b.lead}</span>
                  <span>
                    <Words text={b.text} links={links} />
                  </span>
                </Fragment>
              ) : null,
            )}
          </div>
        )}
        {blocks.slice(header).map((block, i) => (
          <div key={i} className="spread-reader__block">
            <Block block={block} level={level} links={links} />
          </div>
        ))}
        {source && <p className="book-source spread-reader__source">{settingSourceLine(source)}</p>}
      </div>
      {foot && <div className="dialog__actions spread-reader__foot">{foot}</div>}
    </>
  );
}
