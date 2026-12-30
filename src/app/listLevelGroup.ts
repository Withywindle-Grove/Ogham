// The group at a class's list level, its screen side (the magic loop, MG2; page 68): what the Magic tab and Prepare read from the class
// (`cantripGroupOf`, MG1) and the book, and Prepare's words for the group.
import { cantripGroupOf } from '../modules/characters/firstSpells.ts';
import { kindredMagicOf, type KindredMagic } from '../modules/characters/kindredPowers.ts';
import type { PrepareLevel, TabCantrips } from '../modules/characters/magicView.ts';
import { holdsRunes, type PowersFrom } from '../modules/characters/powers.ts';
import { spellsKnown } from '../modules/characters/spellBook.ts';
import { settledChoices, type CampaignSetting } from '../modules/library/settingInPlay.ts';

type Holder = { classRef: string | null; level: number; spellBook?: unknown };

/** What a character's powers are read from (`powersOf`): its class as it casts, and the setting. */
export const powersFrom = (setting: CampaignSetting, figures: { klass: PowersFrom['klass'] }, character: Holder): PowersFrom => ({ klass: figures.klass, classRef: character.classRef, level: character.level, choices: settledChoices(setting), all: setting.all });

/** Whether the character holds a rune of its class's second list (#2521), for `hasSpells`. */
export const runesHeld = (setting: CampaignSetting, figures: { klass: PowersFrom['klass'] }, character: Holder): boolean => holdsRunes(powersFrom(setting, figures, character), spellsKnown(character.spellBook));

/** What the character's kindred gives it (`kindredMagicOf`); `shown`: the spells its class shows already. */
export const kindredMagic = (setting: CampaignSetting, figures: { klass: PowersFrom['klass']; race: PowersFrom['klass'] }, character: Holder, shown?: ReadonlySet<string>): KindredMagic =>
  kindredMagicOf({ ...powersFrom(setting, figures, character), race: figures.race }, spellsKnown(character.spellBook), shown);

/** Whether the kindred gives the character any power, held or owed, for `hasSpells`. */
export const kindredGives = (...of: Parameters<typeof kindredMagic>): boolean => {
  const { held, owed } = kindredMagic(...of);
  return held.length > 0 || owed !== null;
};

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
