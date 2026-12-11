// The split of party XP (the level-up loop, LU4, #827; docs/specs/level-up-loop.md, "The readers", `splitOf`; rulings
// lu-10 to lu-12, E36; 05, Award XP's rounding and bonuses; 07, `xp.retainerShare`, `xp.shares`, `xp.rounding`,
// `xp.maxOneLevelPerSession`, `xp.excess`). Pure: who shares and at what fraction, each person's share rounded as the
// pack says, each bonus by name, the one-level cap and its loss, the training loss, and the sum line ("255 ÷ 3½ = 73 a
// full share, 36 a half"). The Share party XP sheet draws it (75-B2, P1); the share-out writes it (xp.shareOut).
import { possessive } from '../../core/nameWords.ts';
import type { XpRules } from '../library/levelUpRules.ts';

/** How a person shares: a character, a retainer (at the pack's fraction, lu-11), a hireling (none unless the pack says). */
export type ShareKind = 'character' | 'retainer' | 'hireling';

/** One person who could share, as the sheet's Who shares lists them. */
export interface SharePerson {
  id: string;
  name: string;
  kind: ShareKind;
  /** A retainer's employer, by name ("Odo"); null when it has none. */
  whose: string | null;
  /** XP lives on a class (`actors.classes[].xp`): a person with none can't hold a share (LU2's ⚑ 1). */
  hasClass: boolean;
  /** In the split: by default the characters who went (E36); the GM's tap changes it. */
  chosen: boolean;
  /** Each bonus by name, a whole percent (the prime score's; a kindred's or a trait's `xpBonus`, pp-23). */
  bonuses: { name: string; percent: number }[];
  /** The XP the person has now, and the level, for the one-level cap. */
  xp: number;
  level: number;
  /** The class's XP table (`levels: [{ level, xp }]`); null: no cap can be read. */
  xpLevels: { level: number; xp: number }[] | null;
  /** In training where the pack says XP is lost meanwhile (lu-18). */
  inTraining?: boolean;
}

/** The pack's share rules the split reads (`xpRulesOf`), and whether training loses XP (a requirement gate's `xpWhile`). */
export type SplitRules = Pick<XpRules, 'retainerShare' | 'hirelingShare' | 'rounding' | 'maxOneLevelPerSession' | 'excess'> & { trainingLoses?: boolean };

/** A person as Who shares shows them: their share in words, and whether they can share at all. */
export interface PersonShare {
  id: string;
  name: string;
  kind: ShareKind;
  /** The share as a fraction of a full one (0: none). */
  fraction: number;
  /** "Full share", "Half share, Odo’s retainer", "No share: a hireling". */
  words: string;
  /** Has a share to take (a fraction above 0 and a class to hold it). */
  canShare: boolean;
  /** Takes part in this split: chosen and able to. */
  chosen: boolean;
}

/** One row of the split's table. */
export interface SplitRow {
  id: string;
  name: string;
  /** "Wren"; "Pip, half" for a part share. */
  label: string;
  share: number;
  bonuses: { name: string; amount: number }[];
  /** The bonuses together. */
  bonus: number;
  /** What the one-level cap took (lu-12). */
  capLost: number;
  /** What training took (lu-18). */
  trainingLost: number;
  /** The XP the person gets. */
  gets: number;
}

export interface Split {
  people: PersonShare[];
  rows: SplitRow[];
  /** The table's All row. */
  all: { share: number; bonus: number; gets: number };
  /** "3 full shares and a half: 255 ÷ 3½ = 73 a full share, 36 a half. Whole numbers, halves up." */
  sumLine: string;
}

/** A whole number from a figure, as the pack rounds: nearest with halves up (the default), down or up. */
function rounded(n: number, how: SplitRules['rounding']): number {
  // A hair's room for the sum's own error (255 ÷ 3.5 × 0.5), so 36.5 is 36.5 and not 36.4999….
  const fixed = Math.round(n * 1e6) / 1e6;
  if (how === 'down') return Math.floor(fixed);
  if (how === 'up') return Math.ceil(fixed);
  return Math.floor(fixed + 0.5);
}

