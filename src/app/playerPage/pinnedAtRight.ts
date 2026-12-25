// What stands pinned at the right of the new Player tab (#1837; ptb-22 to ptb-24): the side and the order are
// `placePins`'; here each pin becomes its tile's words and what its tap opens. Pure.
import { placePins, type PinnableAbility } from '../../modules/characters/pinPlaces.ts';
import { everySkill, type Skill } from '../../modules/characters/play.ts';
import { referencePinKey, type Pin } from '../../modules/characters/playState.ts';
import { skillPercent } from '../../modules/characters/skillPercent.ts';
import type { DetailPages } from '../../modules/characters/detailPages.ts';
import type { ChapterPack } from '../../modules/library/gearRules.ts';

/** The sheet's parts this reads; `SheetParts` (CharacterSheet.tsx) has them. */
export interface PinnableParts {
  pinned: { skills: readonly Skill[] };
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
  open: (() => void) | { rule: string } | BookPlace | { detail: string } | null;
}

/**
 * The tiles, in the player's order. `acts` are the abilities with uses and the acts with their own button, which stand at
 * the left. `chapters` are the rules this reader may read. A skill folded into another's row (`Skill.hides`) shows as
 * the row that stands for it, once. `pages` are Details' own, so a tile's words are its page's; a field the GM keeps
 * hidden is never offered.
 */
export function pinnedAtRight(pins: readonly Pin[], parts: PinnableParts, pages: DetailPages<unknown>, acts: readonly PinnableAbility[], chapters: readonly ChapterPack[]): PinnedTile[] {
  const details = new Map([...pages.who, ...pages.own].map((page) => [page.key, page]));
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
      const { label, words } = details.get(key)!;
      return { key: `detail:${key}`, name: label, words, open: { detail: key } };
    }
    if (kind === 'reference') return { key: `reference:${key}`, name: rules.get(key)!, open: { rule: key } };
    // The alignment has no page among the abilities: its own entry, else Details.
    const page = parts.books.abilities.find((p) => p.name === key);
    return { key: `trait:${key}`, name: key, open: page ? { book: 'abilities', at: page.id } : (parts.pinnable.find((r) => r.name === key)?.onOpen ?? null) };
  });
  return tiles.filter((t, i) => tiles.findIndex((other) => other.key === t.key) === i);
}
