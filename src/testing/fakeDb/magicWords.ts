// The words of a magic item on the stand-in: its real name, the plain name players read for it, and a text with real names
// covered (#1665, #1960, #2027, #2028; …_fix_2027_names_in_shown_rows.sql). Used by magicRows.ts alone, which says which
// functions of the database these copy.
import { startsUnidentified } from '../../modules/characters/play.ts';
import { plainLinks } from '../../modules/library/linkMarks.ts';
import type { MagicTables } from './magicRows.ts';

type Row = Record<string, unknown>;

export const isObject = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const words = (value: unknown): string => (typeof value === 'string' ? plainLinks(value).trim() : '');
export const nameOf = (line: unknown): string => (isObject(line) && isObject(line.magicItem) ? words(line.magicItem.name) : '');
/** The bare item id a line of a pack names: its `itemId`, or an `itemRef` with its pack dropped. */
export const itemIdOf = (line: unknown): string => (isObject(line) ? words(line.itemId) || words(line.itemRef).replace(/^[^:]*:/, '').trim() : '');

/** private.magic_face: the line's own words, else the plain item's name, else its look when the name is the GM's. */
export function faceOf(tables: MagicTables, line: unknown, pack: unknown): string {
  if (!isObject(line)) return 'an item';
  const ref = words(line.itemRef);
  const refPack = !words(line.itemId) && ref.includes(':') ? ref.slice(0, ref.indexOf(':')).trim() : null;
  const campaignsOf = (id: unknown) => tables.campaign_packs.filter((c) => c.pack_id === id).map((c) => c.campaign_id);
  const beside = (id: unknown, other: unknown) => campaignsOf(id).some((c) => campaignsOf(other).includes(c));
  const metaId = (id: unknown) => {
    const meta = tables.packs.find((p) => p.id === id)?.extra_meta;
    return isObject(meta) ? words(meta.id) : '';
  };
  // private.entry_whole and private.unidentified_where_used: the GM's own part too, and the categories where its pack is played.
  const secret = (item: Row): Row | null => {
    const whole: Row = { ...(item.data as Row), ...(tables.library_entry_secrets.find((s) => s.id === item.id)?.data as Row | undefined) };
    const rulesSets = tables.library_entries.filter((e) => e.kind === 'rulesSet' && isObject(e.data) && beside(e.pack_id, item.pack_id)).map((e) => e.data as Row);
    return startsUnidentified(whole, rulesSets) ? whole : null;
  };
  // The line's own pack first; of two packs with one meta.id, the one that keeps the name for the GM is believed.
  const [found] = tables.library_entries
    .filter((e) => e.kind === 'item' && e.pack_entry_id === itemIdOf(line) && (refPack === null ? e.pack_id === pack : metaId(e.pack_id) === refPack && (e.pack_id === pack || beside(e.pack_id, pack))))
    .map((item) => ({ item, kept: secret(item) }))
    .sort((a, b) => Number(b.item.pack_id === pack) - Number(a.item.pack_id === pack) || Number(b.kept !== null) - Number(a.kept !== null) || String(a.item.pack_id).localeCompare(String(b.item.pack_id)));
  return words(line.text) || words(found?.kept ? found.kept.appearsAs : found?.item.name) || 'an item';
}

/** A magic item's real name in a row's words, and the plain name players read for it. */
export interface Named {
  name: string;
  face: string;
}

/** private.name_pattern: a name in any case, any spaces, either apostrophe, never inside a longer word. */
export const patternOf = (name: string): RegExp =>
  new RegExp(`(?<![\\p{L}\\p{N}_])${name.trim().replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/['’]/g, "['’]").replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}_])`, 'giu');

/** Whether these words say a name. */
export const says = (said: unknown, name: string): boolean => JSON.stringify(masked(said, patternOf(name), '')) !== JSON.stringify(said);

/**
 * private.words_masked: every string of `value` with the name's finds replaced. One that holds a mark (#2367) is searched
 * with each mark's two ends as a word's end, then as plain words; with a find it goes out as plain words.
 */
// mirrors: private.words_masked from 20270102000110_text_2367_marks_for_players.sql
export function masked(value: unknown, pattern: RegExp, face: string): unknown {
  if (typeof value === 'string') {
    if (!value.includes('[[mark:')) return value.replace(pattern, () => face);
    const ends = value.replace(/\[\[mark:[biu]+\|([^\][|]*)\]\]/g, '\u0003$1\u0003');
    const once = ends.replace(pattern, () => face);
    const plain = once.replaceAll('\u0003', '');
    const twice = plain.replace(pattern, () => face);
    return once === ends && twice === plain ? value : twice;
  }
  if (Array.isArray(value)) return value.map((v) => masked(v, pattern, face));
  return isObject(value) ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, masked(v, pattern, face)])) : value;
}

/** private.names_covered: each name by its plain name, the longest first: one may hold another. */
export const covered = (said: Row, hidden: readonly Named[]): Row =>
  [...hidden].sort((a, b) => b.name.length - a.name.length || a.name.localeCompare(b.name)).reduce((now, one) => masked(now, patternOf(one.name), one.face) as Row, said);
