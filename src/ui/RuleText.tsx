// A rule's text in the book's words, set out as the pack gives it (paragraphs with their bold lead-ins, sub-headings,
// lists, a titled table, a boxed aside, the source line); nothing written by the app. Made for a place's rules (December
// dec-7 piece 3; #783) and moved here to be shared (dec-8 B, mm-12: the Magic tab's opened spell).
// A trait's note in blocks (tfb-5, row C9) is drawn here too, inside its entry (`EntryPanel`, src/ui/creation.tsx).
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { blocksOfRead, type RuleBlock, type TableOf } from '../modules/expedition/placeRules.ts';
import { leadWords, type RuleTextBlocks } from '../modules/library/ruleText.ts';
import { StyledWords } from './BookMarks.tsx';
import { ownLevelRow, YOUR_LEVEL } from './ownLevelRow.ts';
import './RuleText.css';

/**
 * A rule's text as its book sets it out; every block drawn, nothing dropped (mc-34). Given its drawn `blocks`, or a
 * `text` the shared reader read (readRuleText or readTraitNote, src/modules/library/ruleText.ts), turned into blocks by
 * `blocksOfRead`; with `tableOf`, a table the text names by id draws where it stands from the tables the viewer's
 * setting holds (pp-9). `className` adds the host's spacing (an entry's paragraph gap in the book format).
 * `marked`: a lead-in paragraph is a special case, with the book's red pointer before it (a spell's and a power's pop-up;
 * page 104). `marked="ability"` (#2536; an ability's pop-up): as the open book sets it out, so a lead-in that ends with a
 * colon is a red label with no pointer, and a list has the pointer, with a roll result that starts an item in bold.
 * `level`: the character's own, whose row in a level table is bold (`ownLevelRow`, #2530).
 * The book's bold, italic and underlined words print as the book has them (#2366).
 * A table wider than its box is a stop for the keyboard (`TableBox`, #1952).
 */
export function RuleText(props: { blocks: readonly RuleBlock[]; marked?: boolean | 'ability'; level?: number | undefined; className?: string } | { text: RuleTextBlocks; tableOf?: TableOf; className?: string }) {
  const blocks = 'blocks' in props ? props.blocks : blocksOfRead(props.text, props.tableOf);
  const marked = 'marked' in props && props.marked;
  const level = 'level' in props ? props.level : undefined;
  return <div className={['rule-text', marked && 'rule-text--marked', props.className].filter(Boolean).join(' ')}>{blocks.map((block, i) => ruleBlock(block, i, marked === 'ability', level))}</div>;
}

/** What a roll gives, at the start of a list's item: "8 or lower:", "9–17:", "18+:". */
const ROLL_RESULT = /^\d+(?:\s*[-–]\s*\d+|\s+or\s+\p{L}+|\+)?:/u;

function rollResultFirst(item: string): ReactNode {
  const result = ROLL_RESULT.exec(item)?.[0];
  return result ? (
    <>
      <strong>{result}</strong>
      <StyledWords>{item.slice(result.length)}</StyledWords>
    </>
  ) : (
    <StyledWords>{item}</StyledWords>
  );
}

/**
 * A table's box, which scrolls sideways where the table is wider than it. Only then is it a stop for the keyboard, so the
 * arrows can scroll it (#1947, #1952): a table that fits needs no stop, and one more stop is one more key for a reader.
 * Measured again when the box or its table changes size. `data-scroll-stop` tells a pop-up not to open on it (Dialog).
 */
function TableBox({ title, children }: { title?: string | undefined; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWide(el.scrollWidth > el.clientWidth + 1);
    measure();
    const watch = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    watch?.observe(el);
    if (el.firstElementChild) watch?.observe(el.firstElementChild);
    return () => watch?.disconnect();
  }, []);
  return (
    <div ref={box} className="rule-text__table-wrap" {...(wide ? { role: 'region', 'aria-label': title || 'Table', tabIndex: 0, 'data-scroll-stop': '' } : {})}>
      {children}
    </div>
  );
}

/**
 * One block. A boxed aside (pf-18 `box`; mockup december/01 frame 7b, approved 2026-11-12) is a bordered box inside the
 * text, its title bold and its blocks in the text face; a numbered list keeps its numbers.
 */
function ruleBlock(block: RuleBlock, i: number, ability = false, level?: number) {
  if (block.kind === 'h') return <h4 key={i} className="rule-text__heading">{block.text}</h4>;
  if (block.kind === 'list') {
    const Items = block.numbered ? 'ol' : 'ul';
    return (
      <Items key={i} className={ability && !block.numbered ? 'rule-text__list rule-text__list--pointers' : 'rule-text__list'}>
        {block.items.map((item, j) => (
          <li key={j}>{ability ? rollResultFirst(item) : <StyledWords>{item}</StyledWords>}</li>
        ))}
      </Items>
    );
  }
  if (block.kind === 'box')
    return (
      <div key={i} className="rule-text__box">
        {block.title && <p className="rule-text__box-title">{block.title}</p>}
        {block.blocks.map((inner, j) => ruleBlock(inner, j, ability, level))}
      </div>
    );
  if (block.kind === 'source') return <p key={i} className="rule-text__source">{block.text}</p>;
  if (block.kind === 'table') {
    const own = ownLevelRow(block, level);
    return (
      <TableBox key={i} title={block.title}>
        <table className={block.byRoll ? 'rule-text__table rule-text__table--by-roll' : 'rule-text__table'}>
          {block.title && <caption>{block.title}</caption>}
          {block.columns.some(Boolean) && (
            <thead>
              <tr>
                {block.columns.map((c, j) => (
                  <th key={j} scope="col">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {block.rows.map((row, j) => (
              <tr key={j} className={j === own ? 'rule-text__own' : undefined}>
                {row.map((cell, k) => (
                  <td key={k}>
                    <StyledWords>{cell}</StyledWords>
                    {j === own && k === 0 && <span className="visually-hidden">{YOUR_LEVEL}</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </TableBox>
    );
  }
  if (ability && block.lead.endsWith(':'))
    return (
      <p key={i} className="rule-text__p">
        <span className="book-label">{block.lead}</span> <StyledWords>{block.text}</StyledWords>
      </p>
    );
  return (
    <p key={i} className={block.lead ? 'rule-text__p rule-text__p--lead' : 'rule-text__p'}>
      {block.lead && <strong>{`${leadWords(block.lead, block.asPrinted)} `}</strong>}
      <StyledWords>{block.text}</StyledWords>
    </p>
  );
}
