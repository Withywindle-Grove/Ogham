// A trait's Counts line (pp-14, ticket #627; frames 64-A3 and 64-A6 of december/64, approved 2026-12-05): one labelled
// line in a trait's entry, after what it does, one sentence a figure it counts, with where it shows ("+1 to armour
// class, in the dark only (shown on your Armour class tile)."). None when it counts nothing. It also says what has no
// figure to count into yet: a bonus to retainers' loyalty (pp-23, until M9) and the bonus hit points for the
// character's level (`grantsTempHp`, ZS-T11's `byLevel`; granting them is PPhp1's and PPhp2's, pp-28). Pure.
//
// The words beyond the lead are the voice guide's (◈); a percentage is written "+10%", as the Experience bonus's
// Breakdown writes it (C1, sitting C; docs/09-new/pp-626-bonuses-counted.md).
import { acBonusCounts, acBonusesIn, isOtherwise, saveBonusesOf, type SaveBonus } from './bonuses.ts';
import { isUntilDawn, restEnd, UNTIL_DAWN } from '../expedition/nightLength.ts';
import type { BonusHpMarks } from './hp.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const whole = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) ? value : null);
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

/** What a trait carries that its Counts line reads (the race shape, ZS-T8; `grantsTempHp`, ZS-T11). */
export interface CountsSource {
  acBonus?: unknown;
  saveBonus?: unknown;
  xpBonus?: unknown;
  retainerLoyaltyBonus?: unknown;
  grantsTempHp?: unknown;
}

/** What the line is worked out for: the character's level, and a save's name by its key ("fever" → "Fever"). */
export interface CountsContext {
  level: number;
  saveName?: (key: string) => string;
  /**
   * A save's tile by its key or id, in the word its Save tile shows (its short word: "Doom" for "Doom ray or rot",
   * #718); left out, its name.
   */
  saveTile?: (key: string) => string;
}

/** A trait's bonus hit points at a level: how many (dice, or a figure), for how long, and whether it is by level. */
export interface TempHpAtLevel {
  /** "2d4", or a figure worked out ("5" for the formula "level"), or the formula as written. */
  amount: string;
  /** The pack's `duration` as written ("until rest", "6 turns"); '' without one. */
  duration: string;
  /** Whether the grant is by level (`byLevel`): the line then says "at your level (5)". */
  byLevel: boolean;
  /** What a night does to them, and the book's words (#2462); absent for a length in words, whose end the app never reads out of them. */
  marks?: BonusHpMarks;
}

/** A grant's length as words and marks: `{ value: 1, unit: "rest", night?, text? }`, `{ value: 1, unit: "dawn" }`, or words. */
function lengthOf(duration: unknown): Pick<TempHpAtLevel, 'duration' | 'marks'> {
  if (isUntilDawn(duration)) return { duration: UNTIL_DAWN, marks: { untilDawn: true } };
  const end = restEnd(duration);
  if (!end) return { duration: text(duration) };
  // No rest ends them: no end to say.
  if (end.night === 'stays') return { duration: '' };
  return { duration: 'until rest', marks: { ...(end.night === 'ends' ? { restEnds: true as const } : {}), ...(end.words ? { words: end.words } : {}) } };
}

/** A `dice` or a `formula` as an amount: dice as written; the formula "level" worked out for the character. */
function amountOf(row: Record<string, unknown>, level: number): string {
  const dice = text(row.dice);
  if (dice) return dice;
  const formula = text(row.formula);
  if (!formula) return '';
  return /^level$/i.test(formula) ? String(level) : formula;
}

/**
 * A `grantsTempHp` at a level (ZS-T11): `{ dice | formula, duration }`, or `{ byLevel: [{ level, dice | formula }],
 * duration }`, its row the one with the highest level the character has reached. Null when it grants nothing at this
 * level (no row reached, no dice or formula, or a shape the app can't read). Read by the Counts line now, and by the
 * grant (PPhp2) later.
 */
