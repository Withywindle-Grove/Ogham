// An adventure's timeline and premades (07 §10, §11; A-F1, A-F2) and a pack's changelog (07 §1, A-F7): spec
// adventure-format B3, ticket #374. The timeline and premades are read and checked, never stored: the importer leaves
// them out of the library with one note each ("kept in the pack; the app reads it later"), and the loops that play
// them store them. The changelog is read into the pack's meta (and kept in `extra`, so it is stored with the pack).
// Pure, shared by the app's importer (packFile.ts) and the pack checker, which prints the importer's warnings, so a
// shape is said once. Whether a premade's `classRef` and `itemRefs` resolve needs the stack: scripts/pack-premades.mjs.

/** The parts the reader knows and keeps out of the library. */
export const KEPT_PARTS = ['timeline', 'premades'] as const;

/** 07 §11's words for a premade's `use`. */
export const PREMADE_USES = ['replacement', 'retainer'] as const;

/** One line of `meta.changelog`: what changed in a version (07 §1). */
export interface ChangelogEntry {
  version: string;
  date: string;
  text: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const label = (entry: Record<string, unknown>, index: number) => words(entry.id) || words(entry.name) || `entry ${index + 1}`;
const isWhole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);
/** A reference to another pack's entry, "<meta.id>:<id>" (07 §13). */
const REF = /^[a-z0-9-]+:[a-z0-9-]+$/;
const shown = (value: unknown) => (typeof value === 'string' ? `"${value}"` : JSON.stringify(value));

function refNote(at: string, field: string, value: unknown, like: string): string[] {
  return typeof value === 'string' && REF.test(value.trim()) ? [] : [`${at}: ${field} ${shown(value)} isn't written "<pack id>:<id>", like "${like}".`];
}

function beatNotes(beat: Record<string, unknown>, index: number): string[] {
  const at = `timeline: "${label(beat, index)}"`;
  const notes: string[] = [];
  if (!(isWhole(beat.day) && beat.day >= 1)) notes.push(`${at}: day ${shown(beat.day)} isn't a whole number from 1; a beat falls on the adventure's day 1, 2, 3 and so on.`);
  if (!words(beat.gm)) notes.push(`${at} has no gm words; write what happens that day for the GM.`);
  return notes;
}

function premadeNotes(premade: Record<string, unknown>, index: number): string[] {
  const at = `premades: "${label(premade, index)}"`;
  const notes: string[] = [];
  // Missing class: freeform (07 §11), so a classRef left out or written null is none.
  if (premade.classRef !== undefined && premade.classRef !== null) notes.push(...refNote(at, 'classRef', premade.classRef, 'river-rules:lantern-warden'));
  if (premade.level !== undefined && !isWhole(premade.level)) notes.push(`${at}: level ${shown(premade.level)} isn't a whole number.`);
  if (premade.itemRefs !== undefined) {
    if (!Array.isArray(premade.itemRefs)) notes.push(`${at}: itemRefs should be a list of "<pack id>:<id>".`);
    else for (const ref of premade.itemRefs) notes.push(...refNote(at, 'itemRefs', ref, 'river-rules:rope-50ft'));
  }
  if (premade.use !== undefined) notes.push(...notesOnUse(at, premade.use));
  return notes;
}

const isUse = (value: unknown) => PREMADE_USES.includes(words(value) as (typeof PREMADE_USES)[number]);
const useWords = PREMADE_USES.map((u) => `"${u}"`);

/** A premade's `use`: one of 07 §11's words, or a list of them (AS-T2, #1099); each odd word is named. */
function notesOnUse(at: string, use: unknown): string[] {
  const oddWord = (value: unknown) => `${at}: use ${shown(value)} isn't one of ${useWords.join(' or ')}.`;
  if (!Array.isArray(use)) return isUse(use) ? [] : [oddWord(use)];
  if (use.length === 0) return [`${at}: use [] names no use; write ${useWords.join(', ')} or both.`];
  return use.filter((value) => !isUse(value)).map(oddWord);
}

const COUNT_WORDS: Record<(typeof KEPT_PARTS)[number], [string, string]> = { timeline: ['beat', 'beats'], premades: ['premade', 'premades'] };

/**
 * What the reader says about a file's timeline and premades: per part, one note that it is kept in the pack, then
 * each entry's shape as 07 §10 and §11 rule it. None when the file has neither.
 */
export function keptPartNotes(file: unknown): string[] {
  if (!isRecord(file)) return [];
  const notes: string[] = [];
  for (const part of KEPT_PARTS) {
    const value = file[part];
    if (value === undefined) continue;
    if (!Array.isArray(value)) {
      notes.push(`${part}: should be a list; it was left out.`);
      continue;
    }
    const [one, many] = COUNT_WORDS[part];
    notes.push(`${part}: ${value.length} ${value.length === 1 ? one : many}, kept in the pack; the app reads it later.`);
    value.forEach((entry, index) => {
      if (!isRecord(entry)) return notes.push(`${part}: entry ${index + 1} isn't an entry.`);
      notes.push(...(part === 'timeline' ? beatNotes(entry, index) : premadeNotes(entry, index)));
    });
  }
  return notes;
}

/** A date written 2026-12-01. */
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** `meta.changelog` as the pack gives it: each entry's version, date and words; what is off, in notes. */
export function readChangelog(value: unknown): { changelog: ChangelogEntry[]; notes: string[] } {
  if (value === undefined) return { changelog: [], notes: [] };
  if (!Array.isArray(value)) return { changelog: [], notes: ['meta.changelog: should be a list of { version, date, text }; it was left out.'] };
  const notes: string[] = [];
  const changelog: ChangelogEntry[] = [];
  value.forEach((raw, index) => {
    const at = `meta.changelog: entry ${index + 1}`;
    if (!isRecord(raw)) return notes.push(`${at} isn't an entry; it was left out.`);
    const entry = { version: words(raw.version), date: words(raw.date), text: words(raw.text) };
    if (!entry.version) notes.push(`${at} has no version.`);
    if (entry.date && !DATE.test(entry.date)) notes.push(`${at} has the date "${entry.date}"; write it like 2026-12-01.`);
    if (!entry.text) notes.push(`${at} has no text; say what changed.`);
    changelog.push(entry);
  });
  return { changelog, notes };
}
