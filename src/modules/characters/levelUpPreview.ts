// The level-up preview's reader (the level-up loop, LU11, #833; spec docs/specs/level-up-loop.md, "The readers",
// `levelUpPreviewOf`; rulings lu-20, lu-21, lu-23, lu-24, lu-27; page 75, frames 75-E1 to E3, RA, P2): what one level
// brings, in four groups.
//   Hit points: the class's die and its average for the stepper (dice entry A), with the scores' modifier as creation
//     counts it; or the progression row's set gain (`hpGain`, E44, G-250), no roll, and the reason.
//   A challenge: the book's words, where the class's level asks for one (`progression[].challenge`; clw-8).
//   What changes: every figure the sheet works out that differs between the old and the new level, old → new (the armour
//     class too, #2641; each spell level's spells or prayers a day its own row, by the list's word for the level); the
//     scores' hit point modifier that stops applying as its own row.
//   Abilities and traits: the class's and the kindred's abilities that come at the new level (New), those whose uses or
//     own table change or begin (Changed), the powers held that grow, the first prayers (New; clw-7), and a patron's garb
//     tier reached with the new spell level (New, given free; lu-27).
//   Choices: a trait list whose `atLevels` holds the new level, for the class (G-263, lu-23); Learn a spell from
//     `learnByLevel` (none for a book-only caster, lu-24); new level-0 spells (`known.byLevel`); the class's roll at each
//     level (`runeRoll`, #2569); new expertise points; a language (`languagesAtLevels`, #2569); the kindred's growth (`tables.growth`, #2569). In the book's order: the
//     spells and the skills, then the other traits.
// The figures come in worked out at each level by the caller (the sheet's own `characterFigures`), so the preview reads
// exactly what the sheet will. Pure.
import { plainLinks, plainTrimmed as text } from '../library/linkMarks.ts';
import { rowAtLevel } from '../library/byLevel.ts';
import type { RuleTextBlocks } from '../library/ruleText.ts';
import { newWords, readWords } from './abilityWords.ts';
import { showFilled, type Filled } from '../library/fills.ts';
import { abilityLevelsOf, challengeAt, hpGainOf, languageLevelsOf, traitListLevelsOf } from '../library/levelUpRules.ts';
import { diceAverage } from './creationRules.ts';
import { pointsAllowed, pointsRule } from './expertise.ts';
import { conModifierApplies, hpModifierOf } from './guidance.ts';
import { aOrAn, topSpellLevel, type Patron } from './patrons.ts';
import { levelWord, type LevelName } from './levelNames.ts';
import { runeRollOf } from './levelRoll.ts';
import { restSheetOf } from './magicTabView.ts';
import { optionSpecOn } from './traitLists.ts';
import { possessive } from '../../core/nameWords.ts';
import { rollsTwice, type HpRoll } from './whoTheyAre.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const records = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(isRecord) : []);

export interface LevelUpPreviewInput {
  /** The level now, and the level the preview takes the character to (one above). */
  from: number;
  to: number;
  /** The class and the kindred as the character plays them (`characterFigures`' `klass` and `race`). */
  klass: Record<string, unknown> | null;
  /** Every id the class goes by (`idsOfRef`): a list may name one from before a rename. Left out, the entry's own. */
  classIds?: readonly string[];
  race: Record<string, unknown> | null;
  /** The maximum hit points now; null when the sheet has none. */
  hpMax: number | null;
  /** The figures as the sheet works them out at each level (`characterFigures(...).filled`). */
  filled: { from: Filled; to: Filled };
  /** A filled value's name in words (`fillName`). */
  nameOf: (key: string) => string;
  /** The armour class at each level, as the sheet works it out with what is worn; left out where it is not known. */
  armourClass?: { from: number | null; to: number | null };
  /** The class's spell list: its name, for the first prayers, and its own word for a spell level. */
  spellList?: { name: string; levelName: (level: number) => LevelName | null } | null;
  /** The powers the character holds (spells of its book), in an ability's shape, for those that grow with its level. */
  powers?: readonly Record<string, unknown>[];
  /** An ability score's long name ("Grit"). */
  abilityName: (key: string) => string;
  /** The setting's trait lists, as entries (their `atLevels` and `forClasses` are read here). */
  traitLists: readonly { packEntryId: string; name: string; data: Record<string, unknown> }[];
  /** The campaign's choices, for a list's or a cantrip group's option. */
  choices: Readonly<Record<string, string>>;
  /** The character's patron, for its garb tiers; null without one. */
  patron: Patron | null;
  /** An item's name in the setting, by id. */
  itemName: (itemId: string) => string | undefined;
}

