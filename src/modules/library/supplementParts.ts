// A supplement's parts (sp-8, docs/specs/supplement-format.md; 07 "Supplements: parts, groups and pick lists"): a
// top-level `parts` list names each article's worth of a pack, with its kind (rules, toolkit or adventure), and any
// entry names its `part`. A toolkit or adventure part's entries exist in a campaign only while the part is allowed
// (the gate, `partOff`, read by optionGate.ts); a rules part's entries are never gated by it, its options are what
// switch. What "allowed" is in a campaign is spec C's (C01): given no allowed list, every part counts as allowed. A
// pack without `parts` reads as before. Pure; read alike by the importer and the checker (through packFile.ts).

import { ID } from './entryId.ts';

export type PartKind = 'rules' | 'toolkit' | 'adventure';
export const PART_KINDS: readonly PartKind[] = ['rules', 'toolkit', 'adventure'];

export interface SupplementPart {
  id: string;
  name: string;
  /** An unknown kind reads as `rules` (with a note), so its entries are never gated by the part. */
  kind: PartKind;
  group?: string;
  blurb?: string;
  notes?: string;
  source?: string;
  /** Words from PART_TAGS, kept as written (lb-17); no reader reads a tag yet. */
  tags?: string[];
  /** A toolkit part that starts allowed when the pack is attached (lb-3, lb-12). Kept only when `true`. */
  startsOn?: true;
}

/**
 * The closed list of a part's tags (lb-1, lb-27): which app area or kind of content a section feeds. The only home of
 * the list; the reader and the checker both reach it through `tagNotes` (One shared rule, one function).
 */
export const PART_TAGS: readonly string[] = [
  'Downtime', 'Settlement', 'Expedition Mode', 'Sequence of Play', 'Charter', 'Generator', 'Encounter Tables', 'Advice',
  'Knowledge', 'Rumours', 'Terminology', 'Multi-Modal', 'Character Creation', 'Advancement', 'Treasure', 'Bestiary',
  'Hirelings', 'Secret Roll', 'Holdings',
];

/** The words the list rejects, with the advice the rulings give (lb-27). */
const REJECTED_TAGS: Readonly<Record<string, string>> = {
  Rumors: 'write "Rumours"',
  'Encounter Table': 'write "Encounter Tables"',
  Places: 'write "Knowledge"',
  People: 'write "Knowledge"',
  Expedition: 'pick "Multi-Modal" or "Expedition Mode" by what the section is',
};

/**
 * What is off in a part's tags (A-D2), one note per tag: a word not on the list, with the listed word or the advice the
 * rulings give; a bracketed word (⚑ A-4, ruled at sitting B: written without brackets, read the same).
 */
