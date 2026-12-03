// A source as a list of pages (07 §12, A-F6; spec adventure-format B3, ticket #374): one function, sourceWords, gives
// the words to show, and every reader that shows a source today calls it. Invented packs only.
import { describe, expect, it } from 'vitest';
import { sourceLine } from './describe.ts';
import { buildReference } from './gmReference.ts';
import { readOptions } from './options.ts';
import { readPackMaps } from './packMaps.ts';
import { sourceWords, titledData } from './sourceTitles.ts';

describe('sourceWords', () => {
  // Purpose: a page written as words reads exactly as today, and a list of pages reads as one line, in the pack's order.
  it('gives "p. 12" for a string and "p. 12, p. 40" for a list', () => {
    expect(sourceWords('p. 12')).toBe('p. 12');
    expect(sourceWords('  p. 12 ')).toBe('p. 12');
    expect(sourceWords(['p. 12', 'p. 40'])).toBe('p. 12, p. 40');
  });

  // Purpose: nothing to show gives no words: no source, blanks, and anything in a list that isn't words are passed over.
  it('gives nothing for no source, and passes over what is not words', () => {
    expect(sourceWords(undefined)).toBe('');
    expect(sourceWords('  ')).toBe('');
    expect(sourceWords([])).toBe('');
    expect(sourceWords(['p. 12', 40, ' ', null])).toBe('p. 12');
    expect(sourceWords(12)).toBe('');
  });
});

describe('every reader that shows a source calls sourceWords', () => {
  const nameOf = () => undefined;

  // Purpose: the foot of the entry description (a stat block's too) shows a list of pages as one line.
  it('the entry description', () => {
    expect(sourceLine(['p. 12', 'p. 40'], 'Mill', nameOf)).toBe('From your setting: Mill, p. 12, p. 40');
    expect(sourceLine('p. 12', 'Mill', nameOf)).toBe('From your setting: Mill, p. 12');
  });

  // Purpose: a book's code in each page of a list still reads as the book's title (07 meta.sourceTitles).
  it("titles each page of a list with the book's name", () => {
    const titles = { sm: 'The Sunken Mill' };
    const data = titledData({ source: ['sm p. 12', 'sm p. 40'] }, titles);
    expect(data.source).toEqual(['The Sunken Mill, p. 12', 'The Sunken Mill, p. 40']);
  });

  // Purpose: the GM reference shows a table's list of pages as one line.
  it('the GM reference', () => {
    const table = { packId: 'mill', kind: 'table' as const, packEntryId: 'sm-wheel', name: 'The wheel turns', data: { die: 'd6', rows: [{ min: 1, max: 6, result: 'Creak' }], source: ['p. 12', 'p. 40'] } };
    const [book] = buildReference([{ packId: 'mill', name: 'The Sunken Mill', shortName: 'Mill', kind: 'adventure' }], [table]);
    const entry = book!.panels.flatMap((p) => p.entries).find((e) => e.heading === 'The wheel turns');
    expect(entry?.source).toBe('p. 12, p. 40');
  });

  // Purpose: an optional rule's row shows its list of pages as one line.
  it('the option rows', () => {
    const [rule] = readOptions([{ kind: 'option', packEntryId: 'wheel', name: 'The wheel', data: { source: ['p. 12', 'p. 40'], choices: [{ id: 'on', name: 'Yes' }] } }]);
    expect(rule?.source).toBe('p. 12, p. 40');
  });

  // Purpose: a map's source keeps a list of pages as one line.
  it("the map's source", () => {
    const file = { locations: [{ id: 'sm-mill', name: 'The mill' }], images: [{ id: 'sm-map', type: 'map', file: 'maps/mill.webp', title: 'The mill', alt: 'A mill on a weir', locationIds: ['sm-mill'], source: ['p. 12', 'p. 40'] }] };
    expect(readPackMaps(file).maps[0]?.source).toBe('p. 12, p. 40');
  });
});