export type PreviewHp =
  /** Rolled: the class's die, the average the stepper opens on, the rule creation's hit points read. */
  | { kind: 'roll'; rule: HpRoll; average: number; before: number | null }
  /** A set gain from the row at `fromLevel` (E44): no roll. */
  | { kind: 'set'; gain: number; fromLevel: number; before: number | null; after: number | null }
  /** No die and no set gain: the GM gives them. */
  | { kind: 'none' };

export interface PreviewChange {
  key: string;
  what: string;
  now: string;
  then: string;
}

export interface PreviewAbility {
  key: string;
  name: string;
  tag: 'New' | 'Changed';
  from: 'class' | 'race' | 'power' | 'garb';
  /** The garb's line under its name ("The Heron Mother’s tier 3 garb. Given free, into your pack"); '' for an ability. */
  sub: string;
  /** The ability's own words in plain text, for its row; '' for a note in blocks, which only Read sets out. */
  note: string;
  /** What Read sets out (#2021): the note's blocks, or its plain words with their styles and links. Left out, the `note`. */
  words?: RuleTextBlocks | string;
  /** Its uses at the new level, for the pips; null without. */
  uses: { count: number; per: string } | null;
  /** What changes, "6+ on 1d6 → 5+ on 1d6"; null for New. */
  change: string | null;
  /** The garb's items, given free into the pack (lu-27). */
  itemIds?: string[];
  /**
   * A garb tier's words for the level's record, its toast and its log line ("The Heron Mother’s tier 3 garb"): its
   * patron and tier, never its items, which the owner may not know yet (hard rule 5; review of #1049 delta 2, Important 1).
   */
  garb?: string;
}

export type PreviewChoice =
  | { kind: 'trait'; key: string; listId: string; name: string; count: number; sub: string }
  | { kind: 'spell'; key: string; name: string; count: number; sub: string }
  /** New level-0 spells (`known.byLevel`): named "Level 0" here; the sheet names them in the pack's own word (lv-1). */
  /** `rolled`: its powers are on the class's roll table, so it says "Roll", never "Pick" or "Choose" (#2404; tsr-48). */
  | { kind: 'known'; key: string; name: string; count: number; sub: string; rolled?: true }
  /** The class's roll at each level after the first (`runeRoll`, #2569); the sheet names it by the class's list. */
  | { kind: 'roll'; key: string; name: string; count: number; sub: string }
  | { kind: 'expertise'; key: string; name: string; count: number; sub: string }
  /** One more language (`languagesAtLevels`, #2569). */
  | { kind: 'language'; key: string; name: string; count: number; sub: string }
  /** The kindred's growth, one roll at each level (`tables.growth`, #2569); the sheet names it by its table. */
  | { kind: 'growth'; key: string; name: string; count: number; sub: string };

export interface LevelUpPreview {
  from: number;
  to: number;
  hp: PreviewHp;
  /** The challenge this level asks for, in the book's words (clw-8); null or left out for none. It locks nothing. */
  challenge?: string | null;
  changes: PreviewChange[];
  abilities: PreviewAbility[];
  choices: PreviewChoice[];
  /** The class's page, for the source line under What changes and its level rules (lu-21); null without. */
  source: string | null;
}

