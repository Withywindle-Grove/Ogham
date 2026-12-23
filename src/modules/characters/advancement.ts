// The full sheet's Advancement section (sr-5, ruled 2026-11-04): the XP with a bar to the next level and the words
// beside it, the prime-requisite XP bonus with its reason (rc-1), and the level title. Replaces the lone "XP
// modifier". Pure: from the XP, the class's XP table, the class and the scores.
import { percent } from '../library/percent.ts';
import { primeXpBonus } from './creationSteps.ts';
import type { XpBonusPart } from './bonuses.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
const count = (n: number) => n.toLocaleString('en');

/** The fills the Advancement section shows: a layout field filled with one of these moves here, not into its group. */
export const ADVANCEMENT_FILLS = ['primeXp', 'title'] as const;

export interface Advancement {
  level: number;
  /** "Level 1 · 0 XP". */
  line: string;
  /** The experience over the next level's figure, 0 to 1 (the bar); null at the table's top or without a table. */
  fraction: number | null;
  /** "2,000 to level 2", "Enough for level 2"; empty at the table's top or without a table. */
  next: string;
  /** The prime-requisite bonus ("+5%") and its reason ("prime MUS 13"); null when the class has none to say. */
  bonus: { value: string; reason: string } | null;
  /** The level title from the class ("Lamplighter"); empty without one. */
  title: string;
  /**
   * The whole Experience bonus (pp-23, ⚑ B-3 ruled A): the prime requisite's (`bonus`, when the class has one) and each
   * kindred's or picked trait's `xpBonus` added in ("+15%"), with those parts named by their source ("Stone kin",
   * "+10%"); null when there is neither.
   */
  experience: { value: string; parts: { source: string; value: string }[] } | null;
}

/** The experience that the next level asks for, from the level table; null at its end or without a table. */
export function nextLevelXp(xpTable: Record<string, unknown> | null, level: number): number | null {
  const rows = (Array.isArray(xpTable?.levels) ? xpTable.levels : []).filter(isRecord);
  return num(rows.find((r) => r.level === level + 1)?.xp);
}

export function advancementOf(input: {
  xp: number | null;
  level: number;
  xpTable: Record<string, unknown> | null;
  klass: Record<string, unknown> | null;
  rulesSets: readonly Record<string, unknown>[];
  scores: Record<string, number>;
  /** The setting's short name for an ability ("MUS"). */
  shortName: (ability: string) => string;
  /** The filled title (the `title` fill). */
  title: unknown;
  /** The kindred's and picked traits' experience bonuses (pp-23; bonuses.ts xpBonusesOf). */
  xpBonuses?: readonly XpBonusPart[];
}): Advancement {
  const xp = input.xp ?? 0;
  const nextXp = nextLevelXp(input.xpTable, input.level);
  let fraction: number | null = null;
  let next = '';
  if (nextXp !== null) {
    // The bar is the experience over the next level's figure, as the line beside it reads ("2,400 of 4,000" is 60 %;
    // tf-A5, frames P1 and P2 of ps-9): never progress within the level, which left a character at a level's start
    // with an empty bar.
    fraction = nextXp > 0 ? Math.min(1, Math.max(0, xp / nextXp)) : 1;
    next = xp >= nextXp ? `Enough for level ${input.level + 1}` : `${count(nextXp - xp)} to level ${input.level + 1}`;
  }
  let bonus: Advancement['bonus'] = null;
  let prime = 0;
  const klass = input.klass;
  const raw = klass?.primeRequisites;
  // A list of abilities, or an object keyed by them (as primeXpBonus reads it).
  const primes = Array.isArray(raw) ? raw.map(String) : isRecord(raw) ? Object.keys(raw) : [];
  if (klass && primes.length > 0) {
    const value = primeXpBonus({ packEntryId: '', name: '', data: klass }, input.rulesSets, input.scores);
    if (value !== null) {
      prime = value;
      bonus = { value: percent(signed(value)), reason: `prime ${primes.map((p) => `${input.shortName(p)} ${input.scores[p] ?? '?'}`).join(', ')}` };
    }
  }
  // The kindred's and picked traits' bonuses added to it (pp-23), each a part named by its source.
  const extra = (input.xpBonuses ?? []).filter((p) => Number.isInteger(p.value) && p.value !== 0);
  const total = extra.reduce((sum, p) => sum + p.value, prime);
  const experience: Advancement['experience'] =
    bonus || extra.length > 0 ? { value: percent(signed(total)), parts: extra.map((p) => ({ source: p.source, value: percent(signed(p.value)) })) } : null;
  return {
    level: input.level,
    line: `Level ${input.level}, ${count(xp)} XP`,
    fraction,
    next,
    bonus,
    title: typeof input.title === 'string' ? input.title.trim() : '',
    experience,
  };
}
