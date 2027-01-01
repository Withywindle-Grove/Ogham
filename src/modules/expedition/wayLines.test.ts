// Which hidden ways a line of the book describes (BT7, #2437; 07 §3 `rows`), and the lines of a way in words. Invented
// places only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { namedLinesOf, waysOfLine, type PackEntry } from './wayLines.ts';

const PACK = 'pack-gull';
const entry = (kind: string, id: string, data: Record<string, unknown>, more: Partial<PackEntry> = {}): PackEntry => ({ packId: PACK, kind, packEntryId: id, name: String(data.name ?? id), data: { id, ...data }, ...more });
const text = (...blocks: Record<string, unknown>[]) => ({ gm: { text: { blocks } } });
const LOFT = entry('location', 'loft', { name: 'Net loft', key: '5', ...text({ id: 'gap', p: 'A gap behind the nets.' }) });
const CELLAR = entry('location', 'cellar', { name: 'Eel cellar', ...text({ id: 'steps', lead: 'Steps', text: 'They go up.' }) });
const way = (more: Record<string, unknown> = {}, id = 'gap-steps') => entry('route', id, { from: 'loft', to: 'cellar', type: 'secret', hidden: true, rows: { from: 'gap', to: 'steps' }, ...more });
const found = (entries: readonly PackEntry[], entryId = 'loft', rowId = 'gap') => waysOfLine(entries, PACK, { entryId, rowId }).map((w) => [w.route.id, w.farEnd, w.label]);

describe('the hidden ways of a line', () => {
  // Purpose: each end's line gives the way, with the other end in words for the log, its number before its name.
  it('finds the way from the line at each of its ends', () => {
    const entries = [LOFT, CELLAR, way()];
    expect(found(entries)).toEqual([['gap-steps', 'cellar', 'Eel cellar']]);
    expect(found(entries, 'cellar', 'steps')).toEqual([['gap-steps', 'loft', '5. Net loft']]);
    expect(waysOfLine(entries, PACK, { entryId: 'loft', rowId: 'gap' })[0]!.lines).toEqual([
      { entryId: 'loft', rowId: 'gap' },
      { entryId: 'cellar', rowId: 'steps' },
    ]);
  });

  // Purpose: a row's id is its place's own, so the same id in another place, or at the way's other end, is another line.
  it('goes by the place and the row together', () => {
    const entries = [LOFT, CELLAR, way()];
    expect(found(entries, 'cellar', 'gap')).toEqual([]);
    expect(found(entries, 'loft', 'steps')).toEqual([]);
    expect(found(entries, 'jetty', 'gap')).toEqual([]);
  });

  // Purpose: one line may describe two ways, and a way may name one line alone.
  it('gives every way of the line, in the pack’s order', () => {
    expect(found([LOFT, CELLAR, way({ rows: { from: 'gap' } }), way({ to: 'jetty', rows: { from: 'gap' } }, 'gap-jetty')])).toEqual([
      ['gap-steps', 'cellar', 'Eel cellar'],
      ['gap-jetty', 'jetty', ''],
    ]);
  });

  // Purpose: players have an open way already, so its line shows and hides nothing but itself; a way counts as hidden by the
  // same rule as the players' read (a secret type, or a part that the pack keeps for the GM); one that an update took out
  // of the pack, and one of another pack, are no ways here.
  it.each([
    ['an open way', way({ type: 'path', hidden: false }), 0],
    ['a way with no mark', way({ type: 'path', hidden: undefined }), 0],
    ['a secret way with no `hidden`', way({ hidden: undefined }), 1],
    ['a way whose end is kept for the GM', way({ type: 'path', hidden: undefined, gmOnly: ['to'] }), 1],
    ['a way with no `rows`', way({ rows: undefined }), 0],
    ['a way whose `rows` is no pair of ids', way({ rows: 'gap' }), 0],
    ['a way that is gone from the pack', { ...way(), removed: true }, 0],
    ['another pack’s way', { ...way(), packId: 'pack-other' }, 0],
  ])('%s', (_what, route, count) => {
    expect(found([LOFT, CELLAR, route])).toHaveLength(count);
  });

  // Purpose: a pack update may rename a place; the way that still writes the old id, and a place made under it, stay tied.
  it('follows a place that was renamed', () => {
    const renamed = entry('location', 'high-loft', { name: 'Net loft', replaces: ['loft'], ...text({ id: 'gap', p: 'A gap behind the nets.' }) });
    const entries = [renamed, CELLAR, way()];
    expect(found(entries, 'high-loft')).toEqual([['gap-steps', 'cellar', 'Eel cellar']]);
    expect(found(entries, 'loft')).toEqual([['gap-steps', 'cellar', 'Eel cellar']]);
    expect(found(entries, 'cellar', 'steps')).toEqual([['gap-steps', 'high-loft', 'Net loft']]);
  });

  // Purpose: the words go into a log line, so a key the pack keeps for the GM is not among them.
  it('leaves a number kept for the GM out of the words', () => {
    const kept = { ...LOFT, data: { ...LOFT.data, gmOnly: ['key'] } };
    expect(found([kept, CELLAR, way()], 'cellar', 'steps')).toEqual([['gap-steps', 'loft', 'Net loft']]);
  });
});

describe('the lines of a way in words', () => {
  // Purpose: the door's pop-up tells the GM which eye to tap: each line as its eye is named, with its place.
  it('names each line and its place', () => {
    expect(namedLinesOf([LOFT, CELLAR, way()], PACK, 'gap-steps')).toEqual([
      { line: 'A gap behind the nets.', place: 'Net loft' },
      { line: 'Steps', place: 'Eel cellar' },
    ]);
  });

  // Purpose: the words never send the GM to an eye that isn't there: a line the text lacks, a danger box and a table are
  // left out, and a way with no `rows` has no lines.
  it('leaves out a line that has no eye', () => {
    const danger = entry('location', 'loft', { name: 'Net loft', ...text({ id: 'gap', title: 'Danger', box: [{ p: 'It waits.' }], tap: { fight: ['bog-lurker'] } }) });
    const table = entry('location', 'cellar', { name: 'Eel cellar', ...text({ id: 'steps', table: { columns: ['Step'], rows: [['One']] } }) });
    expect(namedLinesOf([danger, table, way()], PACK, 'gap-steps')).toEqual([]);
    expect(namedLinesOf([LOFT, CELLAR, way({ rows: { from: 'gone' } })], PACK, 'gap-steps')).toEqual([]);
    expect(namedLinesOf([LOFT, CELLAR, way({ rows: undefined })], PACK, 'gap-steps')).toEqual([]);
    expect(namedLinesOf([LOFT, CELLAR], PACK, 'gap-steps')).toEqual([]);
  });
});
