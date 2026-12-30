// What the spell books' pop-up and Copy a spell both read of a caster (specs/magic-tab.md, MGT9 and MGT10): the class
// as it casts, its spells a day, the setting's spells and lists, and the campaign's rule for spell books.
import type { MyCharacter } from '../core/myCharacters.ts';
import { classSpellList, spellIdNow } from '../modules/characters/firstSpells.ts';
import { slotsOf } from '../modules/characters/playState.ts';
import { booksOf } from '../modules/characters/spellBook.ts';
import { bookCapAt, spellBookRuleOf } from '../modules/characters/spellBookRule.ts';
import { classAsCast } from '../modules/characters/spellListPick.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { scoresOf, type characterFigures } from './fromSetting.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export function spellBookSource(character: MyCharacter, setting: CampaignSetting, figures: ReturnType<typeof characterFigures>) {
  const klass = entryByRef(setting.all, 'class', character.classRef) ?? null;
  const asCast = classAsCast(klass, character.creation);
  const slots = slotsOf(figures.filled);
  const rule = spellBookRuleOf(setting);
  const scores = scoresOf(setting, character.fields, character.creation);
  return {
    /** The class's entry as written, and as this character casts (its own pick of a list). */
    klass,
    asCast,
    casting: isRecord(asCast?.data.spellcasting) ? asCast.data.spellcasting : {},
    slots,
    spells: setting.all.filter((e) => e.kind === 'spell'),
    lists: entriesInPlay(setting.all).filter((e) => e.kind === 'spellList'),
    rule,
    scores,
    books: booksOf(character.spellBooks ?? character.spellBook),
    capAt: (level: number) => bookCapAt(rule, level, { slots, scores }),
  };
}

export type SpellBookSource = ReturnType<typeof spellBookSource>;

/** The levels of spells as this caster's class has them, through a renamed id (#315). */
export function spellLevels({ asCast, casting, spells, lists }: Pick<SpellBookSource, 'asCast' | 'casting' | 'spells' | 'lists'>) {
  const byLevel = classSpellList(asCast?.packEntryId ?? '', typeof casting.listId === 'string' ? casting.listId : '', lists, spells);
  const idNow = (spell: string) => spellIdNow(spells, spell);
  const listLevel = (spell: string) => [...byLevel].find(([, ids]) => ids.includes(idNow(spell)))?.[0] ?? null;
  return {
    idNow,
    /** The level on the class's own list; null when the spell is not on it. */
    listLevel,
    /** The same, else the level the spell itself gives; null with neither. */
    levelOf: (spell: string): number | null => {
      const own = entryByRef(spells, 'spell', spell)?.data.level;
      return listLevel(spell) ?? (typeof own === 'number' ? own : null);
    },
  };
}