const NAMED: Record<string, { word: string; one: string; many: string; glyph: string }> = {
  '0.5': { word: 'half', one: 'a half', many: 'halves', glyph: '½' },
  '0.25': { word: 'quarter', one: 'a quarter', many: 'quarters', glyph: '¼' },
  '0.75': { word: 'three quarters', one: 'three quarters of a share', many: 'shares at three quarters', glyph: '¾' },
};
const key = (fraction: number) => String(Math.round(fraction * 1e4) / 1e4);
const thirds: Record<string, string> = { '0.3333': '⅓', '0.6667': '⅔' };

/** "½", "¼", "⅓", or the fraction as a figure ("0.4"). */
function glyph(fraction: number): string {
  return NAMED[key(fraction)]?.glyph ?? thirds[key(fraction)] ?? key(fraction);
}

/** "Half share", "Quarter share", "⅓ share". */
function shareWord(fraction: number): string {
  if (fraction === 1) return 'Full share';
  const named = NAMED[key(fraction)];
  return named ? `${named.word[0]!.toUpperCase()}${named.word.slice(1)} share` : `${glyph(fraction)} share`;
}

/** "half", "quarter", "⅓": a part share's word after the name in the table ("Pip, half"). */
const rowWord = (fraction: number) => NAMED[key(fraction)]?.word ?? `${glyph(fraction)} share`;

/** "3½", "2¼", "4": the shares together. */
function unitsWords(units: number): string {
  const whole = Math.floor(units + 1e-9);
  const rest = units - whole;
  if (rest < 1e-9) return String(whole);
  return `${whole === 0 ? '' : whole}${glyph(rest)}`;
}

