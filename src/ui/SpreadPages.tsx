// The spread's pages (FX2-11a, #752; fx2-18 to fx2-22, fx2-26 to fx2-29; mockup december/72, frames 72-B6, B6b and
// P3, approved 2026-12-07): a class's or a kindred's spread as the book prints it, in pages, no tabs. The pages break
// where the screen fills, by the clean-break rule (`pagesOf`, src/modules/library/spreadPages.ts): every block is drawn
// once, out of sight, at the page's width, and measured; the page function says where each page ends. On a tablet and
// a PC a round 44 px chevron (es-5; mockup december/78, 78-3 and 78-P3) sits at each side of the words, none past
// either end, and the foot says "Page 1 of 3" beside the pop-up's own button. On a phone (the sheet, under 700 px) the chevrons sit in the foot beside "1 of 4", in the
// thumb's reach, and the sheet keeps one height on every page, the tallest page's, so the foot stays put (P3; the
// audit's findings 22 and 23). A table whose first column is the level marks the character's own level's row bold;
// a link mark is a link where the caller can open it (fx2-22), else its label. When the screen changes size the pages
// break again and the page shown is the one holding the line that was at its top.
// Its parts are the pop-up's body (the children of a Dialog), or of creation's side panel beside the list (FX2-11b,
// #758; frame 72-B7, with Pick at its foot): the pages, the source line, the foot.
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { plainLinks, type LinkMark } from '../modules/library/linkMarks.ts';
import type { RuleBlock } from '../modules/library/ruleText.ts';
import { pageOf, pagesOf, topOf, type BlockMeasure, type Page, type PagePiece } from '../modules/library/spreadPages.ts';
import { BookTable } from './creation.tsx';
import { Icon } from './icons.tsx';
import { LinkInText } from './LinkInText.tsx';
import { RuleText } from './RuleText.tsx';
import './SpreadPages.css';

/** Where the sheet comes up from the foot (Dialog's SHEET_PHONE): the chevrons go in the foot. */
const SHEET = '(max-width: 699px)';

/** Whether the window is a phone's (the sheet's width); false where there is no matchMedia (tests). */
function useSheet(): boolean {
  const query = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(SHEET).matches;
  const [on, setOn] = useState(query);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const found = window.matchMedia(SHEET);
    const update = () => setOn(found.matches);
    found.addEventListener('change', update);
    return () => found.removeEventListener('change', update);
  }, []);
  return on;
}

/** A link the caller can open, and what a tap does (the Link in text, pw-5). Without it every link is its label. */
/** The source line under a book entry's words (cef-6): "From your setting’s rules: Fen Rules, p. 41.", a full stop added. */
export const settingSourceLine = (source: string): string => `From your setting’s rules: ${source}${/[.!?]$/.test(source) ? '' : '.'}`;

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

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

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

/** One block whole (out of sight, to be measured) or one piece of it on a page. */
function Block({ block, piece, measure, level, links, measuring }: { block: RuleBlock; piece: PagePiece | null; measure: BlockMeasure | undefined; level: number | undefined; links: SpreadLinks | undefined; measuring: boolean }) {
  const words = (text: string) => <Words text={text} links={measuring ? undefined : links} />;
  switch (block.kind) {
    case 'h':
      return <h3 className="book-subhead spread-pages__heading">{block.text}</h3>;
    case 'lead':
      return (
        <p className="book-line spread-pages__line">
          <span className="book-label">{block.lead}</span> {words(block.text)}
        </p>
      );
    case 'p': {
      const paragraph = <p className="book-paragraph spread-pages__p">{words(block.text)}</p>;
      const parts = measure && 'parts' in measure ? measure.parts : null;
      if (!piece || !parts || (piece.from === 0 && piece.to >= parts.length)) return paragraph;
      // A paragraph split between lines (fx2-29): the same paragraph, at the same width, shown through a window its
      // lines' height, moved up by the lines on the page before. The first part holds the whole text for a screen
      // reader; a later part is hidden from it, so nothing is read twice.
      return (
        <div className="spread-pages__window" style={{ height: sum(parts.slice(piece.from, piece.to)) }} aria-hidden={piece.from > 0 || undefined}>
          <div style={{ marginTop: -sum(parts.slice(0, piece.from)) }}>{paragraph}</div>
        </div>
      );
    }
    case 'list': {
      const from = piece?.from ?? 0;
      const items = block.items.slice(from, piece ? piece.to : undefined);
      const lines = items.map((item, n) => <li key={from + n}>{words(item)}</li>);
      return block.numbered ? (
        <ol className="book-list spread-pages__list" start={from + 1}>
          {lines}
        </ol>
      ) : (
        <ul className="book-list spread-pages__list">{lines}</ul>
      );
    }
    case 'table': {
      const from = piece?.from ?? 0;
      const rows = block.rows.slice(from, piece ? piece.to : undefined);
      const own = ownLevelRow(block, level);
      const marked = own !== null && own >= from && own < from + rows.length ? own - from : undefined;
      return (
        <BookTable
          title={piece?.continued ? `${block.title} (continued)` : block.title}
          head={block.columns}
          rows={rows.map((row) => row.map((cell, k) => <Fragment key={k}>{words(cell)}</Fragment>))}
          titleStart
          {...(marked !== undefined ? { marked, markedSpoken: ', your level' } : {})}
          className="spread-pages__table"
        />
      );
    }
    case 'source':
      return null;
    default:
      // A boxed aside: the shared rule text draws it, whole. (A spread's table named by id is a `table` by now: spread.ts.)
      return <RuleText text={{ blocks: [block] }} className="rule-text--book" />;
  }
}