export function tempHpAtLevel(grant: unknown, level: number): TempHpAtLevel | null {
  if (!isRecord(grant)) return null;
  const length = lengthOf(grant.duration);
  if (Array.isArray(grant.byLevel)) {
    const row = grant.byLevel
      .filter(isRecord)
      .filter((r) => whole(r.level) !== null && (r.level as number) <= level)
      .sort((a, b) => (b.level as number) - (a.level as number))[0];
    const amount = row ? amountOf(row, level) : '';
    return amount ? { amount, ...length, byLevel: true } : null;
  }
  const amount = amountOf(grant, level);
  return amount ? { amount, ...length, byLevel: false } : null;
}

/** "until you rest" for a rest's length; "until …" as written; "for 6 turns" otherwise; '' without one. */
export function durationWords(duration: string): string {
  if (!duration) return '';
  if (/^(until\s+)?(the\s+next\s+|a\s+|your\s+|next\s+)?rest$/i.test(duration)) return 'until you rest';
  if (/^until\b/i.test(duration)) return duration;
  return `for ${duration}`;
}

/** "A, B and C". */
const listed = (names: readonly string[]) => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** One save bonus's sentence: "+1 to every save.", "+2 to your Doom save, vs rot only (tap your Doom tile to see it)." */
function saveSentence(b: SaveBonus, saveName: (key: string) => string, saveTile: (key: string) => string): string {
  const keys = b.saves ?? [];
  const names = keys.map(saveName);
  const target = names.length === 0 ? 'every save' : `your ${listed(names)} ${names.length === 1 ? 'save' : 'saves'}`;
  if (!b.against) return `${signed(b.bonus)} to ${target}.`;
  if (isOtherwise(b.against)) return `${signed(b.bonus)} to ${target} otherwise.`;
  // The tile by the word it shows, not the save's whole name (#718).
  const where = keys.length === 0 ? 'a save tile' : keys.length === 1 ? `your ${saveTile(keys[0]!)} tile` : 'one of those tiles';
  return `${signed(b.bonus)} to ${target}, vs ${b.against.replace(/^vs\.? /i, '')} only (tap ${where} to see it).`;
}

/**
 * The Counts line's sentences, in the figures' order: armour class, the saves, experience, retainers' loyalty, then
 * bonus hit points. Empty when the trait counts nothing (no line drawn).
 */
export function countsSentences(source: CountsSource, ctx: CountsContext): string[] {
  const saveName = ctx.saveName ?? ((key: string) => key);
  const saveTile = ctx.saveTile ?? saveName;
  const out: string[] = [];
  for (const ac of acBonusesIn(source.acBonus, '')) {
    const holds = acBonusCounts(ac, 'none');
    // A `when` the app holds at times is the Armour class tile's at-times line; one about armour counts when it holds.
    if (ac.when === null) out.push(`${signed(ac.value)} to armour class.`);
    else if (holds === 'at-the-table') out.push(`${signed(ac.value)} to armour class, ${ac.when} only (shown on your Armour class tile).`);
    else out.push(`${signed(ac.value)} to armour class, ${ac.when} only.`);
  }
  for (const b of saveBonusesOf(source.saveBonus)) out.push(saveSentence(b, saveName, saveTile));
  const xp = whole(source.xpBonus);
  if (xp) out.push(`${signed(xp)}% to experience (in your Experience bonus).`);
  const loyalty = whole(source.retainerLoyaltyBonus);
  if (loyalty) out.push(`${signed(loyalty)} to your retainers’ loyalty.`);
  const hp = tempHpAtLevel(source.grantsTempHp, ctx.level);
  if (hp) {
    const lead = hp.byLevel ? `Temporary hit points at your level (${ctx.level})` : 'Temporary hit points';
    const how = durationWords(hp.duration);
    out.push(`${lead}: ${hp.amount}${how ? `, ${how}` : ''}.`);
  }
  return out;
}

/** The Counts line as one labelled line of an entry, or none when the trait counts nothing (pp-14). */
export function countsHeading(source: CountsSource, ctx: CountsContext): { label: 'Counts'; text: string }[] {
  const sentences = countsSentences(source, ctx);
  return sentences.length > 0 ? [{ label: 'Counts', text: sentences.join(' ') }] : [];
}