const andList = (words: readonly string[]) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : (words[0] ?? ''));
/** "levels 4, 8 and 12"; a long run without a gap is said short: "each level from 3 to 14". */
export const levelsInWords = (levels: readonly number[]) =>
  levels.length > 3 && levels.every((level, at) => level === levels[0]! + at) ? `each level from ${levels[0]} to ${levels[levels.length - 1]}` : `${levels.length === 1 ? 'level' : 'levels'} ${andList(levels.map(String))}`;
/** What a roll made at every level says of itself, where the pack has no word for one of what it gives. */
export const ROLL_EACH_LEVEL = 'A roll, as at every level';
const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

/** The progression row in force at a level: the highest at or below it. */
const rowFor = (klass: Record<string, unknown> | null, level: number) => rowAtLevel(klass?.progression, level);

/** Whether the scores' hit point modifier counts on the hit points gained at a level (#562; `hpGain.addCon`). */
function modifierCounts(klass: Record<string, unknown> | null, level: number): boolean {
  if (!conModifierApplies(klass, level)) return false;
  const row = rowFor(klass, level);
  const set = row ? hpGainOf(row) : null;
  return !set || set.addCon;
}

function hpOf(input: LevelUpPreviewInput): PreviewHp {
  const row = rowFor(input.klass, input.to);
  const set = row ? hpGainOf(row) : null;
  const mod = hpModifierOf(input.filled.to);
  if (set && row) {
    const gain = set.fixed + (set.addCon && mod ? mod.value : 0);
    return { kind: 'set', gain, fromLevel: row.level, before: input.hpMax, after: input.hpMax === null ? null : input.hpMax + gain };
  }
  const die = text(input.klass?.hitDie);
  const average = die ? diceAverage(die) : null;
  if (!die || average === null) return { kind: 'none' };
  const modifier = mod && modifierCounts(input.klass, input.to) ? { value: mod.value, ability: input.abilityName(mod.ability) } : null;
  const twice = rollsTwice(input.race, input.to);
  return { kind: 'roll', rule: { dice: die, modifier, minimum: null, ...(twice ? { twice } : {}) }, average, before: input.hpMax };
}

/** "Spells a day, level 2", or the list's own word for that level ("Spells a day, Ring 2"); a class that prays has prayers. A level's word and its number stay on one line. */
function slotWords(input: LevelUpPreviewInput, level: number): string {
  const name = input.spellList?.levelName(level) ?? null;
  const word = name ? levelWord(name, level, 'title') : `level ${level}`;
  return `${restSheetOf(input.klass) === 'pray' ? 'Prayers' : 'Spells'} a day, ${word.replace(/ (\d+)$/, '\u00a0$1')}`;
}

/** The figures that differ, old → new, in the new level's order; each spell level's spells a day its own row. */
function changesOf(input: LevelUpPreviewInput): PreviewChange[] {
  const { from, to } = input.filled;
  const keys = [...new Set([...Object.keys(to), ...Object.keys(from)])].filter((k) => !k.startsWith('abilityModifiers.'));
  const rows: PreviewChange[] = [];
  for (const key of keys) {
    const was = from[key];
    const now = to[key];
    if (key === 'spellSlots' && (Array.isArray(was) || Array.isArray(now))) {
      const a = Array.isArray(was) ? was : [];
      const b = Array.isArray(now) ? now : [];
      for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const x = typeof a[i] === 'number' ? (a[i] as number) : 0;
        const y = typeof b[i] === 'number' ? (b[i] as number) : 0;
        if (x !== y) rows.push({ key: `spellSlots.${i + 1}`, what: slotWords(input, i + 1), now: String(x), then: String(y) });
      }
      continue;
    }
    const a = was === undefined ? '—' : showFilled(was);
    const b = now === undefined ? '—' : showFilled(now);
    if (a !== b) rows.push({ key, what: input.nameOf(key), now: a, then: b });
  }
  // The armour class (#2641), after the attack or the hit dice, else last; a fill of its own stands in its place among the figures already.
  const ac = input.armourClass;
  if (ac && ac.from !== null && ac.to !== null && ac.from !== ac.to && !keys.includes('ac')) {
    const after = Math.max(...['attack', 'hitDice'].map((key) => rows.findIndex((r) => r.key === key)));
    rows.splice(after < 0 ? rows.length : after + 1, 0, { key: 'ac', what: 'Armour class', now: String(ac.from), then: String(ac.to) });
  }
  // The scores' modifier that stops applying (lu-20; 75-E3: "Grit adds to hit points · Yes · No, from level 10").
  const mod = hpModifierOf(input.filled.from);
  if (mod && modifierCounts(input.klass, input.from) && !modifierCounts(input.klass, input.to)) {
    rows.push({ key: 'hp-modifier', what: `${input.abilityName(mod.ability)} adds to hit points`, now: 'Yes', then: `No, from level ${input.to}` });
  }
  return rows;
}