/** One block's measure, from its drawing out of sight (the wrapper `el`): see `BlockMeasure`. */
function measureOf(block: RuleBlock, el: HTMLElement, gap: number): BlockMeasure {
  const box = el.getBoundingClientRect();
  const partsBy = (rows: HTMLElement[]) => {
    const tops = rows.map((r) => r.getBoundingClientRect().top);
    const parts = tops.map((top, n) => (n + 1 < tops.length ? tops[n + 1]! : box.bottom) - top);
    return { head: (tops[0] ?? box.top) - box.top, parts };
  };
  if (block.kind === 'p') {
    const p = el.querySelector('p');
    const line = p ? parseFloat(getComputedStyle(p).lineHeight) : NaN;
    const lines = Number.isFinite(line) && line > 0 ? Math.max(1, Math.round(box.height / line)) : 1;
    return { gap, parts: Array.from({ length: lines }, () => box.height / lines) };
  }
  if (block.kind === 'list') {
    const { head, parts } = partsBy([...el.querySelectorAll<HTMLElement>('li')]);
    return { gap, parts, head };
  }
  if (block.kind === 'table') {
    const { head, parts } = partsBy([...el.querySelectorAll<HTMLElement>('tbody tr')]);
    return { gap, parts, head };
  }
  return { gap, height: box.height };
}

/**
 * The spread in pages: the blocks (`spreadPageBlocks`, spread.ts), the source line under them ("From your setting's
 * rules: Fen Almanac, pp. 18 to 19."), and the foot: the page count (with the phone's chevrons) beside `foot`, the
 * pop-up's own button (Got it; Pick in creation). `level`: the character's, for its row in a level table (the Player
 * tab; not in creation).
 */
