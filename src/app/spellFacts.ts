// A spell's facts as a character's class reads them (dec-8 B and C): shared by the Magic tab and Prepare.
import type { MyCharacter } from '../core/myCharacters.ts';
import { classSpellList, durationWords, spellChoice, spellDescription, spellHeadings, spellRollOf } from '../modules/characters/firstSpells.ts';
import { levelNameOf, levelWord } from '../modules/characters/levelNames.ts';
import { kindredMagic } from './listLevelGroup.ts';
import { runesListIdOf } from '../modules/characters/powers.ts';
import { listIdsOf } from '../modules/characters/spellListPick.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { blocksOfRead, tablesOf } from '../modules/expedition/placeRules.ts';
import { castAsks, castLength, spellInPlay, type CastAsk } from '../modules/expedition/spellEffect.ts';
import { spellLight } from '../modules/expedition/spellLight.ts';
import { offeredConditions } from '../modules/expedition/statusPlay.ts';
import type { CastEffect } from '../modules/characters/magicState.ts';
import { playerFacingEntry } from '../modules/library/packFile.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { characterFigures } from './fromSetting.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { reversedForm, reverseAtOf, spellReverse } from '../modules/characters/magicTabView.ts';
import { knownListId } from '../modules/library/minorCaster.ts';
import { plainTrimmed } from '../modules/library/linkMarks.ts';

type Figures = ReturnType<typeof characterFigures>;

/** What a cast puts on people, before the player says whom (`spellFacts`' `effectOf`). */
export interface SpellEffect {
  asks: CastAsk;
  line: string;
  sends: Omit<CastEffect, 'targets'>;
}

/**
 * A spell's facts as this character's class reads them, shared by the Magic tab and Prepare (dec-8 B, C): its entry
 * (`spellChoice`, the class list's own range or duration where the pack gives one), its rules' headings, the row's
 * quiet line (duration, then range: "6 turns, 30 ft"), and the opened spell's whole description and page (mm-12). A
 * level's words come from the class's list where it names the level (lv-1, pf-22: "Glimmers", "Glimmer"), else "Level
 * 0" and "0", never a word of the app's own; the same function as creation and the sheet. A spell whose pack is gone
 * is named as the log names it ("A level 1 spell"), never by its raw id.
 *
 * `rowList` is a list that is not the character's own, for a spell opened from that list's row (Spell lists; #1503,
 * MGT5): the words are then that list's, found by its id, else by a class that casts from it (07 keys a differing
 * field by class id). What a cast does (`reverseOf`, `lightOf`, `castingNeedsOf`) stays the character's own class's.
 */