/** An ability's uses at a level: a number, `{ count, per }`, or `{ byLevel, per }`; null without. */
function usesAt(ability: Record<string, unknown>, level: number): { count: number; per: string } | null {
  const uses = ability.uses;
  const per = isRecord(uses) ? text(uses.per) || text(uses.refill) : text(ability.refill);
  const count = typeof uses === 'number' ? uses : isRecord(uses) && typeof uses.count === 'number' ? uses.count : isRecord(uses) ? rowAtLevel(uses.byLevel, level)?.count : undefined;
  return typeof count === 'number' && Number.isInteger(count) && count > 0 ? { count, per } : null;
}

/** What an ability's own table changes between two levels: "6+ on 1d6 → 5+ on 1d6"; null when nothing does. */
function tableChange(rows: unknown, from: number, to: number): string | null {
  const a = rowAtLevel(rows, from);
  const b = rowAtLevel(rows, to);
  if (!b) return null;
  const parts = Object.keys(b)
    .filter((k) => k !== 'level' && k !== 'note')
    .flatMap((k) => {
      const x = a?.[k] === undefined ? '—' : showFilled(a[k] as Filled[string]);
      const y = showFilled(b[k] as Filled[string]);
      return x === y ? [] : [`${x} → ${y}`];
    });
  return parts.length > 0 ? parts.join(', ') : null;
}

function abilitiesFrom(list: unknown, from: 'class' | 'race' | 'power', input: LevelUpPreviewInput): PreviewAbility[] {
  return records(list).flatMap((a, i): PreviewAbility[] => {
    const name = text(a.name);
    if (!name) return [];
    const levels = abilityLevelsOf(a);
    const note = text(a.note) || text(a.notes) || text(a.blurb);
    const uses = usesAt(a, input.to);
    const base = { key: `${from}:${i}:${name}`, name, from, sub: '', note, words: readWords(a), uses };
    if (levels.fromLevel === input.to && input.to > 1) return [{ ...base, tag: 'New' as const, change: null }];
    if ((levels.fromLevel ?? 1) > input.from) return [];
    if (!levels.changesAt.some((l) => l > input.from && l <= input.to)) return [];
    const was = usesAt(a, input.from);
    const usesChange = uses && was?.count !== uses.count ? `${was?.count ?? 0} → ${uses.count}${uses.per ? ` a ${uses.per}` : ''}` : null;
    const change = [usesChange, tableChange(a.byLevel, input.from, input.to)].filter(Boolean).join(', ');
    const words = newWords(a.byLevel, input.from, input.to);
    // A use that begins says its count in the change (124-4a): no row of uses beside it.
    return change || words ? [{ ...base, ...(was ? {} : { uses: null }), tag: 'Changed' as const, change: change || null, ...(words ? { note: text(words), words } : {}) }] : [];
  });
}

/** What a class that begins to pray at this level reads under its list's name. */
export const FIRST_PRAYERS_WORDS = 'You pray at dawn, from this level on.';