export function SpreadPages({ name, blocks, source, foot, level, links }: { name: string; blocks: readonly RuleBlock[]; source: string; foot: ReactNode; level?: number; links?: SpreadLinks }) {
  const sheet = useSheet();
  const pagerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [laid, setLaid] = useState<{ pages: Page[]; measures: BlockMeasure[]; tallest: number } | null>(null);
  const [at, setAt] = useState(0);
  // The place at the top of the page shown, for a size change (the page holding it is shown after).
  const top = useRef<{ block: number; part: number } | null>(null);
  const header = headerLength(blocks);

  const lay = useCallback(() => {
    const pager = pagerRef.current;
    const out = measureRef.current;
    // What bounds a page: the pop-up's card, or creation's side column beside the list (FX2-11b, 72-B7).
    const card = pager?.closest<HTMLElement>('.dialog, .creation-step__side');
    if (!pager || !out || !card) return;
    const stack = out.firstElementChild as HTMLElement | null;
    const gap = stack ? parseFloat(getComputedStyle(stack).rowGap) || 0 : 0;
    const wrappers = [...out.querySelectorAll<HTMLElement>(':scope > div > [data-block]')];
    const measures: BlockMeasure[] = blocks.map((block, i) => {
      const el = wrappers.find((w) => Number(w.dataset.block) === i);
      if (!el) return { gap, height: 0 };
      // The header block is one grid, measured whole on its first line.
      if (i < header) return i === 0 ? { gap, height: el.getBoundingClientRect().height } : { gap: 0, height: 0 };
      return measureOf(block, el, gap);
    });
    // The page's height: the most the card may be, less what is not the pages (its head, the source line, the foot).
    const style = getComputedStyle(card);
    const most = parseFloat(style.maxHeight);
    let limit = Number.isFinite(most) ? most : window.innerHeight * 0.9;
    // Creation's side column sits lower than where it sticks until the page scrolls: a page fits the room it has where
    // it is, so the foot (the count and Pick) is in sight when the entry opens (72-B7).
    const stuck = parseFloat(style.top);
    const at = card.getBoundingClientRect().top;
    if (!card.classList.contains('dialog') && Number.isFinite(stuck) && at > stuck) limit -= at - stuck;
    const room = limit - (card.scrollHeight - pager.offsetHeight);
    const pageHeight = Math.max(room, 1);
    const pages = pagesOf(blocks, measures, pageHeight);
    const pieceHeight = (x: PagePiece, first: boolean) => {
      const m = measures[x.block];
      const gapAbove = first ? 0 : (m?.gap ?? 0);
      if (!m) return 0;
      if (!('parts' in m)) return gapAbove + m.height;
      const head = x.continued ? (m.continuedHead ?? m.head ?? 0) : x.from === 0 ? (m.head ?? 0) : 0;
      return gapAbove + head + sum(m.parts.slice(x.from, x.to));
    };
    const tallest = Math.min(pageHeight, Math.max(0, ...pages.map((page) => sum(page.map((x, n) => pieceHeight(x, n === 0))))));
    setLaid({ pages, measures, tallest: Math.ceil(tallest) });
    // Laid again (a size change): the page holding the line that was at the top.
    if (top.current) setAt(pageOf(pages, top.current));
  }, [blocks, header]);

  useLayoutEffect(() => {
    lay();
    let wait = 0;
    const again = () => {
      cancelAnimationFrame(wait);
      wait = requestAnimationFrame(lay);
    };
    window.addEventListener('resize', again);
    void document.fonts?.ready.then(again);
    return () => {
      cancelAnimationFrame(wait);
      window.removeEventListener('resize', again);
    };
  }, [lay, sheet]);

  const pages = laid?.pages ?? [];
  const count = pages.length;
  const turning = count > 1;
  // The first lay measures before the side chevrons' columns exist (they come with more than one page): once they do,
  // the pages are laid again at the width the words now have (the #764 review, V9), not only when the fonts are ready.
  useLayoutEffect(() => {
    if (turning && !sheet) lay();
  }, [turning, sheet, lay]);
  const shown = Math.min(at, Math.max(0, count - 1));
  const page = pages[shown] ?? [];
  useLayoutEffect(() => {
    top.current = page.length > 0 ? topOf(page) : null;
  });
  const turn = (to: number) => setAt(Math.max(0, Math.min(count - 1, to)));

  // A page's pieces, the header's labelled lines drawn as one grid.
  const drawn = (pieces: readonly (PagePiece | null)[], indices: readonly number[], measuring: boolean) => {
    const out: ReactNode[] = [];
    const heads = indices.filter((i) => i < header);
    if (heads.length > 0)
      out.push(
        <div key="header" data-block={heads[0]} className="spread-pages__header">
          {heads.map((i) => {
            const b = blocks[i]!;
            return b.kind === 'lead' ? (
              <Fragment key={i}>
                <span className="book-label">{b.lead}</span>
                <span>
                  <Words text={b.text} links={measuring ? undefined : links} />
                </span>
              </Fragment>
            ) : null;
          })}
        </div>,
      );
    indices.forEach((i, n) => {
      if (i < header) return;
      out.push(
        <div key={`${i}:${pieces[n]?.from ?? 0}`} data-block={i} className="spread-pages__block">
          <Block block={blocks[i]!} piece={pieces[n] ?? null} measure={laid?.measures[i]} level={level} links={links} measuring={measuring} />
        </div>,
      );
    });
    return out;
  };

  const side = (to: number, label: string, cls: string) =>
    to >= 0 && to < count ? (
      <button type="button" className={`button-secondary spread-pages__side ${cls}`} aria-label={label} onClick={() => turn(to)}>
        <Icon name="chevron" />
      </button>
    ) : (
      // None past either end: the chevron's place kept empty, so the words do not move (finding 23).
      <span className="spread-pages__side spread-pages__side--none" aria-hidden="true" />
    );
  const pageWords = turning ? (sheet ? `${shown + 1} of ${count}` : `Page ${shown + 1} of ${count}`) : null;

  return (
    <>
      <div ref={pagerRef} className={`spread-pages${turning && !sheet ? ' spread-pages--sides' : ''}`} style={sheet && turning && laid ? { minHeight: laid.tallest } : undefined}>
        {turning && !sheet && side(shown - 1, `Page ${shown}`, 'spread-pages__prev')}
        <div className="spread-pages__column">
          <div className="spread-pages__stack" aria-label={pageWords ? `${name}, ${pageWords}` : name} role="group">
            {laid ? drawn(page, page.map((x) => x.block), false) : null}
          </div>
          {/* Every block whole, out of sight, at the page's width: the measures the pages are made from. */}
          <div ref={measureRef} className="spread-pages__measure" aria-hidden="true" inert>
            <div className="spread-pages__stack">{drawn([], blocks.map((_, i) => i), true)}</div>
          </div>
        </div>
        {turning && !sheet && side(shown + 1, `Page ${shown + 2}`, 'spread-pages__next')}
      </div>
      {source && <p className="book-source spread-pages__source">{settingSourceLine(source)}</p>}
      <div className="dialog__actions spread-pages__foot">
        {pageWords &&
          (sheet ? (
            <span className="spread-pages__turn">
              {side(shown - 1, 'Previous page', 'spread-pages__prev')}
              <span className="spread-pages__count" aria-live="polite">
                {pageWords}
              </span>
              {side(shown + 1, 'Next page', 'spread-pages__next')}
            </span>
          ) : (
            <span className="spread-pages__count" aria-live="polite">
              {pageWords}
            </span>
          ))}
        {foot}
      </div>
    </>
  );
}