export function spellFacts(setting: CampaignSetting, figures: Pick<Figures, 'klass' | 'race'>, character: Pick<MyCharacter, 'classRef' | 'level' | 'spellBook'>, rowList: string | null = null) {
  const spells = setting.all.filter((e) => e.kind === 'spell');
  const casting = figures.klass?.spellcasting && typeof figures.klass.spellcasting === 'object' ? (figures.klass.spellcasting as Record<string, unknown>) : null;
  const castKeys = [character.classRef ?? '', typeof casting?.listId === 'string' ? casting.listId : ''].filter(Boolean);
  const keys = rowList ? [rowList, ...setting.all.filter((e) => e.kind === 'class' && listIdsOf(e.data).includes(rowList)).map((e) => e.packEntryId)] : castKeys;
  const classList = entryByRef(setting.all, 'spellList', rowList ?? casting?.listId) ?? null;
  const nameOf = (level: number) => levelNameOf(classList, level);
  /** A level's heading: the list's name for it, else "Level N" (lv-1). */
  const levelTitle = (level: number) => levelWord(nameOf(level), level, 'title');
  /** A single spell's own level, as its row starts: "Glimmer", else "Level 1" (lv-1). */
  const levelLine = (level: number) => levelWord(nameOf(level), level, 'spell');
  /** A power's list, as its row starts (104-A8): the list's name for one of the level ("Moss knack"), else the list's own. A rune's is the class's list of runes (#2521), a kindred's power's the list it is on (`on`). */
  const powerLine = (level: number, rune = false, on?: string) => {
    const list = entryByRef(setting.all, 'spellList', on ?? (rune ? runesListIdOf(casting) : knownListId(casting))) ?? null;
    const name = levelNameOf(list, level);
    return name || !list ? levelWord(name, level, 'spell') : list.name;
  };
  /** A number of a level's spells in a sentence: "3 glimmers", "3 level 0 spells" (lv-1). */
  const countOf = (level: number, n: number) => levelWord(nameOf(level), level, { count: n });
  /** A level's word for several of its spells mid-sentence: "glimmers", else "level 0 spells" (lv-1). */
  const manyOf = (level: number) => nameOf(level)?.many ?? `level ${level} spells`;
  const choiceOf = (spell: string, level: number, inPack = true) => {
    const choice = spellChoice(spell, level, spells, keys, character.level, classList);
    if (inPack) return choice;
    const what = levelWord(nameOf(level), level, 'aSpell');
    return { ...choice, name: `${/^[aeiou]/i.test(what) ? 'An' : 'A'} ${what}` };
  };
  type Choice = ReturnType<typeof choiceOf>;
  const headingsOf = (choice: Choice) => spellHeadings(choice, keys, character.level);
  const lineOf = (choice: Choice) => {
    const headings = headingsOf(choice);
    const fact = (label: string) => headings.find((h) => h.label === label)?.text ?? '';
    return [fact('Duration'), fact('Range')].filter(Boolean).join(', ');
  };
  /**
   * The opened spell in the book's format (mm-12): its whole description as blocks (notes, else blurb) and its page. A
   * table its notes name by id draws there from the tables this setting holds, the spell's own pack's first (pp-9).
   */
  const describe = (choice: Choice) => {
    const { text, source } = spellDescription(choice, keys);
    return { blocks: blocksOfRead(text, tablesOf(setting.all, choice.entry?.packId ?? null)), source };
  };
  /** The opened spell's labelled lines, in the pop-up's order (104-B1): Duration, Range, then Save where it has one. */
  const linesOf = (choice: Choice) => {
    const headings = headingsOf(choice);
    const line = (from: string, label = from) => ({ label, text: headings.find((h) => h.label === from)?.text ?? '' });
    return [line('Duration'), line('Range'), line('Saves', 'Save')].filter((f) => f.text);
  };
  /** Its roll for the pinned spell's block, a rolled duration ("d6+2", "turns"), or null (Player sitting piece 2). */
  const rollOf = (choice: Choice) => spellRollOf(choice, keys);
  /**
   * The light a cast of the spell starts (the magic loop, MG6; SB-8): its pack entry's `lightTypeId`, read for this
   * class, timed at the caster's level in the campaign's units; null for a spell that starts none.
   */
  const lightOf = (spell: string, units: TimeUnits) => {
    const entry = entryByRef(spells, 'spell', spell);
    if (!entry) return null;
    const lightTypes = new Map(setting.all.filter((e) => e.kind === 'lightType').map((e) => [e.packEntryId, e.data]));
    return spellLight(entry.data, castKeys, character.level, lightTypes, units);
  };
  /**
   * What a cast of the spell this way puts on people (mgt-71, mgt-72; #1005), or null for a cast that puts on neither a
   * status nor a ring: whether it asks who, the pop-up's line ("Warded, 6 turns"), and what the cast sends but for its
   * people. Read as a player reads the setting, on a GM's device too: a condition with a part that the pack keeps for the
   * GM is no status here, so no screen tells that it is there (hard rule 5), and the database refuses it.
   */
  const effectOf = (spell: string, level: number, units: TimeUnits, reversed: boolean): SpellEffect | null => {
    const data = entryByRef(spells, 'spell', spell)?.data;
    if (!data) return null;
    const conditions = offeredConditions(setting.all.filter((e) => e.kind === 'condition' && playerFacingEntry('condition', e.data)));
    const at = { level: Math.max(1, character.level), spellLevel: Math.max(1, level) };
    const play = spellInPlay(data, castKeys, at.level, conditions, units, reversed, at.spellLevel);
    if (!play.condition && !play.concentration) return null;
    return {
      asks: castAsks(play),
      line: [play.condition?.name, play.length].filter(Boolean).join(', '),
      sends: { conditionId: play.condition?.id ?? null, length: castLength(data, castKeys, units, at, reversed), cumulative: play.cumulative, concentration: play.concentration },
    };
  };
  /** A reversible spell's other way for this class (loop 9a, RC-5): its reversed name and when it is chosen; else null. */
  const reverseOf = (spell: string) => spellReverse(entryByRef(spells, 'spell', spell)?.data ?? null, castKeys, reverseAtOf(figures.klass));
  /**
   * The opened spell's reversed form (loop 9a, RC-7): its name ('' when the pack writes none), its own figures as
   * labelled facts and its own words as blocks, where the pack gives them (07 `reversed: { name, range?, duration?,
   * text? }`, a5-7, #1293); null for a spell that isn't reversible for this class.
   */
  const reversedOf = (choice: Choice) => {
    const data = choice.entry?.data ?? null;
    if (!data || !spellReverse(data, keys, 'cast')) return null;
    const form = reversedForm(data, keys);
    const facts = [
      { label: 'Duration', text: durationWords(form.duration, character.level) },
      { label: 'Range', text: form.range },
    ].filter((f) => f.text);
    return { name: form.name, facts, blocks: blocksOfRead(form.text, tablesOf(setting.all, choice.entry?.packId ?? null)) };
  };
  /**
   * What casting the spell needs, in the pack's words (07 `spellcasting.castingNeeds`, sitting B, B3); null where it
   * writes none, and for a power that the character has from its kindred alone, which the class's needs don't bind
   * (#2814). A power on one of the class's own lists keeps the line.
   */
  const castingNeedsOf = (spell: string) => {
    const needs = plainTrimmed(casting?.castingNeeds) || null;
    if (!needs) return null;
    const idNow = (id: string) => entryByRef(spells, 'spell', id)?.packEntryId ?? id;
    const is = (id: string) => idNow(id) === idNow(spell);
    if (!kindredMagic(setting, figures, character).held.some((k) => is(k.spell))) return needs;
    const lists = setting.all.filter((e) => e.kind === 'spellList');
    const classId = entryByRef(setting.all, 'class', character.classRef)?.packEntryId ?? '';
    const own = [...listIdsOf(figures.klass ?? {}), knownListId(casting), runesListIdOf(casting)];
    return own.some((list) => [...classSpellList(classId, list ?? '', lists, spells).values()].some((ids) => ids.some(is))) ? needs : null;
  };
  return {
    packSpells: new Set(spells.map((e) => e.packEntryId)),
    choiceOf,
    headingsOf,
    lineOf,
    linesOf,
    describe,
    levelTitle,
    levelLine,
    powerLine,
    countOf,
    manyOf,
    rollOf,
    lightOf,
    effectOf,
    reverseOf,
    reversedOf,
    castingNeedsOf,
  };
}
