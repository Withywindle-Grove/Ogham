// What stands pinned as a tile on the new Player tab (#1837; ptb-22 to ptb-24): the right's tiles, and the details, which
// stand at the foot of the left (Francis, 29 Dec 2026). The side and the order are
// `placePins`'; here each pin becomes its tile's words and what its tap opens. Pure.
import { placePins, type PinnableAbility } from '../../modules/characters/pinPlaces.ts';
import { everySkill, type Skill } from '../../modules/characters/play.ts';
import type { Pin } from '../../modules/characters/playState.ts';
import type { DetailPages } from '../../modules/characters/detailPages.ts';

/** The sheet's parts this reads; `SheetParts` (CharacterSheet.tsx) has them. */
export interface PinnableParts {
  pinned: { skills: readonly Skill[] };
  pinnable: readonly { name: string; onOpen?: () => void }[];
  books: { abilities: readonly { id: string; name: string }[] };
}

/** Skills or Abilities, open at a page; null: at its first. */
export type BookPlace = { book: 'skills' | 'abilities'; at: string | null };

/** One pinned tile: its name; a skill's check at its right, or a detail's words under it. */
export interface PinnedTile {
  key: string;
  name: string;
  check?: Pick<Skill, 'shown' | 'chance' | 'atTimes'>;
  words?: string;
  /** What its tap opens; null: Details. */
  open: (() => void) | { rule: string } | BookPlace | { detail: string } | null;
}

/** The pinned details, in the player's order. `pages` are Details' own, so a tile's words are its page's; a field the GM
 *  keeps hidden is never offered. */
export function pinnedDetails(pins: readonly Pin[], pages: DetailPages<unknown>): PinnedTile[] {
  const details = new Map([...pages.who, ...pages.own].map((page) => [page.key, page]));
  const none = () => false;
  const { left } = placePins(pins, { spell: none, abilities: [], skill: none, detail: (key) => details.has(key), reference: none });
  return left.details.map(({ key }) => {
    const { label, words } = details.get(key)!;
    return { key: `detail:${key}`, name: label, words, open: { detail: key } };
  });
}

/**
 * The right's tiles, in the player's order. `acts` are the abilities with uses and the acts with their own button, which stand at
 * the left. `rules` are Reference's sections by their pins' keys, each with its title. A skill folded into another's row
 * (`Skill.hides`) shows as the row that stands for it, once.
 */
export function pinnedAtRight(pins: readonly Pin[], parts: PinnableParts, acts: readonly PinnableAbility[], rules: ReadonlyMap<string, string>): PinnedTile[] {
  const { skills } = parts.pinned;
  const codes = new Set(everySkill(skills).map((s) => s.code));
  const { right } = placePins(pins, {
    // A spell and a detail stand at the left alone.
    spell: () => false,
    abilities: [...acts, ...parts.pinnable.map(({ name }) => ({ name }))],
    skill: (code) => codes.has(code),
    detail: () => false,
    reference: (key) => rules.has(key),
  });
  const tiles = right.map(({ kind, key }): PinnedTile => {
    if (kind === 'skill') {
      const skill = skills.find((s) => s.code === key) ?? skills.find((s) => s.hides?.some((h) => h.code === key))!;
      return { key: `skill:${skill.code}`, name: skill.name, check: skill, open: { book: 'skills', at: skill.code } };
    }
    if (kind === 'reference') return { key: `reference:${key}`, name: rules.get(key)!, open: { rule: key } };
    // The alignment has no page among the abilities: its own entry, else Details.
    const page = parts.books.abilities.find((p) => p.name === key);
    return { key: `trait:${key}`, name: key, open: page ? { book: 'abilities', at: page.id } : (parts.pinnable.find((r) => r.name === key)?.onOpen ?? null) };
  });
  return tiles.filter((t, i) => tiles.findIndex((other) => other.key === t.key) === i);
}
