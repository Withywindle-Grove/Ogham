// The group at a class's list level, its screen side (the magic loop, MG2; page 68): what the Magic tab and Prepare read from the class
// (`cantripGroupOf`, MG1) and the book, and Prepare's words for the group.
import { cantripGroupOf } from '../modules/characters/firstSpells.ts';
import type { PrepareLevel, TabCantrips } from '../modules/characters/magicView.ts';

/**
 * The class's cantrip group (`cantripGroupOf`, MG1) and the book's spells at its list level, in the book's order (MG2):
 * what the Magic tab lists for an always-ready group, and what Prepare's group is sized by. Null for a class without one.
 */
export function cantripsOf(casting: Record<string, unknown> | null, list: ReadonlyMap<number, readonly string[]>, book: readonly string[], level: number, choices: Record<string, string>): TabCantrips | null {
  const group = cantripGroupOf(casting, level, choices);
  if (!group) return null;
  const atLevel = new Set(list.get(group.level) ?? []);
  return { group, book: book.filter((id) => atLevel.has(id)) };
}

/**
 * A full cantrip group's pop-up (MG2; 68-B2): its title, "Glimmers are full" (the list's word, else "Level 0 is full"),
 * and why, "Wren has 3 glimmers a day and all 3 are chosen. Take one out first." `count` is the level's words for a
 * number of its spells (`levelWord`'s count: "3 glimmers", "3 level 0 spells").
 */
export function fullGroup(name: string, l: Pick<PrepareLevel, 'level' | 'slots'>, title: string, count: (n: number) => string) {
  const which = l.slots === 1 ? 'it is chosen' : l.slots === 2 ? 'both are chosen' : `all ${l.slots} are chosen`;
  return { title: `${title} ${title === `Level ${l.level}` ? 'is' : 'are'} full`, why: `${name} has ${count(l.slots)} a day and ${which}. Take one out first.` };
}

/** A prepared cantrip group with no spell of its level in the book (68-D3): "No glimmers to choose: none in your book." */
export const nothingInBook = (many: string) => `No ${many} to choose: none in your book.`;
