// A magic item as rows (PF5 of spec pack-format-for-the-scene, G-311; srp-5; 07 "A treasure entry's magic item, as a
// piece"). A `magicItem` (on a place's treasure line, a table row's treasure, a person's held line) may carry
// `properties: [{ id, text, lead? }]`, one property each in the book's words and order. The GM sees every row: the
// item's real name (the name row), then each property; the Scene build stores which the GM has shown. Until the name
// row is shown, players read the thing as found: the line's own `text` (the face name). No fallback for old packs: a
// magic item with no `properties` has no rows (the spec's "How this loop is cut").
// Pure, shared by the app (placeFromPack.ts reads `magicWordsOf`) and the pack checker (scripts/pack-magic-rows.mjs).
import { plainLinks } from './linkMarks.ts';

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** One row of a magic item: the name row (`kind: 'name'`, id '') or a property row, with its id and its lead ('' for none). */
export interface MagicRow {
  kind: 'name' | 'property';
  id: string;
  text: string;
  lead: string;
}

/** A magic item's rows, for the GM, and the thing's face name, for the players. */
export interface MagicRows {
  face: string;
  rows: MagicRow[];
}

/**
 * The properties a reader can show, in the pack's order: each with an id and words, the first of a repeated id kept
 * (pack:check names the rest).
 */
export function magicPropertiesOf(magic: Record<string, unknown>): MagicRow[] {
  const seen = new Set<string>();
  const out: MagicRow[] = [];
  for (const property of Array.isArray(magic.properties) ? magic.properties : []) {
    if (!isObject(property)) continue;
    const id = text(property.id);
    const words = plainLinks(text(property.text));
    if (!id || !words || seen.has(id)) continue;
    seen.add(id);
    out.push({ kind: 'property', id, text: words, lead: plainLinks(text(property.lead)) });
  }
  return out;
}

/**
 * What a magic item does, in words: its `text`, or with `text` left out its properties' words joined by a space (a
 * reader of the old shape: the place's piece, the hoard, a held line). '' for neither.
 */
export function magicWordsOf(magic: Record<string, unknown>): string {
  return plainLinks(text(magic.text)) || magicPropertiesOf(magic).map((p) => p.text).join(' ');
}

/**
 * The rows of the magic item a line carries (`line.magicItem`): the name row, then each property row, with the line's
 * `text` as the face name. Null when the line carries no magic item, or one with no name or no property to show.
 */
export function magicRowsOf(line: Record<string, unknown>): MagicRows | null {
  const magic = isObject(line.magicItem) ? line.magicItem : null;
  const name = magic ? plainLinks(text(magic.name)) : '';
  const properties = magic ? magicPropertiesOf(magic) : [];
  if (!name || properties.length === 0) return null;
  return { face: plainLinks(text(line.text)), rows: [{ kind: 'name', id: '', text: name, lead: '' }, ...properties] };
}
