// What stands pinned at the right of the new Player tab (#1837; ptb-22 to ptb-24): the side and the order are
// `placePins`'; here each pin becomes its tile's words and what its tap opens. Pure.
import { placePins, type PinnableAbility } from '../../modules/characters/pinPlaces.ts';
import { everySkill, type Skill } from '../../modules/characters/play.ts';
import { referencePinKey, type Pin } from '../../modules/characters/playState.ts';
import { skillPercent } from '../../modules/characters/skillPercent.ts';
import type { ChapterPack } from '../../modules/library/gearRules.ts';

/** A detail as the sheet hands it over: its words are its entry's name, else `words`, else a value that is words. */
type SheetRow = { key: string; label: string; value: unknown; words?: string; entry?: { name: string; open: () => void } };

/** The sheet's parts this reads; `SheetParts` (CharacterSheet.tsx) has them. The GM's hidden fields are left out. */
export interface PinnableParts {
  details: { rows: readonly SheetRow[]; who?: readonly SheetRow[]; tables?: readonly SheetRow[]; story: string };
  pinned: {
    skills: readonly Skill[];
    languages: Detail | null;
    patron: Detail | null;
  };
  pinnable: readonly { name: string; onOpen?: () => void }[];
  books: { abilities: readonly { id: string; name: string }[] };
}

/** Skills or Abilities, open at a page; null: at its first. */
export type BookPlace = { book: 'skills' | 'abilities'; at: string | null };

/** One pinned tile: its name; a skill's percent at its right, or a detail's words under it. */
export interface PinnedTile {
  key: string;
  name: string;
  percent?: string;
  words?: string;
  /** What its tap opens; null: Details. */
  open: (() => void) | { rule: string } | BookPlace | null;
}

type Detail = { label: string; value: string; onOpen?: () => void };

/** The pin keys of who they are; every other detail's key is its field's. #1839's Details pins by the same ones. */
const WHO_KEYS: Readonly<Record<string, string>> = { 'who:kindred': 'race', 'who:class': 'class', 'who:alignment': 'alignment' };

/** The details this character has, by their pin's key: only those with words. None is a field the GM keeps hidden. */
export function detailsByKey({ details, pinned }: Pick<PinnableParts, 'details' | 'pinned'>): ReadonlyMap<string, Detail> {
  const found = new Map<string, Detail>();
  const add = (key: string, detail: Detail) => {
    if (detail.value.trim() && detail.value.trim() !== '—' && !found.has(key)) found.set(key, detail);
  };
  const row = (r: SheetRow): Detail => ({
    label: r.label,
    value: r.entry?.name ?? r.words ?? (typeof r.value === 'string' || typeof r.value === 'number' ? String(r.value) : ''),
    ...(r.entry ? { onOpen: r.entry.open } : {}),
  });
  for (const r of details.who ?? []) add(WHO_KEYS[r.key] ?? r.key, row(r));
  if (pinned.languages) add('languages', pinned.languages);
  if (pinned.patron) add('patron', pinned.patron);
  for (const r of [...details.rows, ...(details.tables ?? [])]) add(r.key, row(r));
  add('backstory', { label: 'Backstory', value: details.story });
  return found;
}

/**
 * The tiles, in the player's order. `acts` are the abilities with uses and the acts with their own button, which stand at
 * the left. `chapters` are the rules this reader may read. A skill folded into another's row (`Skill.hides`) shows as
 * the row that stands for it, once.
 */
export function pinnedAtRight(pins: readonly Pin[], parts: PinnableParts, acts: readonly PinnableAbility[], chapters: readonly ChapterPack[]): PinnedTile[] {
  const details = detailsByKey(parts);
  const rules = new Map(chapters.flatMap((pack) => pack.sections.map((s) => [referencePinKey(pack.packId, s.key), s.title] as const)));
  const { skills } = parts.pinned;
  const codes = new Set(everySkill(skills).map((s) => s.code));
  const { right } = placePins(pins, {
    // A spell stands at the left alone (#1835).
    spell: () => false,
    abilities: [...acts, ...parts.pinnable.map(({ name }) => ({ name }))],
    skill: (code) => codes.has(code),
    detail: (key) => details.has(key),
    reference: (key) => rules.has(key),
  });
  const tiles = right.map(({ kind, key }): PinnedTile => {
    if (kind === 'skill') {
      const skill = skills.find((s) => s.code === key) ?? skills.find((s) => s.hides?.some((h) => h.code === key))!;
      return { key: `skill:${skill.code}`, name: skill.name, percent: skillPercent(skill), open: { book: 'skills', at: skill.code } };
    }
    if (kind === 'detail') {
      const { label, value, onOpen } = details.get(key)!;
      return { key: `detail:${key}`, name: label, words: value, open: onOpen ?? null };
    }
    if (kind === 'reference') return { key: `reference:${key}`, name: rules.get(key)!, open: { rule: key } };
    // The alignment has no page among the abilities: its own entry, else Details.
    const page = parts.books.abilities.find((p) => p.name === key);
    return { key: `trait:${key}`, name: key, open: page ? { book: 'abilities', at: page.id } : (parts.pinnable.find((r) => r.name === key)?.onOpen ?? null) };
  });
  return tiles.filter((t, i) => tiles.findIndex((other) => other.key === t.key) === i);
}
