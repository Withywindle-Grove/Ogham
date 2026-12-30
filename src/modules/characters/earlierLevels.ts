// The rolls a character still has from levels it already passed (#2569, part 2; sheet 5-earlier-levels, approved
// 2026-12-30): a kindred's growth, and the class's roll at each level. Which levels still owe one, in the same way as the
// database says it (private.earlier_levels_owed, …_level_2569_earlier_rolls.sql), and the words for them:
//   the class's roll: each level after the first with no record of a roll (a miss is a record);
//   a growth: the level less the growths on the sheet. The growths no record accounts for (creation's, Edit's) stand for
//     the lowest levels.
// The command that keeps one is earlierRoll.ts's.
import type { Db } from '../../core/supabase.ts';
import { detailsOf } from './kindredTables.ts';
import { levelsInWords } from './levelUpPreview.ts';

/** What was rolled: the kindred's growth, or the class's roll at each level. */
export type EarlierKind = 'growth' | 'roll';

/** One character's levels and what is on record for them, read together so they never disagree. */
export interface EarlierLevels {
  /** The character's level, and its first class's. */
  level: number;
  classLevel: number;
  fields: unknown;
  spellBook: string[];
  /** The levels with a record, by kind. */
  done: Record<EarlierKind, number[]>;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const records = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(isRecord) : []);

/** Whether a level's picks hold a roll of this kind. */
function holds(kind: EarlierKind, picks: unknown): boolean {
  if (!isRecord(picks)) return false;
  if (kind === 'growth') return Array.isArray(picks.growth);
  return isRecord(picks.roll) && Array.isArray(picks.roll.steps) && picks.roll.steps.length > 0;
}

/** The levels on record for the first class, from the levels taken and the rolls made later; an undone row counts for nothing. */
export function levelsDone(kind: EarlierKind, levelUps: unknown, earlier: unknown): number[] {
  const taken = records(levelUps).filter((r) => r.undone !== true && (kind === 'growth' || r.class_index === 0) && holds(kind, r.picks));
  const later = records(earlier).filter((r) => r.undone !== true && r.kind === kind && r.class_index === 0);
  return [...new Set([...taken, ...later].map((r) => Number(r.level)))].sort((a, b) => a - b);
}

/** The levels that still owe a roll of this kind, lowest first. `from`: the level the class casts from, for its roll. */
export function levelsOwed(kind: EarlierKind, read: Pick<EarlierLevels, 'level' | 'classLevel' | 'fields' | 'done'>, from = 1): number[] {
  const top = kind === 'growth' ? read.level : read.classLevel;
  const first = kind === 'growth' ? 1 : Math.max(2, from);
  const done = read.done[kind].filter((level) => level <= top);
  const open = Array.from({ length: Math.max(0, top - first + 1) }, (_, n) => first + n).filter((level) => !done.includes(level));
  if (kind === 'roll') return open;
  return open.slice(Math.max(0, (detailsOf(read.fields).growth ?? []).length - done.length));
}

/** "2 rolls, for levels 2 and 3"; "1 roll, for level 2"; a long run: "8 rolls, for each level from 2 to 9". */
export const owedWords = (levels: readonly number[]): string => `${levels.length} ${levels.length === 1 ? 'roll' : 'rolls'}, for ${levelsInWords(levels)}`;

/** The character's levels, its details and its records; null when they can't be read, or it is not in play. */
export async function loadEarlierLevels(db: Db, actorId: string): Promise<EarlierLevels | 'unread' | null> {
  const [actor, levelUps, earlier] = await Promise.all([
    db.from('actors').select('level, classes, fields, spell_book, approval, status').eq('id', actorId).maybeSingle(),
    db.from('level_ups').select('level, class_index, picks, undone').eq('actor_id', actorId),
    db.from('earlier_rolls').select('kind, level, class_index, undone').eq('actor_id', actorId),
  ]);
  if (actor.error || levelUps.error || earlier.error || !isRecord(actor.data)) return 'unread';
  const hero = actor.data as Record<string, unknown>;
  if (hero.approval !== 'approved' || (hero.status ?? 'active') !== 'active') return null;
  const level = Number(hero.level ?? 1);
  const classes = records(hero.classes);
  // As private.class_level_of: a character's one class is at the character's level (the GM's Edit changes that one
  // alone); one of several is at its own, or the character's where it has none.
  const own = classes.length > 1 ? classes[0]!.level : undefined;
  return {
    level,
    classLevel: typeof own === 'number' ? Math.floor(own) : level,
    fields: hero.fields,
    spellBook: Array.isArray(hero.spell_book) ? hero.spell_book.map(String) : [],
    done: { growth: levelsDone('growth', levelUps.data, earlier.data), roll: levelsDone('roll', levelUps.data, earlier.data) },
  };
}