/** The first prayers (clw-7): New, at the level that brings the first prayers a day; named by the class's list. */
function firstPrayersOf(input: LevelUpPreviewInput, others: readonly PreviewAbility[]): PreviewAbility[] {
  const any = (f: Filled) => Array.isArray(f.spellSlots) && f.spellSlots.some((n) => typeof n === 'number' && n > 0);
  const name = input.spellList?.name;
  if (!name || restSheetOf(input.klass) !== 'pray' || any(input.filled.from) || !any(input.filled.to)) return [];
  if (others.some((a) => a.tag === 'New' && a.name.toLowerCase() === name.toLowerCase())) return [];
  return [{ key: 'class:first-prayers', name, tag: 'New', from: 'class', sub: '', note: FIRST_PRAYERS_WORDS, uses: null, change: null }];
}

/** The garb tiers reached with the new spell level (lu-27): New, their items given free into the pack. */
function garbOf(input: LevelUpPreviewInput): PreviewAbility[] {
  if (!input.patron) return [];
  const slots = (f: Filled) => (Array.isArray(f.spellSlots) ? f.spellSlots.map((n) => (typeof n === 'number' ? n : 0)) : []);
  const was = topSpellLevel(slots(input.filled.from));
  const now = topSpellLevel(slots(input.filled.to));
  const patron = input.patron;
  return patron.garb
    .filter((tier) => tier.atSpellLevel > was && tier.atSpellLevel <= now)
    .map((tier) => {
      // One phrase, with no comma of its own, for the gain's words and the line under it (#1378; level-up sitting C,
      // 18 Dec 2026, question 6): a comma would read as two gains in the toast's list.
      const garb = `${possessive(patron.name)} tier ${tier.atSpellLevel} garb`;
      return {
        garb,
        key: `garb:${tier.atSpellLevel}`,
        name: tier.itemIds.map((id) => input.itemName(id) ?? id).join(', ') || plainLinks(tier.text),
        tag: 'New' as const,
        from: 'garb' as const,
        sub: `${garb}. Given free, into your pack`,
        note: plainLinks(tier.text),
        uses: null,
        change: null,
        itemIds: tier.itemIds,
      };
    });
}

/** `word`: the pack's own for what a class of powers learns ("Learn 2 mental powers"; #2657); powers go in no book. */
export const learnChoice = (count: number, word?: { one: string; many: string } | null): PreviewChoice => ({
  kind: 'spell',
  key: 'spell',
  name: count === 1 ? `Learn ${word ? aOrAn(word.one) : 'a spell'}` : `Learn ${count} ${word?.many ?? 'spells'}`,
  count,
  sub: `Pick ${count}${word ? '' : ' for your book'}`,
});
const knownSub = (count: number) => `Pick ${count} more`;

/**
 * A choice of spells or known powers asking for no more than are left to pick, as creation's do (#2607; of-2, bq3-15);
 * null with none left: the level has no such choice.
 */
export function choiceFrom(choice: PreviewChoice, left: number): PreviewChoice | null {
  if (left >= choice.count) return choice;
  if (left === 0) return null;
  return choice.kind === 'spell' ? learnChoice(left) : { ...choice, count: left, sub: knownSub(left) };
}

