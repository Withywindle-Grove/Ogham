// What a pack says a place's rule does to whoever it catches (`hits` on a rule; #1912; scene-build SB4, "Who slipped?",
// page 97, 97-G33): `{ ask?, done?, condition?, damage? }`, each part read by itself, so one the app can't read never
// costs the others. The GM's alone: the players' read of a rule never sends it. The checker reads it here too
// (scripts/pack-rule-hits.mjs), and so do the words of the sheet's button and its toast. Pure.
import { listWords } from '../../core/nameWords.ts';
import { plainLinks } from '../library/linkMarks.ts';

export interface RuleHits {
  /** The sheet's title ("Who slipped?"); '' for the rule's own name. */
  ask: string;
  /** What ends the button's words ("in the water"); '' when the pack gives none. */
  done: string;
  /** The condition put on everyone caught, by its id; null for none. */
  condition: string | null;
  /** The GM steps a figure of hit points for each person caught; the app rolls nothing. */
  damage: boolean;
}

/** The parts of `hits`, in the order the docs give them. */
export const HIT_PARTS = ['ask', 'done', 'condition', 'damage'] as const;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const wordsOf = (value: unknown): string => (typeof value === 'string' ? plainLinks(value).trim() : '');

/** Whether the app can use this value for a part of `hits`. */
export const readsAsHitPart = (part: (typeof HIT_PARTS)[number], value: unknown): boolean => (part === 'damage' ? typeof value === 'boolean' : wordsOf(value) !== '');

/** A rule's `hits`; null when it has none, or none of its parts says anything. */
export function readRuleHits(value: unknown): RuleHits | null {
  if (!isObject(value)) return null;
  const condition = typeof value.condition === 'string' ? value.condition.trim() : '';
  const hits: RuleHits = { ask: wordsOf(value.ask), done: wordsOf(value.done), condition: condition || null, damage: value.damage === true };
  return hits.ask || hits.done || hits.condition || hits.damage ? hits : null;
}

/** What a hit will do, as far as the app can: the condition's name when the packs have it, and hit points. */
export interface HitEffect {
  /** The pack's ending for the button's words. */
  done: string;
  condition: string | null;
  damage: boolean;
}

/** The most names the button lists; from one more it counts them ("4 people"), as a trap's does. */
const NAMES_MOST = 3;

/** "Ash and Wren", or "5 people". */
export const hitPeopleWords = (names: readonly string[]): string => (names.length > NAMES_MOST ? `${names.length} people` : listWords(names));

/**
 * The button's words for the people picked: "Ash is in the water", "Ash and Wren are in the water"; with no ending from
 * the pack, "Ash gets Soaked", or "Ash is hit" for hit points alone. A rule with no effect the app can apply only logs
 * them, and says so: "Log Ash and Wren". With nobody picked, the same act without a name.
 */
export function hitButtonWords(names: readonly string[], { done, condition, damage }: HitEffect): string {
  const one = names.length === 1;
  if (condition === null && !damage) return names.length === 0 ? 'Log' : `Log ${hitPeopleWords(names)}`;
  if (names.length === 0) return done ? done.charAt(0).toUpperCase() + done.slice(1) : (condition ?? 'Hit');
  if (done) return `${hitPeopleWords(names)} ${one ? 'is' : 'are'} ${done}`;
  if (condition !== null) return `${hitPeopleWords(names)} ${one ? 'gets' : 'get'} ${condition}`;
  return `${hitPeopleWords(names)} ${one ? 'is' : 'are'} hit`;
}

/**
 * What the GM must take off by hand at a rest, for the toast; null with nothing. A length until a rest that is secret is
 * put on with no end (#1274), and an animal has no rest of its own.
 */
export function restWarning(condition: string, ends: boolean, people: readonly { name: string; kind: string }[]): string | null {
  if (!ends) return `${condition} won’t end at a rest by itself. Take it off then.`;
  const animals = people.filter((p) => p.kind === 'animal').map((p) => p.name);
  return animals.length === 0 ? null : `${condition} won’t end on ${hitPeopleWords(animals)} at a rest. Take it off then.`;
}

/** The toast's words once it is done: the button's, in the past ("Logged Ash", "Ash got Soaked", "Ash is in the water"). */
export function hitToastWords(names: readonly string[], effect: HitEffect): string {
  if (effect.condition === null && !effect.damage) return `Logged ${hitPeopleWords(names)}.`;
  if (!effect.done && effect.condition !== null) return `${hitPeopleWords(names)} got ${effect.condition}.`;
  if (!effect.done) return `${hitPeopleWords(names)} ${names.length === 1 ? 'was' : 'were'} hit.`;
  return `${hitButtonWords(names, effect).replace(/[.!]$/, '')}.`;
}
