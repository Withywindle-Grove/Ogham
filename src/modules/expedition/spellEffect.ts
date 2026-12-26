// What a spell does in play (loop 9d, SE-2, #1003; docs/specs/magic-tab-spell-effects.md, The readers; mt-7, mt-8,
// mt-19, mt-30; 07 spells' `targets` and `cumulative`). Pure readers of a spell's pack entry, by the way it is cast:
// the facts of its sheet's "What it does in play", whether a cast asks "on whom?", and whether a second casting on a
// target renews or adds. Their readers: the spell's sheet (84-F1), "on whom?" (84-F2), the cast's toast and the GM's
// log line. A fact the pack does not give is left out, never guessed.
import { forClass } from '../characters/firstSpells.ts';
import { inUnit, type TimeUnits } from './clock.ts';
import { readDuration } from './effects.ts';
import { askedLength, type Condition, type LengthFigures } from './statusPlay.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Whom a spell reaches: the caster alone (`self`), or others in the pack's words, the caster offered or not. */
export type SpellTargets = { kind: 'self' } | { kind: 'chosen'; words: string; mayIncludeCaster: boolean };

/** What a spell does in play, one way cast. */
export interface SpellInPlay {
  /** Null when the pack gives no `targets`. */
  targets: SpellTargets | null;
  /** The condition it puts on; null with no `conditionId`, or one the setting does not have. */
  condition: Pick<Condition, 'id' | 'name' | 'stacks' | 'levels'> | null;
  /** Its length at the caster's level, in words ("1 turn", "while you concentrate"); null when it can't be read. */
  length: string | null;
  /** The save keys it allows (`saves`), as the pack writes them. */
  saves: string[];
  /** It ties the caster down (`concentration: true`, or a duration of "concentration"). */
  concentration: boolean;
  /** Whether a second casting adds (`cumulative`); null when the pack does not say. */
  cumulative: boolean | null;
}

/** `targets`: "self", words, or `{ text, mayIncludeCaster? }`; null for anything else. */
function readTargets(value: unknown): SpellTargets | null {
  if (typeof value === 'string') {
    const words = value.trim();
    if (!words) return null;
    return words.toLowerCase() === 'self' ? { kind: 'self' } : { kind: 'chosen', words, mayIncludeCaster: false };
  }
  if (!isRecord(value) || !text(value.text)) return null;
  if (text(value.text).toLowerCase() === 'self') return { kind: 'self' };
  return { kind: 'chosen', words: text(value.text), mayIncludeCaster: value.mayIncludeCaster === true };
}

/** A length in words, from what `readDuration` makes of it. */
function lengthOf(duration: unknown, units: TimeUnits, level: number, spellLevel: number): string | null {
  const lasting = readDuration(duration, units, level, spellLevel);
  if (!lasting) return null;
  switch (lasting.kind) {
    case 'timed': {
      const unit = isRecord(duration) && typeof duration.unit === 'string' ? duration.unit : 'turn';
      const span = inUnit(lasting.seconds, unit, units);
      return span ? plural(span.value, span.unit) : null;
    }
    case 'concentration':
      return 'while you concentrate';
    case 'untilBroken':
      return 'until broken';
    case 'permanent':
      return 'permanent';
    case 'roll':
      return `${lasting.dice} ${lasting.unit}s, rolled`;
    case 'untilRest':
      return 'until a rest';
    case 'words':
      return lasting.text;
  }
}

/**
 * What a spell does in play, for a caster of this class (`keys`, as every spell field may be keyed by class) at this
 * level, cast this way. The reversed way reads `reversed`'s own field first and shares the spell's targets, length,
 * saves, concentration and cumulative where it gives none; it never borrows the spell's condition (Unmake fear puts
 * nothing on; Make fear puts on Frightened only when `reversed.conditionId` says so).
 */
export function spellInPlay(
  spell: Record<string, unknown>,
  keys: readonly string[],
  level: number,
  conditions: readonly Condition[],
  units: TimeUnits,
  reversed = false,
  /** The level it is cast at, for a length that goes by it. */
  spellLevel = 1,
): SpellInPlay {
  const form = reversed && isRecord(spell.reversed) ? spell.reversed : {};
  const field = (key: string) => forClass(key in form ? form[key] : spell[key], keys);
  const conditionId = text(reversed ? forClass(form.conditionId, keys) : field('conditionId'));
  const found = conditionId ? conditions.find((c) => c.id === conditionId) : undefined;
  const duration = field('duration');
  const saves = field('saves');
  const cumulative = field('cumulative');
  return {
    targets: readTargets(field('targets')),
    condition: found ? { id: found.id, name: found.name, stacks: found.stacks, levels: found.levels } : null,
    length: lengthOf(duration, units, level, spellLevel),
    saves: Array.isArray(saves) ? saves.map(text).filter(Boolean) : [],
    concentration: field('concentration') === true || duration === 'concentration',
    cumulative: typeof cumulative === 'boolean' ? cumulative : null,
  };
}