function choicesOf(input: LevelUpPreviewInput): PreviewChoice[] {
  const { klass, from, to } = input;
  const classIds = input.classIds ?? [text(klass?.id)];
  const out: PreviewChoice[] = [];
  const casting = isRecord(klass?.spellcasting) ? klass.spellcasting : null;
  // Learn a spell (E43): the class's `learnByLevel` row at this level; none for a book-only caster (lu-24).
  const learn = records(casting?.learnByLevel ?? casting?.knownByLevel)
    .filter((r) => r.level === to && typeof r.count === 'number' && Number.isInteger(r.count) && r.count > 0)
    .reduce((n, r) => n + (r.count as number), 0);
  if (learn > 0) out.push(learnChoice(learn));
  // New cantrips (mg-3, mg-11): the known count's rise.
  const known = isRecord(casting?.known) ? casting.known : null;
  if (known && (known.option === undefined || optionSpecOn(text(known.option), input.choices))) {
    const count = (level: number) => {
      const n = rowAtLevel(known.byLevel, level)?.count;
      return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0;
    };
    const more = count(to) - count(from);
    const at = typeof known.listLevel === 'number' && Number.isInteger(known.listLevel) && known.listLevel >= 0 ? known.listLevel : 0;
    if (more > 0) out.push({ kind: 'known', key: 'known', name: `Level ${at}`, count: more, sub: knownSub(more) });
  }
  // The class's roll at each level after the first (#2569), from the level it casts at.
  if (runeRollOf(klass) && !(typeof casting?.fromLevel === 'number' && casting.fromLevel > to)) out.push({ kind: 'roll', key: 'roll', name: 'Magic', count: 1, sub: ROLL_EACH_LEVEL });
  // Expertise points (G-208).
  const rule = pointsRule(klass);
  if (rule) {
    const more = pointsAllowed(rule, to) - pointsAllowed(rule, from);
    if (more > 0) out.push({ kind: 'expertise', key: 'expertise', name: rule.name, count: more, sub: `Spend ${more} more ${plural(more, 'point')}` });
  }
  // A trait list's pick at this level, for this class (G-263, lu-23): one pick.
  for (const list of input.traitLists) {
    const at = traitListLevelsOf(list.data);
    if (!at || !at.atLevels.includes(to)) continue;
    if (at.forClasses.length > 0 && !at.forClasses.some((id) => classIds.includes(id))) continue;
    const option = text(list.data.option);
    if (option && !optionSpecOn(option, input.choices)) continue;
    const size = records(list.data.entries).length;
    out.push({ kind: 'trait', key: `trait:${list.packEntryId}`, listId: list.packEntryId, name: list.name, count: 1, sub: `Pick 1 of ${size}. You pick at ${levelsInWords(at.atLevels)}` });
  }
  // One more language at the class's levels (#2569).
  const tongues = languageLevelsOf(klass);
  if (tongues?.levels.includes(to)) out.push({ kind: 'language', key: 'language', name: 'Languages', count: 1, sub: `Pick 1 more. You pick at ${levelsInWords(tongues.levels)}` });
  // The kindred's growth at each level, whatever the class (#2569).
  if (isRecord(input.race?.tables) && text(input.race.tables.growth)) out.push({ kind: 'growth', key: 'growth', name: 'Growth', count: 1, sub: ROLL_EACH_LEVEL });
  return out;
}

/** What one level brings (lu-20): the four groups. */
export function levelUpPreviewOf(input: LevelUpPreviewInput): LevelUpPreview {
  const ofClass = abilitiesFrom(input.klass?.abilities, 'class', input);
  return {
    from: input.from,
    to: input.to,
    hp: hpOf(input),
    challenge: challengeAt(input.klass, input.to),
    changes: changesOf(input),
    abilities: [...ofClass, ...firstPrayersOf(input, ofClass), ...abilitiesFrom(input.race?.abilities, 'race', input), ...abilitiesFrom(input.powers, 'power', input), ...garbOf(input)],
    choices: choicesOf(input),
    source: text(input.klass?.source) || null,
  };
}

/** The foot's words (lu-25; 75-E1, E2): what is left, or Ready. */
export function previewFootWords({ rollLeft, choicesLeft }: { rollLeft: boolean; choicesLeft: number }): string {
  const parts = [...(rollLeft ? ['your roll'] : []), ...(choicesLeft > 0 ? [`${choicesLeft} ${plural(choicesLeft, 'choice')}`] : [])];
  return parts.length === 0 ? 'Ready' : `Still to do: ${parts.join(' and ')}`;
}

/** The levels waiting (story 69): each level above this one the XP reaches, in order, one after another. */
export function levelsWaiting(level: number, xp: number, table: readonly { level: number; xp: number }[]): number[] {
  const out: number[] = [];
  for (let next = level + 1; ; next++) {
    const row = table.find((r) => r.level === next);
    if (!row || xp < row.xp) return out;
    out.push(next);
  }
}
