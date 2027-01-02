// A save's working (plan dec-15-save-bonus, rows 1 and 2; ruled 2026-11-25, design/rulings/dec-save-bonus-in-number-
// 2026-11-24.md; 05, "Save bonuses in the number"). The one place a save's number is worked out: the tile and the
// save's sheet read this and do no sums of their own (the tile, pp-24, #632; the sheet's rows, pp-30, #635).
//
//  - The class's number at this level is the save's filled figure (`saves.<key>`).
//  - Always holds, counted into the figure (S1, S2): a `saveBonus` with no condition, the "otherwise" part of a list
//    ("+4 vs venom, +2 otherwise"), a `saveBonusByCon` entry that names a whole save. A row each, with the number
//    after it, in the order: the kindred's by Constitution, the kindred's, the class's, each picked trait's (pp-14).
//  - Each list is the owner's older `saveBonus` and the `saves` of its `bonuses` (saveBonuses.ts; #2600).
//  - Holds at times on this save: a bonus against something or with a `when` (a situation in its own words, never
//    "vs"; #2586), a `saveBonusByCon` entry for part of a save. One
//    row a condition, its sources summed (ruling 6), with the number to roll then. Beside an "otherwise" in the same
//    list, only the difference is added ("+2 more vs venom").
//  - Every save has at times: each `saveModifiers` entry, with its parts (a score's, the kindred's, or the rules
//    set's own number) and the number then; an entry that gives nothing is left out.
//  - The direction is `rolls.save` (rolls.ts rollInForce): a bonus lowers the number where a high roll succeeds and
//    raises it where a low roll succeeds. With no `rolls.save`, or a save that is not a whole number, nothing.
//  - A bonus of 0 gives no row (S4).
//  - An older pack's short word for a condition (`short`, pp-15) is ignored: no tile has a line for it (#2568, #2574).
//  - The stops (row 2): the easy end is the die's lowest face (the highest where low rolls succeed); a row past it
//    shows the stop and is marked with the stop's number, a row landing on it exactly is not. The hard end has no stop
//    by default: the worked number as it is, for the figure and the at-times numbers alike (ruling 1). Both are
//    parameters, so the pack's flags (row 8, held) only pass other numbers. A hard stop passed in holds back only the
//    at-times and shared numbers (05: the pack flag's stop is for an at-times line), never a counted row or the
//    figure. The running sum is never clamped: only each number shown is.
//
// Pure; every name and number comes from the pack, and it carries no words of the app's own: a source with no name
// has `from: null`, and the screens word it.
import { plainTrimmed as text } from '../library/linkMarks.ts';
import { conSaveBonus, saveKeyOf } from '../library/fills.ts';
import { rollInForce, type RollPass, type RollSides } from '../library/rolls.ts';
import { isOtherwise } from './bonuses.ts';
import { saveBonusesOn } from './saveBonuses.ts';
import { saveModifierEntries, saveModifierName, saveModifierParts, type SaveModifierInput } from './play.ts';

/** Where a part of a bonus comes from: the kindred, the class, a score, or the rules set's own number. */
export type SaveSourceKind = 'kindred' | 'class' | 'trait' | 'score' | 'rule';

/** One part of a bonus: how much (in the book's sign), and who gives it. */
export interface SavePart {
  bonus: number;
  /** "Bog folk", "Lantern Warden", "Lore"; null for a number the rules set gives itself, or a source with no name. */
  from: string | null;
  kind: SaveSourceKind;
  /** The part beyond an "otherwise" in the same list ("+4 vs venom, +2 otherwise": 2 more vs venom). */
  more: boolean;
}

/** A counted row: one bonus that always holds, and the number after it. */
export interface CountedRow extends SavePart {
  number: number;
  /** The stop's number when the stop held this row back, else null. */
  held: number | null;
}

/** A bonus that holds at times on this save: its condition, its parts (one row for one condition), the number then. */
export interface AtTimesRow {
  /** What the save is against as the pack words it, without a leading "vs" ("venom"); null when the situation alone says it. */
  condition: string | null;
  /** The situation in its own words ("while the lantern ward burns"); null with none. */
  when: string | null;
  parts: SavePart[];
  bonus: number;
  number: number;
  held: number | null;
}

/** A bonus every save has at times (`saveModifiers`): the entry, its parts, the number then. */
export interface SharedRow {
  id: string;
  name: string;
  appliesWhen: string;
  parts: SavePart[];
  bonus: number;
  number: number;
  held: number | null;
}

/** A save's working: the class's number, each counted row, the figure, and what holds at times. */
export interface SaveWorking {
  key: string;
  die: string;
  sides: RollSides;
  pass: RollPass;
  /** The class's number at this level (the save's filled figure). */
  base: number;
  /** The class's name (the caller's, else the class's own `name`); null for no class or a class with no name. */
  className: string | null;
  /** Whether the character has a class: false leaves the class's row out (ruling 11), a class with no name keeps it. */
  hasClass: boolean;
  counted: CountedRow[];
  /** The number to roll: the last counted row's, else the base. */
  figure: number;
  atTimes: AtTimesRow[];
  shared: SharedRow[];
  stops: { easy: number; hard: number | null };
}

/** Where the number stops (row 2): the easy end, and the hard end (null: no stop, the worked number). */
export interface SaveStops {
  easy?: number;
  hard?: number | null;
}

