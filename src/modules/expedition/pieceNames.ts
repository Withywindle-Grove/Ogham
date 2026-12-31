// The pack's ids in a piece's GM-only facts (plan dec-scene-quickfix Q7; F20 c, F21 b). `composePackPlace` writes three
// shapes into those columns: a treasure's "<value>, Item: <item id>", a person's "NPC: <npc id>", and a creature's
// "<stat block id> ×<count> (<note>)". The stored words keep the id. Only those three shapes are read.

export type NamedKind = 'item' | 'npc' | 'statBlock';
export interface GmFacts {
  value: string;
  trigger: string;
  statLine: string;
}
const ID = '[a-z0-9][a-z0-9_.-]*';
const ITEM = new RegExp(`(^|, )Item: (${ID})$`);
const NPC = new RegExp(`^NPC: (${ID})$`);
// The stat block's id first, then nothing, its count or its note.
const CREATURE = new RegExp(`^(${ID})(?=$| ×| \\()(.*)$`);

/** What a pack's creature line says for a creature it names in no pack of its own (`creatureWordsOf`): no id stands in it. */
export const UNNAMED_CREATURE = 'a creature';

// The count after a creature's id (or those words): every word up to the note in brackets, so "1d4 × 10" is never read as "1d4".
const COUNT = new RegExp(`^(?:${UNNAMED_CREATURE}|\\S+) ×(.+?)(?: \\(.*)?$`);
/** How many a creature's stored line says: "reed-ferryman ×3 (asleep)" → "3", "reed-ferryman ×1d4 × 10" → "1d4 × 10"; null with none. */
export const countInLine = (statLine: string): string | null => COUNT.exec(statLine)?.[1] ?? null;

// The note in brackets that ends such a line.
const NOTE = new RegExp(`^(?:${UNNAMED_CREATURE}|\\S+)(?: ×[^(]+)? \\((.+)\\)$`);
/** The note a creature's stored line says: "reed-ferryman ×3 (asleep)" → "asleep"; null with none. */
export const noteInLine = (statLine: string): string | null => NOTE.exec(statLine.trim())?.[1] ?? null;

/** The ids a piece's GM facts name, each with the kind of entry it names. */
export function idsInFacts(gm: GmFacts): { kind: NamedKind; id: string }[] {
  const found: { kind: NamedKind; id: string }[] = [];
  const item = ITEM.exec(gm.value);
  if (item) found.push({ kind: 'item', id: item[2]! });
  const npc = NPC.exec(gm.statLine);
  if (npc) found.push({ kind: 'npc', id: npc[1]! });
  else {
    const creature = CREATURE.exec(gm.statLine);
    if (creature) found.push({ kind: 'statBlock', id: creature[1]! });
  }
  return found;
}

/**
 * Of a place's lines of one person or one hoard, the one the GM's taps mean (#2468): a line shown to this group now, else one shown
 * at any time where `before` holds its id (#2672; `loadShownBefore`), else the first. An Update may leave the book's new line, hidden,
 * before the older words that were shown. Null with no line.
 */
export const shownLineFirst = <P extends { id: string; shown: boolean }>(lines: readonly P[], before?: ReadonlySet<string>): P | null =>
  lines.find((p) => p.shown) ?? lines.find((p) => before?.has(p.id)) ?? lines[0] ?? null;

/**
 * An entry of the packs by its ref (sf-6b): one the place's book or a piece names, by
 * `<kind>/<id>` (`ref`), with its name (never its id) and its detail as the card draws it (null: not in your packs).
 */
export interface HandLine<D> {
  ref: string;
  kind: NamedKind;
  name: string;
  detail: D | null;
}
/** Whether a pack entry's kind is one a line names (a stat block, a character, a thing). */
export const isNamedKind = (kind: string): kind is NamedKind => kind === 'statBlock' || kind === 'npc' || kind === 'item';
