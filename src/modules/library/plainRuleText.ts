// A rule a pack writes as plain words, a line each, set out as the book does (F-072, #1367): the pack check of 18 Dec
// found the encumbrance rule written this way, bare heading lines and a table whose cells are split by "|", and the
// Equipment rules page drew it as one run of words. Pure; no word of its own. Text in blocks (pf-18) is not read here.
import { plainLinks, styledWords } from './linkMarks.ts';
import type { RuleBlock } from '../expedition/placeRules.ts';

/** The "|" between two cells, never the one in a style mark (`[[mark:b|words]]`). */
const BAR = /\|(?![^[\]]*\]\])/;
/** A line of a table: it holds a "|" between cells. */
const isRow = (line: string) => BAR.test(line);
/** A table's rule line under its head ("---|---"), kept out. */
const isRule = (line: string) => /^[\s|:-]+$/.test(line);
/** A row's cells, trimmed; the empty first and last cells of an edged row ("| a | b |") left out. */
function cellsOf(line: string): string[] {
  const cells = line.split(BAR).map((c) => c.trim());
  if (cells[0] === '') cells.shift();
  if (cells.length > 0 && cells[cells.length - 1] === '') cells.pop();
  return cells;
}
/** At most this many words for a line to stand as a heading. */
const HEADING_WORDS = 8;
/**
 * A heading line: short, opening with a capital or a figure, ending with no mark a sentence or a clause ends with, and
 * with a line after it (a last line is never a heading: nothing stands under it).
 */
const isHeading = (line: string, next: string | undefined) =>
  next !== undefined && line.split(/\s+/).length <= HEADING_WORDS && /^[\p{Lu}\p{N}]/u.test(line) && !/[.!?:;,]$/.test(line);

/**
 * Plain words as blocks: each line a paragraph, a short bare line before others a heading, and each run of lines with
 * "|" in them a table, its first line the head row (a row shorter than the head filled with empty cells). A run of one
 * "|" line has no rows, so it stays a paragraph, as written. Link marks show as their labels; the book's
 * styles stay marked but in a heading (#2366). Nothing is dropped but
 * blank lines and a table's rule line.
 */
export function plainRuleBlocks(text: string): RuleBlock[] {
  const lines = text
    .split('\n')
    .map((line) => styledWords(line).trim())
    .filter((line) => line !== '');
  const blocks: RuleBlock[] = [];
  for (let at = 0; at < lines.length; ) {
    const line = lines[at]!;
    if (isRow(line)) {
      let end = at;
      while (end < lines.length && isRow(lines[end]!)) end += 1;
      const [head, ...rest] = lines.slice(at, end).filter((l) => !isRule(l));
      const columns = cellsOf(head ?? '');
      if (rest.length === 0) blocks.push({ kind: 'p', lead: '', text: line });
      else {
        const width = Math.max(columns.length, ...rest.map((r) => cellsOf(r).length));
        const pad = (cells: string[]) => [...cells, ...Array<string>(width - cells.length).fill('')];
        blocks.push({ kind: 'table', title: '', columns: pad(columns), rows: rest.map((r) => pad(cellsOf(r))) });
      }
      at = end;
      continue;
    }
    blocks.push(isHeading(plainLinks(line), lines[at + 1]) ? { kind: 'h', text: plainLinks(line) } : { kind: 'p', lead: '', text: line });
    at += 1;
  }
  return blocks;
}
