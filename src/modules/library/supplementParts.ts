// A supplement's parts (sp-8, docs/specs/supplement-format.md; 07 "Supplements: parts, groups and pick lists"): a
// top-level `parts` list names each article's worth of a pack, with its kind (rules, toolkit or adventure), and any
// entry names its `part`. A toolkit or adventure part's entries exist in a campaign only while the part is allowed
// (the gate, `partOff`, read by optionGate.ts); a rules part's entries are never gated by it, its options are what
// switch. What "allowed" is in a campaign is spec C's (C01): given no allowed list, every part counts as allowed. A
// pack without `parts` reads as before. Pure; read alike by the importer and the checker (through packFile.ts).

import { ID } from './entryId.ts';
import { readRulesFor, type RulesFor } from './rulesFor.ts';
import type { RuleSource } from './ruleGroups.ts';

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
  /** The gear mark (B1, rulesFor.ts): its rules are gear's rules. Kept only when known. */
  rulesFor?: RulesFor;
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

/**
 * The closed list of a stat block's kinds (A-D7; ⚑ A-3, ruled 2026-12-01; C-F7, G-135): which kinds of creature a spell
 * may later reach. The only home of the list, beside the tags'; the reader and the checker both reach it through
 * `kindNotes` (One shared rule, one function). Nothing in the app reads a block's kinds yet: the magic loop will.
 */
export const STAT_BLOCK_KINDS: readonly string[] = [
  'undead', 'person', 'mortal', 'fairy', 'demi-fey', 'animal', 'reptile', 'snake', 'fish', 'bird', 'bug', 'plant',
  'fungus', 'ooze', 'construct', 'enchanted', 'dragon', 'monstrosity', 'demon', 'elemental', 'lycanthrope', 'shapechanger',
];

/** A word a book uses, read as the listed word, with a note naming it (07 "### statBlocks", Folds). */
const KIND_FOLDS: Readonly<Record<string, string>> = {
  ghost: 'undead', ghostly: 'undead', spectral: 'undead', phantom: 'undead', 'spirit of the dead': 'undead',
  human: 'person', demihuman: 'person', humanoid: 'person', 'human-like': 'person',
  beast: 'animal', mammal: 'animal',
  serpent: 'snake',
  insect: 'bug', arachnid: 'bug', vermin: 'bug',
  fungi: 'fungus', mould: 'fungus',
  slime: 'ooze', jelly: 'ooze', pudding: 'ooze',
  golem: 'construct', 'living statue': 'construct',
  wyrm: 'dragon', drake: 'dragon',
  devil: 'demon', fiend: 'demon', daemon: 'demon',
  'were-beast': 'lycanthrope',
  'shape changer': 'shapechanger',
  fae: 'fairy', fey: 'fairy',
  'fantastic creature': 'monstrosity', 'fantastic monster': 'monstrosity',
};

/** Words 07 names as not kinds, with why (07 "### statBlocks", Not kinds). */
const NOT_KINDS: Readonly<Record<string, string>> = {
  summoned: 'being summoned is a state the app knows, not a kind',
  living: 'it names no kind',
  incorporeal: 'it is a trait; put it in tags',
  swarm: 'it is a trait; put it in tags',
  regenerating: 'it is a trait; put it in tags',
  'spell-caster': 'it is a trait; put it in tags',
  giant: 'it is a size, not a kind',
  large: 'it is a size, not a kind',
  monster: 'it fits any kind',
  creature: 'it fits any kind',
};

/** The listed word a block's kind is read as ('' when it is neither on the list nor a fold). */
export const kindOf = (word: string): string => {
  const bare = word.trim().toLowerCase();
  return STAT_BLOCK_KINDS.includes(bare) ? bare : (KIND_FOLDS[bare] ?? '');
};

/**
 * What is off in a stat block's kinds (A-D7, A-D17), one note per word: a fold (read as the listed word), a word 07
 * names as not a kind, or a word off the list (kept as written; no spell will reach it). A listed word draws none.
 */
export function kindNotes(kinds: readonly string[]): string[] {
  const notes: string[] = [];
  for (const word of kinds) {
    const read = kindOf(word);
    if (read === word) continue;
    if (read) notes.push(`the kind "${word}" is read as "${read}"; write "${read}".`);
    else {
      const why = NOT_KINDS[word.trim().toLowerCase()];
      notes.push(why ? `"${word}" isn't a kind: ${why}.` : `the kind "${word}" isn't on the list of ${STAT_BLOCK_KINDS.length} in 07 ("statBlocks").`);
    }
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
    const mark = readRulesFor(raw.rulesFor);
    if (mark.value) part.rulesFor = mark.value;
    if (mark.note) notes.push(`parts: "${name}": ${mark.note}`);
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

/** The ids of the parts that start allowed when the pack is attached: a setting's toolkit parts marked `startsOn` (A-D1);
 * none in a pack of another kind, whose parts start off (sp-3; review finding 5). `packKind` is the pack's `meta.kind`.
 * Read by the campaign's allowed state (campaignAllowed.ts `allowedParts`), which allows them until "off" is stored. */
export const startingParts = (parts: readonly SupplementPart[], packKind: string): string[] =>
  packKind === 'setting' ? parts.filter((p) => p.kind === 'toolkit' && p.startsOn).map((p) => p.id) : [];

/**
 * Whether a pack is the setting itself, not an add-on to one: of kind `setting` and needing no other pack (no
 * `meta.requires`). Only the setting itself is headed "The setting."; an add-on
 * reads "Written for <setting>." (Q3 of the sitting of 4 December: "the app tells an add-on by the pack it needs").
 */
export const isSetting = (source: Pick<RuleSource, 'kind' | 'supplement'>): boolean => source.kind === 'setting' && (source.supplement?.requires?.length ?? 0) === 0;

/**
 * Whether a pack is written for no other: the setting itself, and not a pack that names its setting by `prefers` alone
 * (sp-9). Only such a pack starts its own pick lists allowed and names a pick-one's first choice; a `prefers`-only pack
 * headed "The setting." by Q3 still starts its lists off, as a supplement's (sp-3; ruled "Keep as add-on", 4 December).
 */
export const writtenForNone = (source: Pick<RuleSource, 'kind' | 'supplement'>): boolean => isSetting(source) && !source.supplement?.writtenFor;

/**
 * Whether a pack draws in its book's chapters (settingChapters.ts): any pack of kind `setting` with parts, the setting
 * itself or an add-on to it (Q3 of the sitting of 4 December); a supplement of another kind keeps page 56's group.
 */
export const inChapters = (source: Pick<RuleSource, 'kind' | 'supplement'>): boolean => source.kind === 'setting' && (source.supplement?.parts.length ?? 0) > 0;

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