export function tagNotes(tags: readonly string[]): string[] {
  const notes: string[] = [];
  for (const tag of tags) {
    const word = tag.trim();
    const bare = /^\[.*\]$/.test(word) ? word.slice(1, -1).trim() : word;
    if (PART_TAGS.includes(bare)) {
      if (bare !== word) notes.push(`the tag "${tag}" is written without brackets: "${bare}". It is read the same.`);
      continue;
    }
    const left = bare.split('=')[0]?.trim() ?? '';
    const advice = bare.includes('=')
      ? `write the word alone${PART_TAGS.includes(left) ? `: "${left}"` : ''}`
      : REJECTED_TAGS[bare];
    notes.push(advice ? `the tag "${tag}" isn't on the list; ${advice}.` : `the tag "${tag}" isn't on the list of 19 in 07 ("Supplements: parts, groups and pick lists").`);
  }
  return notes;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** A pack's `parts` list as parts, and what was off in it. Entries with no valid id, or twice, are left out, said once each. */
export function readParts(value: unknown): { parts: SupplementPart[]; notes: string[] } {
  const parts: SupplementPart[] = [];
  const notes: string[] = [];
  if (!Array.isArray(value)) return { parts, notes: ['parts: should be a list; left out.'] };
  value.forEach((raw, index) => {
    if (!isRecord(raw)) return notes.push(`parts: entry ${index + 1} isn't a part; left out.`);
    const id = text(raw.id);
    if (!ID.test(id)) return notes.push(`parts: entry ${index + 1} has no valid id (lowercase letters, digits and dashes); left out.`);
    if (parts.some((p) => p.id === id)) return notes.push(`parts: "${id}" appears twice; the second was left out.`);
    const name = text(raw.name) || id;
    const kind = PART_KINDS.find((k) => k === raw.kind) ?? 'rules';
    if (kind !== raw.kind) notes.push(`parts: "${name}" has kind ${JSON.stringify(raw.kind ?? null)}; the kinds are rules, toolkit and adventure. It is read as rules.`);
    const part: SupplementPart = { id, name, kind };
    for (const field of ['group', 'blurb', 'notes', 'source'] as const) if (text(raw[field])) part[field] = text(raw[field]);
    if (Array.isArray(raw.tags)) {
      const words = raw.tags.filter((t): t is string => typeof t === 'string');
      for (const t of raw.tags.filter((t) => typeof t !== 'string')) notes.push(`parts: "${name}" has a tag that isn't a word (${JSON.stringify(t)}); left out.`);
      part.tags = words;
      notes.push(...tagNotes(words).map((n) => `parts: "${name}": ${n}`));
    } else if (raw.tags !== undefined) notes.push(`parts: "${name}" has tags that aren't a list of words; left out.`);
    if (raw.startsOn === true) part.startsOn = true;
    else if (raw.startsOn !== undefined && raw.startsOn !== false) notes.push(`parts: "${name}" has startsOn ${JSON.stringify(raw.startsOn)}; it is true or false. It is read as false.`);
    parts.push(part);
  });
  return { parts, notes };
}

/** The part an entry names ('' for none). */
export const partOf = (data: Record<string, unknown>): string => text(data.part);

/** The campaign's parts for the gate: the packs' parts, and the ids allowed (none given: every part is allowed). */
export interface PartGate {
  parts: readonly SupplementPart[];
  allowed?: readonly string[];
}

/** The toolkit or adventure part that keeps this entry out of play ('' while it is in play by its part). */
export function partOff(data: Record<string, unknown>, gate: PartGate | undefined): string {
  const id = partOf(data);
  if (!id || !gate?.allowed) return '';
  const part = gate.parts.find((p) => p.id === id);
  if (!part || part.kind === 'rules') return '';
  return gate.allowed.includes(id) ? '' : id;
}

/** The ids of the parts that start allowed when the pack is attached: its toolkit parts marked `startsOn` (A-D1).
 * Loop 7 spec C writes them as the campaign's starting allowed list (docs/specs/supplement-switches.md). */
export const startingParts = (parts: readonly SupplementPart[]): string[] =>
  parts.filter((p) => p.kind === 'toolkit' && p.startsOn).map((p) => p.id);

/**
 * The checker's notes on a pack's parts (spec A, The checker): a part no entry names; an entry naming no part, or an
 * unknown one, when the pack has parts; an option a toolkit part holds (a toolkit holds no rules), or one an adventure
 * part holds that extends another option (an adventure's own rules stand alone, sp-13), or that has no `on` choice
 * (it keeps its default, #304 "B"); `meta.prefers` naming the pack itself; `startsOn` on a part that is not a toolkit,
 * or in a pack that is not a setting (A-D17). Entries are listed by the file part they came from.
 */
export function partNotes(
  parts: readonly SupplementPart[] | undefined,
  entries: readonly { key: string; name: string; kind: string; data: Record<string, unknown> }[],
  meta: { id: string; prefers: string; kind: string },
): string[] {
  const notes: string[] = [];
  if (meta.prefers && meta.id && meta.prefers === meta.id) notes.push(`meta.prefers names this pack itself ("${meta.id}"); name the setting it was written for.`);
  if (!parts) return notes;
  // startsOn (lb-12, A-D1): only a setting's toolkit parts start on; a supplement's start off (sp-3).
  for (const part of parts.filter((p) => p.startsOn)) {
    if (part.kind !== 'toolkit') notes.push(`parts: "${part.name}" is a ${part.kind} part, so startsOn means nothing there; only a toolkit part starts on.`);
    if (meta.kind !== 'setting') notes.push(`parts: "${part.name}" has startsOn, but this pack is not a setting; a supplement's parts start off.`);
  }
  const named = new Set(entries.map((e) => partOf(e.data)).filter(Boolean));
  for (const part of parts.filter((p) => !named.has(p.id))) notes.push(`parts: "${part.name}" is named by no entry, so it holds nothing.`);
  for (const entry of entries) {
    const id = partOf(entry.data);
    const part = parts.find((p) => p.id === id);
    if (!id) notes.push(`${entry.key}: "${entry.name}" names no part, though this pack has parts. Give it "part".`);
    else if (!part) notes.push(`${entry.key}: "${entry.name}" names the part "${id}", which isn't in this pack's parts.`);
    else if (entry.kind === 'option' && part.kind === 'toolkit') notes.push(`${entry.key}: "${entry.name}" is in "${part.name}", a toolkit part, which holds no rules. Put it in a rules part.`);
    else if (entry.kind === 'option' && part.kind === 'adventure' && text(entry.data.extends)) {
      notes.push(`${entry.key}: "${entry.name}" is in "${part.name}", an adventure part, but extends another option, so it isn't the adventure's own rule. Put it in a rules part.`);
    } else if (entry.kind === 'option' && part.kind === 'adventure' && !(Array.isArray(entry.data.choices) && entry.data.choices.some((c) => isRecord(c) && c.id === 'on'))) {
      // An adventure's own rule starts "on" with its adventure (sp-4); one with no `on` choice keeps its default (#304
      // ruled "B", 2026-11-30), and the checker says so.
      notes.push(`${entry.key}: "${entry.name}" is an adventure's own rule in "${part.name}" but has no "on" choice, so it stays at its default when the adventure is switched on. Give it an "on" choice to start it with the adventure.`);
    }
  }
  return notes;
}