export interface SaveWorkingInput extends SaveModifierInput {
  stops?: SaveStops;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
/** A save's filled figure as a whole number: a number, or digits as text; else null ("—"). */
const wholeOf = (value: unknown): number | null =>
  typeof value === 'number' && Number.isInteger(value) ? value : typeof value === 'string' && /^\s*-?\d+\s*$/.test(value) ? Number(value) : null;
/** A condition without its leading "vs" ("Vs venom" → "venom"). */
const bare = (condition: string) => condition.replace(/^vs\.?\s+/i, '').trim();

/** The working of one save for one character, or null when nothing can be counted. */
export function saveWorking(saveKey: string, input: SaveWorkingInput): SaveWorking | null {
  const roll = rollInForce(input.rulesSets, 'save');
  const base = wholeOf(input.filled[`saves.${saveKey}`]);
  if (!roll || base === null) return null;
  const lowers = roll.pass === 'atOrOver';
  const easy = input.stops?.easy ?? (lowers ? 1 : roll.sides);
  const hard = input.stops?.hard ?? null;
  // The number a bonus gives, from a sum not yet stopped.
  const move = (n: number, bonus: number) => (lowers ? n - bonus : n + bonus);
  // The number shown for a sum: the easy stop always; the hard stop only for an at-times or shared number (`atTimes`).
  const shown = (n: number, atTimes = false): { number: number; held: number | null } => {
    if (lowers ? n < easy : n > easy) return { number: easy, held: easy };
    if (atTimes && hard !== null && (lowers ? n > hard : n < hard)) return { number: hard, held: hard };
    return { number: n, held: null };
  };

  const kindred = input.raceName ?? (text(input.race?.name) || null);
  const klass = input.klass ? (input.className ?? (text(input.klass.name) || null)) : null;
  const always: SavePart[] = [];
  const atTimes: Pick<AtTimesRow, 'condition' | 'when' | 'parts'>[] = [];
  const same = (a: string | null, b: string | null) => a?.toLowerCase() === b?.toLowerCase();
  const addAtTimes = (condition: string | null, when: string | null, part: SavePart) => {
    const found = atTimes.find((r) => same(r.condition, condition) && same(r.when, when));
    if (found) found.parts.push(part);
    else atTimes.push({ condition, when, parts: [part] });
  };

  // The kindred's bonus by its Constitution row: whole saves always, "F(marsh-rot)" at times.
  const byCon = conSaveBonus(input.race, input.scores);
  const table = isRecord(input.race?.saveBonusByCon) ? input.race.saveBonusByCon : null;
  if (byCon && table && Array.isArray(table.saves)) {
    for (const s of table.saves.filter((x): x is string => typeof x === 'string' && x.trim() !== '')) {
      const { key, against } = saveKeyOf(s);
      if (key !== saveKey) continue;
      const part: SavePart = { bonus: byCon, from: kindred, kind: 'kindred', more: false };
      if (against) addAtTimes(bare(against), null, part);
      else always.push(part);
    }
  }
  // The kindred's, the class's and each picked trait's `saveBonus` (pp-14: a trait's beside the kindred's, by the same
  // rules), each list read on its own for its "otherwise".
  const sources: [Parameters<typeof saveBonusesOn>[0], string | null, SaveSourceKind][] = [
    [input.race, kindred, 'kindred'],
    [input.klass, klass, 'class'],
    ...(input.traits ?? []).map((t): (typeof sources)[number] => [t, t.name, 'trait']),
  ];
  for (const [entry, from, kind] of sources) {
    const bonuses = saveBonusesOn(entry, saveKey, input.level);
    const otherwise = bonuses.filter((b) => b.when === null && isOtherwise(b.against)).reduce((sum, b) => sum + b.bonus, 0);
    for (const b of bonuses) {
      const against = b.against === null || isOtherwise(b.against) ? null : bare(b.against);
      if (against === null) {
        const part: SavePart = { bonus: b.bonus, from, kind, more: false };
        if (b.when === null) always.push(part);
        else addAtTimes(null, b.when, part);
        continue;
      }
      const bonus = b.bonus - otherwise;
      if (bonus !== 0) addAtTimes(against, b.when, { bonus, from, kind, more: otherwise !== 0 });
    }
  }

  let sum = base;
  const counted = always.map((part): CountedRow => {
    sum = move(sum, part.bonus);
    return { ...part, ...shown(sum) };
  });
  const total = sum;
  const summed = (parts: readonly SavePart[]) => parts.reduce((n, p) => n + p.bonus, 0);

  const shared = saveModifierEntries(input.rulesSets).flatMap((m): SharedRow[] => {
    const own = typeof m.value === 'number' && Number.isInteger(m.value) ? m.value : typeof m.modifier === 'number' && Number.isInteger(m.modifier) ? m.modifier : null;
    const parts: SavePart[] =
      own !== null ? (own !== 0 ? [{ bonus: own, from: null, kind: 'rule', more: false }] : []) : saveModifierParts(m, input).map((p) => ({ ...p, from: p.kind === 'kindred' ? kindred : p.from, more: false }));
    const bonus = summed(parts);
    if (bonus === 0) return [];
    return [{ id: text(m.id), name: saveModifierName(m), appliesWhen: text(m.appliesWhen), parts, bonus, ...shown(move(total, bonus), true) }];
  });

  return {
    key: saveKey,
    die: roll.die,
    sides: roll.sides,
    pass: roll.pass,
    base,
    className: klass,
    hasClass: Boolean(input.klass),
    counted,
    figure: shown(total).number,
    atTimes: atTimes.flatMap((r) => {
      const bonus = summed(r.parts);
      return bonus === 0 ? [] : [{ ...r, bonus, ...shown(move(total, bonus), true) }];
    }),
    shared,
    stops: { easy, hard },
  };
}
