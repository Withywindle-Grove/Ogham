// What Give XP or a level… reads and gives (the level-up loop, LU6, #829; docs/specs/level-up-loop.md, "The GM's
// exception"; page 75, 75-G1, G2, P5, P6, approved 2026-12-08; rulings lu-28, lu-29). Pure: who Give to starts with,
// each circle's words, the To field's and the accent's words, and the command's input. XP to characters goes through
// the split (`splitOf`, the same reader as Share party XP): each person a full share of "how much each", their bonuses
// added as the split adds them, never the one-level cap (Francis, 11 Dec). XP into party XP is one line, the GM's source.
import type { GiveXpInput } from '../modules/characters/partyXp.ts';
import type { giveLevel } from '../modules/characters/levelUpData.ts';
import { splitOf, type SplitRules } from '../modules/characters/split.ts';
import type { ShareFolk } from './shareXp.ts';

const figure = (n: number) => n.toLocaleString('en');

/** What level.give takes. */
export type GiveLevelInput = Parameters<typeof giveLevel.run>[2];

/** Who gets the XP: Party XP, or these people (none picked yet: an empty list). */
export type GiveTo = 'party' | readonly ShareFolk[];

/** Give to starts with every character who has a class (75-G2): a hireling, and anyone with no class, left out. */
export const startChosen = (folk: readonly ShareFolk[]): string[] => folk.filter((p) => p.kind === 'character' && p.hasClass).map((p) => p.id);

/** The words under a circle in Give to: "Level 3"; "A hireling"; "No class yet" (no class holds XP, LU2's ⚑ 1). */
export function circleWords(p: ShareFolk): string {
  if (!p.hasClass) return 'No class yet';
  return p.kind === 'hireling' ? 'A hireling' : `Level ${p.level}`;
}

/** The To field's words: "Wren, Odo, Sister Hale"; "Party XP"; "Pick who gets it". */
export function toWords(to: GiveTo): string {
  if (to === 'party') return 'Party XP';
  return to.length === 0 ? 'Pick who gets it' : to.map((p) => p.name).join(', ');
}

/** The one accent (75-G1): "Give 150 XP to 3", "Give 150 XP to Wren", "Give 150 XP to party XP"; "Give XP" before a figure. */
export function giveWords(amount: number | null, to: GiveTo): string {
  const xp = amount ? `${figure(amount)} XP` : 'XP';
  if (to === 'party') return `Give ${xp} to party XP`;
  if (to.length === 1) return `Give ${xp} to ${to[0]!.name}`;
  return to.length === 0 ? `Give ${xp}` : `Give ${xp} to ${to.length}`;
}

/** The toast once given: "Gave Wren 150 XP", "Gave 150 XP each to 3", "Put 150 XP in party XP". */
export function givenWords(amount: number, to: GiveTo): string {
  if (to === 'party') return `Put ${figure(amount)} XP in party XP`;
  return to.length === 1 ? `Gave ${to[0]!.name} ${figure(amount)} XP` : `Gave ${figure(amount)} XP each to ${to.length}`;
}

/**
 * The command's input (xp.give): into party XP, one line with the reason as its words; to characters, each person's XP
 * from the split, a full share each of `amount`, with their bonuses (all to the first class, as the share-out gives
 * it). Never the setting's one-level cap, whatever this session gave already (Francis, 11 Dec: bonuses, no cap).
 */
export function giveInput({ campaignId, amount, why, to, rules }: { campaignId: string; amount: number; why: string; to: GiveTo; rules: SplitRules }): GiveXpInput {
  if (to === 'party') return { campaignId, to: 'party', amount, what: why };
  const people = to.map((p) => ({ ...p, kind: 'character' as const, chosen: true, sessionXp: 0 }));
  const split = splitOf({ total: amount * to.length, people, rules: { ...rules, maxOneLevelPerSession: false } });
  return { campaignId, to: 'characters', gives: split.rows.map((r) => ({ actorId: r.id, gains: [r.gets] })) };
}

// A level (LU9, #831; 75-G3; lu-28 to lu-30) ----------------------------------------------------------------------------

/** The one accent (75-G3): "Give a level to 3", "Give a level to Wren"; "Give a level" before anyone is picked. */
export function giveLevelWords(to: readonly ShareFolk[]): string {
  if (to.length === 1) return `Give a level to ${to[0]!.name}`;
  return to.length === 0 ? 'Give a level' : `Give a level to ${to.length}`;
}

/** The toast once given: "Gave Wren level 4", "Gave a level each to 3". */
export function givenLevelWords(to: readonly ShareFolk[]): string {
  return to.length === 1 ? `Gave ${to[0]!.name} level ${to[0]!.level + 1}` : `Gave a level each to ${to.length}`;
}

/**
 * level.give's inputs, one a character (each its own request, logged with the reason): the next level of the first
 * class, the XP raised to that level's start when below it (lu-30); past the table's top, or with none, left as it is.
 */
export function giveLevelInputs({ campaignId, why, to }: { campaignId: string; why: string; to: readonly ShareFolk[] }): GiveLevelInput[] {
  return to.map((p) => {
    const start = p.xpLevels?.find((r) => r.level === p.level + 1)?.xp ?? null;
    return { character: { id: p.id, campaignId, ownerUserId: null }, classIndex: 0, level: p.level + 1, reason: why, gains: [start === null ? 0 : Math.max(0, start - p.xp)] };
  });
}

/** Those at their highest level, whom Give a level asks about first (124-2a, 2b): the class's last level, which the GM can't go over, before a kindred's. */
export function atHighest(to: readonly ShareFolk[]): { by: 'kindred' | 'class'; people: ShareFolk[] } | null {
  const at = (by: 'kindred' | 'class') => to.filter((p) => p.highest?.by === by && p.level >= p.highest.level);
  const last = at('class');
  if (last.length > 0) return { by: 'class', people: last };
  const kindred = at('kindred');
  return kindred.length > 0 ? { by: 'kindred', people: kindred } : null;
}

/** "Odo is at the highest level", "Odo and Wren are at the highest level". */
export function atHighestTitle(people: readonly ShareFolk[]): string {
  const names = people.map((p) => p.name);
  return names.length === 1 ? `${names[0]} is at the highest level` : `${names.slice(0, -1).join(', ')} and ${names.at(-1)} are at the highest level`;
}

/** "Odo", "Odo and Wren", "Odo, Wren and Pip". */
const namesOf = (people: readonly ShareFolk[]) => (people.length <= 1 ? (people[0]?.name ?? '') : `${people.slice(0, -1).map((p) => p.name).join(', ')} and ${people.at(-1)!.name}`);

/**
 * Who still waits at a level given before (clw-11, 124-7): "Odo has not taken level 4 yet.", "Odo and Wren have not taken
 * level 4 yet.", a sentence for each level; '' when nobody does. `given` holds each one's given levels.
 */
export function notTakenWords(to: readonly ShareFolk[], given: ReadonlyMap<string, readonly number[]>): string {
  const waiting = to.filter((p) => given.get(p.id)?.includes(p.level + 1));
  const levels = [...new Set(waiting.map((p) => p.level + 1))].sort((a, b) => a - b);
  return levels
    .map((level) => {
      const people = waiting.filter((p) => p.level + 1 === level);
      return `${namesOf(people)} ${people.length === 1 ? 'has' : 'have'} not taken level ${level} yet.`;
    })
    .join(' ');
}
