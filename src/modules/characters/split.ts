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
  /**
   * XP given by earlier share-outs in the campaign's session (B3, LU5): the cap counts from the level the character had
   * at the session's start. Absent or 0: the level the character has now.
   */
  sessionXp?: number;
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
  /** Each bonus by name, with the percent it came from (where-from's "Steady hand: +5%"). */
  bonuses: { name: string; amount: number; percent: number }[];
  /** The bonuses together. */
  bonus: number;
  /** What the one-level cap took (lu-12). */
  capLost: number;
  /** What the cap would have taken, kept by the GM's Keep for this share-out (lu-12, 75-M1). */
  capKept: number;
  /** Where the cap stops this person ("stops at 12,999, one short of level 5"), when it touches them; else null. */
  cap: { stopsAt: number; level: number } | null;
  /** What training took (lu-18). */
  trainingLost: number;
  /** What training would have taken, kept by the GM's Keep for this share-out (lu-18, LU10). */
  trainingKept: number;
  /** The XP the person gets. */
  gets: number;
}

export interface Split {
  people: PersonShare[];
  rows: SplitRow[];
  /** The table's All row. */
  all: { share: number; bonus: number; gets: number };
  /** The XP the cap and training took from everyone (the foot's "1,781 lost"). */
  lost: number;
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

/** The level a class's XP table gives an XP figure; null without a table. */
function levelAt(xp: number, xpLevels: SharePerson['xpLevels']): number | null {
  if (!xpLevels || xpLevels.length === 0) return null;
  return xpLevels.filter((row) => row.xp <= xp).reduce((top, row) => Math.max(top, row.level), xpLevels.reduce((low, row) => Math.min(low, row.level), Infinity));
}

/**
 * The most XP a person may hold under the one-level cap: one short of the level after next, counted from the level at
 * the session's start (B3): with XP given earlier this session, the table's level for the XP before it, never above the
 * sheet's level; with none, the sheet's level.
 */
function capOf(p: SharePerson): { stopsAt: number; level: number } | null {
  const given = Math.max(0, p.sessionXp ?? 0);
  const start = given > 0 ? Math.min(p.level, levelAt(p.xp - given, p.xpLevels) ?? p.level) : p.level;
  const next = p.xpLevels?.find((row) => row.level === start + 2);
  return next ? { stopsAt: next.xp - 1, level: next.level } : null;
}

/**
 * splitOf (seam 1): the people with their share in words; the table's rows for each chosen person who can share, in
 * the order given; the All row; the sum line. The full share is the total over the shares together (a retainer's a
 * fraction), rounded as the pack says; a part share is that fraction of the full share before rounding, rounded the
 * same way. Each bonus is its percent of the share, rounded alike and named. With the pack's one-level cap (and the
 * rest lost), what would take a person past one level stops one XP short of the level after it (lu-12). Training
 * where the pack loses XP takes the whole of it (lu-18), unless the GM's Keep overrules it for this share-out
 * (`trainingKept`, LU10).
 */
export function splitOf({
  total,
  people,
  rules,
  kept,
  trainingKept,
}: {
  total: number;
  people: readonly SharePerson[];
  rules: SplitRules;
  kept?: ReadonlySet<string>;
  trainingKept?: ReadonlySet<string>;
}): Split {
  const shares: PersonShare[] = people.map((p) => {
    const fraction = Math.max(0, fractionOf(p, rules));
    const canShare = fraction > 0 && p.hasClass;
    return { id: p.id, name: p.name, kind: p.kind, fraction, words: wordsOf(p, fraction), canShare, chosen: canShare && p.chosen };
  });
  const sharing = people.filter((_, i) => shares[i]!.chosen);
  const fractions = sharing.map((p) => fractionOf(p, rules));
  const units = fractions.reduce((sum, f) => sum + f, 0);
  if (units <= 0) return { people: shares, rows: [], all: { share: 0, bonus: 0, gets: 0 }, lost: 0, sumLine: 'Nobody shares yet. Tap a person to put them in.' };
  const exact = total / units;
  const capped = rules.maxOneLevelPerSession && rules.excess === 'lost';
  const rows = sharing.map((p, i): SplitRow => {
    const fraction = fractions[i]!;
    const share = rounded(exact * fraction, rules.rounding);
    const bonuses = p.bonuses.filter((b) => Number.isInteger(b.percent) && b.percent !== 0).map((b) => ({ name: b.name, amount: rounded((share * b.percent) / 100, rules.rounding), percent: b.percent }));
    const bonus = bonuses.reduce((sum, b) => sum + b.amount, 0);
    let gets = Math.max(0, share + bonus);
    const most = capped ? capOf(p) : null;
    const over = most !== null && p.xp + gets > most.stopsAt ? Math.min(gets, p.xp + gets - Math.max(most.stopsAt, p.xp)) : 0;
    // The GM's Keep (a house rule) overrules the cap for this share-out alone: the XP stays, and the record says so.
    const keep = over > 0 && kept?.has(p.id) === true;
    const capLost = keep ? 0 : over;
    const capKept = keep ? over : 0;
    gets -= capLost;
    const training = rules.trainingLoses && p.inTraining ? gets : 0;
    // The GM's Keep (a house rule) overrules the training loss for this share-out alone, as the cap's (lu-18, LU10).
    const keepTraining = training > 0 && trainingKept?.has(p.id) === true;
    const trainingLost = keepTraining ? 0 : training;
    const trainingKeptXp = keepTraining ? training : 0;
    gets -= trainingLost;
    const label = fraction === 1 ? p.name : `${p.name}, ${rowWord(fraction)}`;
    return { id: p.id, name: p.name, label, share, bonuses, bonus, capLost, capKept, cap: over > 0 ? most : null, trainingLost, trainingKept: trainingKeptXp, gets };
  });
  const all = rows.reduce((sum, r) => ({ share: sum.share + r.share, bonus: sum.bonus + r.bonus, gets: sum.gets + r.gets }), { share: 0, bonus: 0, gets: 0 });
  const lost = rows.reduce((sum, r) => sum + r.capLost + r.trainingLost, 0);
  return { people: shares, rows, all, lost, sumLine: sumLineOf(total, fractions, exact, rules) };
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
function sourceParts(share: number, sums: readonly { source: string; amount: number }[]): { source: string; amount: number; of: number }[] {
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
  return sums.map((s, i) => ({ source: s.source, amount: parts[i]!, of: s.amount })).filter((p) => p.amount > 0);
}

/**
 * A share-out record's parts (xp_shares.parts, LU2; docs/04-data-model.md, "XP share"), as the split writes them and
 * where-from reads them: each source's part with the source's whole (`of`), each bonus by name with its percent, the
 * cap's loss, the XP the GM's Keep kept past the cap (LU5), and training's loss. Older records may lack any of them.
 */
export interface ShareParts {
  sources?: { source: string; amount: number; of?: number }[];
  bonuses?: { name: string; amount: number; percent?: number }[];
  capLost?: number;
  capKept?: number;
  trainingLost?: number;
  /** The XP the GM's Keep kept that training would have taken (LU10, lu-18). */
  trainingKept?: number;
}

/**
 * The share-out's shares (xp.shareOut), one a row: the XP all to the character's first class (05: characters store a
 * list of classes; R1 shows one), and its parts: each source's part, each bonus by name, what the cap took or Keep kept,
 * and what training took.
 */
export function sharesOf(split: Split, lines: readonly { source: string; amount: number }[]): { actorId: string; gains: number[]; parts: ShareParts }[] {
  const sums: { source: string; amount: number }[] = [];
  for (const line of lines) {
    const had = sums.find((s) => s.source === line.source);
    if (had) had.amount += line.amount;
    else sums.push({ source: line.source, amount: line.amount });
  }
  return split.rows.map((r) => ({
    actorId: r.id,
    gains: [r.gets],
    parts: { sources: sourceParts(r.share, sums), bonuses: r.bonuses, capLost: r.capLost, ...(r.capKept > 0 ? { capKept: r.capKept } : {}), trainingLost: r.trainingLost, ...(r.trainingKept > 0 ? { trainingKept: r.trainingKept } : {}) },
  }));
}

/** Where-from's table (75-B3): its rows (words, XP), the total, and any line under it. */
export interface WhereFrom {
  rows: [string, string][];
  total: string;
  notes: string[];
}

const minus = (n: number) => `−${figure(n)}`;

/**
 * whereFromOf (seam 1; lu-10, 75-B3): a share's record read as where-from's rows: each source's part ("Foes: share of
 * 35", 10), each bonus by name ("Steady hand: +5%", 4), the cap's loss and training's loss as losses, the XP given as
 * the total; a cap the GM kept is said under the table. The same rows before the share-out (the sheet's split, through
 * `sharesOf`) and after it (the stored record). A record with no parts reads as party XP, whole.
 */
export function whereFromOf(share: { given: number; parts: ShareParts }, sourceName: (id: string) => string): WhereFrom {
  const { parts } = share;
  const rows: [string, string][] = [
    ...(parts.sources ?? []).map((s): [string, string] => [typeof s.of === 'number' ? `${sourceName(s.source)}: share of ${figure(s.of)}` : sourceName(s.source), figure(s.amount)]),
    ...(parts.bonuses ?? [])
      .filter((b) => b.amount !== 0)
      .map((b): [string, string] => [typeof b.percent === 'number' ? `${b.name}: ${b.percent < 0 ? '−' : '+'}${Math.abs(b.percent)}%` : b.name, b.amount < 0 ? minus(-b.amount) : figure(b.amount)]),
    ...((parts.capLost ?? 0) > 0 ? [['Capped: one level at a time', minus(parts.capLost!)] as [string, string]] : []),
    ...((parts.trainingLost ?? 0) > 0 ? [['Lost while training', minus(parts.trainingLost!)] as [string, string]] : []),
  ];
  const notes = [
    ...((parts.capKept ?? 0) > 0 ? [`Kept past the one-level limit by the GM: ${figure(parts.capKept!)} XP.`] : []),
    ...((parts.trainingKept ?? 0) > 0 ? [`Kept while training by the GM: ${figure(parts.trainingKept!)} XP.`] : []),
  ];
  return { rows: rows.length > 0 ? rows : [['Party XP', figure(share.given)]], total: figure(share.given), notes };
}
