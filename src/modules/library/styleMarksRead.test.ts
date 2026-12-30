// The book's bold, italic and underlined words (#2365) and the readers that print plain words: the invented test pack is
// imported as it is and with its words marked, and each reader must give the same from both, so no mark can show where a
// screen draws plain words. Every name is invented.
import { describe, expect, it } from 'vitest';
import fixture from '../../../scripts/fixtures/pack-format-for-the-scene.fixture.json?raw';
import { bookCardTable, bookRowName } from '../expedition/bookCard.ts';
import { bookRowsOf } from '../expedition/bookRows.ts';
import { personHolds } from '../expedition/personHolds.ts';
import { readPlaceFacts } from '../expedition/placeFacts.ts';
import { composePackPlace } from '../expedition/placeFromPack.ts';
import { readPlaceRules } from '../expedition/placeRules.ts';
import { readTable, rowText } from '../expedition/tables.ts';
import { plainHook, readStoredHook } from './adventureHooks.ts';
import { linksIn, plainLinks, styledWords } from './linkMarks.ts';
import { magicRowsOf } from './magicRows.ts';
import type { PackEntry } from './packFile.ts';
import { readPackFile } from './packMarkdown.ts';
import { readRuleText, ruleTextLinks, ruleTextParagraphs } from './ruleText.ts';

/** The invented pack, with two links in its texts. */
const PACK = fixture
  .replace('Two bog lurkers wait', 'Two [[statBlock:sl-bog-lurker|bog lurkers]] wait')
  .replace('"Wren the lantern warden, wet', '"[[npc:sl-npc-wren|Wren]] the lantern warden, wet');

/** The fields whose words a pack may mark, in this pack. */
const TEXT = new Set(['text', 'p', 'list', 'statLine', 'trigger', 'effect', 'secrets', 'noticed', 'result', 'description', 'suits', 'pays', 'rows', 'notes']);
const LINK = /\[\[[A-Za-z]+:[^\]]*\]\]/g;
const STYLES = ['b', 'i', 'u', 'bi', 'bu', 'iu', 'biu'];
let marks = 0;
const marked = (words: string) => `[[mark:${STYLES[marks++ % STYLES.length]}|${words}]]`;

/** A text with a mark round each of its links, or, with none, round its first long word and its last. */
function styled(text: string): string {
  if (text.includes('[[')) return text.replace(LINK, (link) => marked(link));
  const words = [...text.matchAll(/(?<=^|\s)[A-Za-z]{3,}(?=[\s.,;:]|$)/g)];
  return [...new Set([words[0], words.at(-1)])].reduceRight((all, w) => (w ? `${all.slice(0, w.index)}${marked(w[0])}${all.slice(w.index + w[0].length)}` : all), text);
}

function withStyles(value: unknown, field = ''): unknown {
  if (typeof value === 'string') return TEXT.has(field) ? styled(value) : value;
  if (Array.isArray(value)) return value.map((v) => withStyles(v, field));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, withStyles(v, key)]));
}

function imported(pack: string): PackEntry[] {
  const read = readPackFile('sample.pack.json', pack);
  if (!read.ok) throw new Error(read.message);
  return read.pack.entries;
}

/** Every string in a value. */
const stringsIn = (value: unknown): string[] => (typeof value === 'string' ? [value] : value !== null && typeof value === 'object' ? Object.values(value).flatMap(stringsIn) : []);
const list = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? (value as Record<string, unknown>[]) : []);

/** What the readers of plain words give for a pack's entries. */
function plainReads(entries: PackEntry[]) {
  const read = entries.map((e) => ({ ...e, packId: 'sample', id: e.packEntryId }));
  const places = entries.filter((e) => e.kind === 'location');
  const tables = entries.filter((e) => e.kind === 'table');
  const people = read.filter((e) => e.kind === 'npc');
  return {
    paragraphs: places.map((e) => ruleTextParagraphs(readRuleText((e.data.gm as Record<string, unknown> | undefined)?.text).value)),
    links: places.map((e) => ruleTextLinks(readRuleText((e.data.gm as Record<string, unknown> | undefined)?.text).value)),
    rowNames: places.map((e) => bookRowsOf(e.data, entries).map(bookRowName)),
    tablesInText: places.map((e) => bookRowsOf(e.data, entries).map(({ block }) => bookCardTable(block, () => null))),
    pieces: places.map((e) => composePackPlace({ ...e, packId: 'sample' } as never, undefined, { packNotes: true })),
    watch: places.map((e) => readPlaceFacts(e.data).identity),
    ruleNames: places.map((e) => readPlaceRules(e.data).map((rule) => rule.name)),
    magic: [...places.flatMap((e) => list(e.data.treasure)), ...people.flatMap((e) => list(e.data.holds))].map(magicRowsOf),
    holds: people.map((e) => personHolds(e as never, read as never, ['sample'])),
    results: tables.map((e) => {
      const table = readTable(e.packEntryId, e.name, e.data)!;
      return table.rows.map((row) => rowText(table, row, null));
    }),
    hooks: entries.filter((e) => e.kind === 'adventureHook').map((e) => plainHook(readStoredHook(e))).map(({ name, text, pays }) => ({ name, text, pays })),
  };
}

describe('a pack with marked words, where the app prints plain words (#2365)', () => {
  const styledPack = JSON.stringify(withStyles(JSON.parse(PACK)));

  // Purpose: each reader of plain words gives the very same for the pack with marks as for the pack without, and no text
  // it gives holds a mark's signs. The marks were really there: more than fifty of them, some round a link.
  it('reads the same with the marks as without', () => {
    expect(styledPack.split('[[mark:').length).toBeGreaterThan(50);
    expect(styledPack.match(/\[\[mark:[biu]+\|\[\[/g)).toHaveLength(2);
    const plain = plainReads(imported(PACK));
    const styledReads = plainReads(imported(styledPack));
    expect(styledReads).toEqual(plain);
    expect(stringsIn(styledReads).filter((text) => text.includes('[['))).toEqual([]);
  });

  // Purpose: what every other caller is given is a text of a pack: each one gives its plain words and its links whatever
  // marks it holds, and a text with no mark at all comes back as it is written.
  it('gives each text its plain words and its links', () => {
    const before = stringsIn(JSON.parse(PACK));
    const after = stringsIn(JSON.parse(styledPack));
    expect(after.map(plainLinks)).toEqual(before.map(plainLinks));
    expect(after.map(linksIn)).toEqual(before.map(linksIn));
    const unmarked = before.filter((text) => !text.includes('[['));
    expect(unmarked.map(plainLinks)).toEqual(unmarked);
  });

  // Purpose (#2366): a reader that opens no link keeps the styles and turns each link into its label, one beside a mark
  // or inside one; a mark that never closes stays as written.
  it('gives a text its styles with its links as labels', () => {
    expect(styledWords('A [[npc:hamo|man]] mends [[mark:u|a [[item:net|net]] and a rope]].')).toBe('A man mends [[mark:u|a net and a rope]].');
    expect(styledWords('A [[item:net|net]], [[mark:b|torn')).toBe('A net, [[mark:b|torn');
    expect(styledWords('Plain.')).toBe('Plain.');
  });
});