/**
 * The sheet's "What it does in play" line (84-F1): Targets, Puts on (the condition and its length), Concentration and
 * Cumulative, each only where the pack gives it. A length without a condition puts nothing on, so it is not a fact here
 * (the sheet's Duration already says it).
 */
export function inPlayFacts(play: SpellInPlay): { label: string; text: string }[] {
  const facts: { label: string; text: string }[] = [];
  if (play.targets) facts.push({ label: 'Targets', text: play.targets.kind === 'self' ? 'you alone' : play.targets.words });
  if (play.condition) facts.push({ label: 'Puts on', text: [play.condition.name, play.length].filter(Boolean).join(', ') });
  if (play.concentration) facts.push({ label: 'Concentration', text: 'yes' });
  if (play.cumulative !== null) facts.push({ label: 'Cumulative', text: play.cumulative ? 'yes: a second casting adds' : 'no: a second casting does not add' });
  return facts;
}

/** How long a cast's status lasts, as `character.castSpell` sends it: a timer with the figures it came from, a rest, or neither. */
export interface CastLength {
  timer: { seconds: number; unit: string } | null;
  untilRest: boolean;
  figures: LengthFigures | null;
}

/**
 * The length of a spell cast this way (#1002), worked out at the caster's level and the spell's, with the roll when it
 * has dice. No timer for words, "concentration", a roll still to be given, or a length the app can't read. The way is
 * read as `spellInPlay` reads it.
 */
export function castLength(spell: Record<string, unknown>, keys: readonly string[], units: TimeUnits, answers: LengthFigures, reversed = false): CastLength {
  const form = reversed && isRecord(spell.reversed) ? spell.reversed : {};
  const duration = forClass('duration' in form ? form.duration : spell.duration, keys);
  const { timer, figures } = askedLength({ duration }, units, answers);
  return { timer, untilRest: readDuration(duration, units)?.kind === 'untilRest', figures: timer && Object.keys(figures).length > 0 ? figures : null };
}

/** What Cast does next: "on whom?" (with the caster offered or not), straight onto the caster, or nothing to ask. */
export type CastAsk = { kind: 'ask'; offerCaster: boolean } | { kind: 'self' } | { kind: 'none' };

/**
 * Whether a cast asks "on whom?" (mt-8, 84-F2): only a spell that puts a condition on someone. `self` puts it on the
 * caster without asking; no condition casts at once. The caster is offered when the targets may include them, or when
 * the pack gives no targets yet (sitting B, B3).
 */
export function castAsks(play: SpellInPlay): CastAsk {
  if (!play.condition) return { kind: 'none' };
  if (play.targets?.kind === 'self') return { kind: 'self' };
  return { kind: 'ask', offerCaster: play.targets === null || play.targets.mayIncludeCaster };
}

/**
 * What a cast does on one target that may already have the condition: `add` a new status; `renew` the one on (its
 * length starts again, nothing added; the toast says "renewed"); or `asCondition`, the condition's own stacking or
 * stepping (status.add, built). `cumulative: false` renews; `true` follows the condition; absent reads as the
 * condition's own stacking: renew when it neither stacks nor steps. A status is matched by its condition on the
 * wearer, whoever cast it, as status.add matches.
 */
export function renewOrAdd(
  spell: { cumulative: boolean | null; condition: Pick<Condition, 'id' | 'stacks' | 'levels'> },
  statuses: readonly { actorId: string; conditionId: string | null; endedAt: number | null }[],
  targetId: string,
): 'add' | 'renew' | 'asCondition' {
  const on = statuses.some((s) => s.actorId === targetId && s.conditionId === spell.condition.id && s.endedAt === null);
  if (!on) return 'add';
  if (spell.cumulative === false) return 'renew';
  if (spell.cumulative === true) return 'asCondition';
  return spell.condition.stacks || (spell.condition.levels?.length ?? 0) > 0 ? 'asCondition' : 'renew';
}
