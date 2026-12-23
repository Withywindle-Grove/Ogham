// The gear mark (spec pack-tab-lists-and-rules, B1, ruled 2026-12-10; 07 "The gear mark"): one optional field, `rulesFor`,
// on any rule text a pack carries (a chapter's group, a rules part, a GM reference panel, or one entry of a panel), naming
// it as gear's rules: what Equipment rules sets out. From PF7 of spec pack-format-for-the-scene (#1563; P23) a second
// value, `"adventuring"`, names it as the setting's adventuring chapter, which the Adventure tile reads (the Scene build).
// From PLT6 of spec player-tab (#1829) a third, `"character"`, names it as a rule on making or advancing a character,
// with two fields beside it: `chapter` and `place`, where it stands (characterChapters.ts sets them out).
// The one home of its values; the pack reader (readParts, readGroups) and the pack checker (scripts/pack-reference.mjs,
// scripts/pack-additions.mjs, scripts/pack-character-rules.mjs) read it here. Pure.

/** The values the mark knows. */
export const RULES_FOR = ['gear', 'adventuring', 'character'] as const;
export type RulesFor = (typeof RULES_FOR)[number];

/** The values as a sentence names them: "gear", "adventuring" and "character". */
const MARKS = RULES_FOR.map((v) => `"${v}"`).join(', ').replace(/, ([^,]*)$/, ' and $1');

/** A mark as read: its value, or null (none, or one the app doesn't know, then with a note saying so). */
export function readRulesFor(raw: unknown): { value: RulesFor | null; note: string | null } {
  if (raw === undefined) return { value: null, note: null };
  const known = RULES_FOR.find((v) => v === raw);
  if (known) return { value: known, note: null };
  return { value: null, note: `rulesFor ${JSON.stringify(raw)} isn't a mark the app knows; the marks are ${MARKS}. It is read as no mark.` };
}

/** Whether a piece of a pack (its data as written) carries this mark. */
export const isRuleFor = (data: unknown, mark: RulesFor): boolean =>
  typeof data === 'object' && data !== null && readRulesFor((data as Record<string, unknown>).rulesFor).value === mark;

/** Where a rule on characters stands: its chapter (a group of the setting, by id or name) and its place in it, from 1. */
export interface CharacterPlace {
  chapter?: string;
  place?: number;
}

/** The mark of a piece of a pack with, on a rule on characters, where it stands. Only what is written right is kept. */
export interface RulesMark extends CharacterPlace {
  rulesFor?: RulesFor;
}

/** Reads a piece's mark from its data as written, with a note for each thing the app can't use. */
export function readRulesMark(data: Record<string, unknown>): { mark: RulesMark; notes: string[] } {
  const { value, note } = readRulesFor(data.rulesFor);
  if (!value) return { mark: {}, notes: note ? [note] : [] };
  const mark: RulesMark = { rulesFor: value };
  if (value !== 'character') return { mark, notes: [] };
  const notes: string[] = [];
  const chapter = typeof data.chapter === 'string' ? data.chapter.trim() : '';
  if (chapter) mark.chapter = chapter;
  else notes.push(`is marked rulesFor "character" but names no chapter, so it stands in none. Write "chapter", the setting's group it belongs to.`);
  if (typeof data.place === 'number' && Number.isSafeInteger(data.place) && data.place >= 1) mark.place = data.place;
  else if (data.place === undefined) notes.push('is marked rulesFor "character" but has no place, so it stands after those that have one. Write "place", a whole number from 1.');
  else notes.push(`has place ${JSON.stringify(data.place)}; a place in a chapter is a whole number from 1. It is read as none.`);
  return { mark, notes };
}