const figure = (n: number) => n.toLocaleString('en');
const listed = (words: readonly string[]) => (words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

const ROUNDING_WORDS: Record<SplitRules['rounding'], string> = { nearest: 'Whole numbers, halves up.', down: 'Whole numbers, rounded down.', up: 'Whole numbers, rounded up.' };

/** The fraction a person shares at, by kind: a character a full share, a retainer the pack's (a half when silent). */
function fractionOf(p: SharePerson, rules: SplitRules): number {
  if (p.kind === 'character') return 1;
  if (p.kind === 'retainer') return rules.retainerShare ?? 0.5;
  return rules.hirelingShare;
}

function wordsOf(p: SharePerson, fraction: number): string {
  if (fraction <= 0) return p.kind === 'hireling' ? 'No share: a hireling' : 'No share';
  if (!p.hasClass) return 'No share: no class yet';
  if (p.kind === 'retainer') return `${shareWord(fraction)}, ${p.whose ? `${possessive(p.whose)} retainer` : 'a retainer'}`;
  if (p.kind === 'hireling') return `${shareWord(fraction)}, a hireling`;
  return shareWord(fraction);
}

/** The most XP a person may hold after one share-out under the one-level cap: one short of the level after next. */
function capOf(p: SharePerson): number | null {
  const next = p.xpLevels?.find((row) => row.level === p.level + 2);
  return next ? next.xp - 1 : null;
}

/**
 * splitOf (seam 1): the people with their share in words; the table's rows for each chosen person who can share, in
 * the order given; the All row; the sum line. The full share is the total over the shares together (a retainer's a
 * fraction), rounded as the pack says; a part share is that fraction of the full share before rounding, rounded the
 * same way. Each bonus is its percent of the share, rounded alike and named. With the pack's one-level cap (and the
 * rest lost), what would take a person past one level stops one XP short of the level after it (lu-12). Training
 * where the pack loses XP takes the whole of it (lu-18).
 */
export function splitOf({ total, people, rules }: { total: number; people: readonly SharePerson[]; rules: SplitRules }): Split {
  const shares: PersonShare[] = people.map((p) => {
    const fraction = Math.max(0, fractionOf(p, rules));
    const canShare = fraction > 0 && p.hasClass;
    return { id: p.id, name: p.name, kind: p.kind, fraction, words: wordsOf(p, fraction), canShare, chosen: canShare && p.chosen };
  });
  const sharing = people.filter((_, i) => shares[i]!.chosen);
  const fractions = sharing.map((p) => fractionOf(p, rules));
  const units = fractions.reduce((sum, f) => sum + f, 0);
  if (units <= 0) return { people: shares, rows: [], all: { share: 0, bonus: 0, gets: 0 }, sumLine: 'Nobody shares yet. Tap a person to put them in.' };
  const exact = total / units;
  const capped = rules.maxOneLevelPerSession && rules.excess === 'lost';
  const rows = sharing.map((p, i): SplitRow => {
    const fraction = fractions[i]!;
    const share = rounded(exact * fraction, rules.rounding);
    const bonuses = p.bonuses.filter((b) => Number.isInteger(b.percent) && b.percent !== 0).map((b) => ({ name: b.name, amount: rounded((share * b.percent) / 100, rules.rounding) }));
    const bonus = bonuses.reduce((sum, b) => sum + b.amount, 0);
    let gets = Math.max(0, share + bonus);
    const most = capped ? capOf(p) : null;
    const capLost = most !== null && p.xp + gets > most ? Math.min(gets, p.xp + gets - Math.max(most, p.xp)) : 0;
    gets -= capLost;
    const trainingLost = rules.trainingLoses && p.inTraining ? gets : 0;
    gets -= trainingLost;
    return { id: p.id, name: p.name, label: fraction === 1 ? p.name : `${p.name}, ${rowWord(fraction)}`, share, bonuses, bonus, capLost, trainingLost, gets };
  });
  const all = rows.reduce((sum, r) => ({ share: sum.share + r.share, bonus: sum.bonus + r.bonus, gets: sum.gets + r.gets }), { share: 0, bonus: 0, gets: 0 });
  return { people: shares, rows, all, sumLine: sumLineOf(total, fractions, exact, rules) };
}

/** "3 full shares and a half: 255 ÷ 3½ = 73 a full share, 36 a half. Whole numbers, halves up." */
function sumLineOf(total: number, fractions: readonly number[], exact: number, rules: SplitRules): string {
  const full = fractions.filter((f) => f === 1).length;
  const parts = [...new Set(fractions.filter((f) => f !== 1).map(key))].sort((a, b) => Number(b) - Number(a));
  const count = (k: string) => fractions.filter((f) => key(f) === k).length;
  const partWords = parts.map((k) => {
    const n = count(k);
    const named = NAMED[k];
    if (named) return n === 1 ? named.one : `${n} ${named.many}`;
    return `${n} at ${glyph(Number(k))}`;
  });
  const lead = listed([...(full > 0 ? [`${full} full share${full === 1 ? '' : 's'}`] : []), ...partWords]);
  const units = fractions.reduce((sum, f) => sum + f, 0);
  const each = [
    `${figure(rounded(exact, rules.rounding))} a full share`,
    ...parts.map((k) => `${figure(rounded(exact * Number(k), rules.rounding))} ${NAMED[k] ? `a ${NAMED[k].word}` : `a ${glyph(Number(k))} share`}`),
  ];
  return `${lead[0]!.toUpperCase()}${lead.slice(1)}: ${figure(total)} ÷ ${unitsWords(units)} = ${each.join(', ')}. ${ROUNDING_WORDS[rules.rounding]}`;
}

/**
 * Each row's part of each source (lu-10, for where-from): its share spread over the sources in proportion to what each
 * holds, whole numbers that add up to the share (the largest remainders take the odd XP).
 */
function sourceParts(share: number, sums: readonly { source: string; amount: number }[]): { source: string; amount: number }[] {
  const total = sums.reduce((sum, s) => sum + s.amount, 0);
  if (total <= 0 || share <= 0) return [];
  const exact = sums.map((s) => (share * s.amount) / total);
  const parts = exact.map(Math.floor);
  let left = share - parts.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => [e - Math.floor(e), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (left <= 0) break;
    parts[i]! += 1;
    left -= 1;
  }
  return sums.map((s, i) => ({ source: s.source, amount: parts[i]! })).filter((p) => p.amount > 0);
}

/**
 * The share-out's shares (xp.shareOut), one a row: the XP all to the character's first class (05: characters store a
 * list of classes; R1 shows one), and its parts: each source's part, each bonus by name, what the cap and training took.
 */
export function sharesOf(split: Split, lines: readonly { source: string; amount: number }[]): { actorId: string; gains: number[]; parts: { sources: { source: string; amount: number }[]; bonuses: { name: string; amount: number }[]; capLost: number; trainingLost: number } }[] {
  const sums: { source: string; amount: number }[] = [];
  for (const line of lines) {
    const had = sums.find((s) => s.source === line.source);
    if (had) had.amount += line.amount;
    else sums.push({ source: line.source, amount: line.amount });
  }
  return split.rows.map((r) => ({
    actorId: r.id,
    gains: [r.gets],
    parts: { sources: sourceParts(r.share, sums), bonuses: r.bonuses, capLost: r.capLost, trainingLost: r.trainingLost },
  }));
}
