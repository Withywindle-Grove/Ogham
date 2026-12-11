// What Give XP or a level… reads and gives (the level-up loop, LU6, #829; docs/specs/level-up-loop.md, "The GM's
// exception"; page 75, 75-G1, G2, P5, P6, approved 2026-12-08; rulings lu-28, lu-29). Pure: who Give to starts with,
// each circle's words, the To field's and the accent's words, and the command's input. XP to characters goes through
// the split (`splitOf`, the same reader as Share party XP): each person a full share of "how much each", their bonuses
// and the pack's one-level cap added as the split adds them. XP into party XP is one line, the GM's source.
import type { GiveXpInput } from '../modules/characters/partyXp.ts';
import { splitOf, type SplitRules } from '../modules/characters/split.ts';
import type { ShareFolk } from './shareXp.ts';

const figure = (n: number) => n.toLocaleString('en');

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
 * from the split, a full share each of `amount`, with their bonuses and the pack's cap (all to the first class, as the
 * share-out gives it).
 */
export function giveInput({ campaignId, amount, why, to, rules }: { campaignId: string; amount: number; why: string; to: GiveTo; rules: SplitRules }): GiveXpInput {
  if (to === 'party') return { campaignId, to: 'party', amount, what: why };
  const split = splitOf({ total: amount * to.length, people: to.map((p) => ({ ...p, kind: 'character' as const, chosen: true })), rules });
  return { campaignId, to: 'characters', gives: split.rows.map((r) => ({ actorId: r.id, gains: [r.gets] })) };
}
