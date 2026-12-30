// What the trap's screens say (scene-build SB24; page 97, 97-G71 to 97-G75, 97-P36; #1697): the button of "Who is
// caught?", an effect's tag, the toasts, and the caught player's alert. A number and its unit stay on one line. Pure.
import { inUnit, type TimeUnits } from '../modules/expedition/clock.ts';
import { DAWN_UNIT, UNTIL_DAWN } from '../modules/expedition/nightLength.ts';
import type { TrapAlert, TrapAlertEffect } from '../modules/expedition/trapState.ts';
import { joinNames } from '../modules/library/kindredLines.ts';

/** From this many people the button counts them (reading 3). */
const COUNTED_FROM = 4;

const peopleWords = (count: number) => (count === 1 ? '1 person' : `${count} people`);

/** "Apply to Ash and Wren"; "Apply to 5 people"; "No one is caught". */
export const applyWords = (names: readonly string[]): string => (names.length === 0 ? 'No one is caught' : `Apply to ${names.length < COUNTED_FROM ? joinNames(names) : peopleWords(names.length)}`);

/** The same where the names don't fit on one line of the button. */
export const applyCountWords = (names: readonly string[]): string => (names.length === 0 ? applyWords(names) : `Apply to ${peopleWords(names.length)}`);

/** "Loose planks caught Ash and Wren."; "Loose planks was sprung. It caught no one.", as the log says it. */
export const sprungWords = (trap: string, names: readonly string[]): string =>
  names.length === 0 ? `${trap} was sprung. It caught no one.` : `${trap} caught ${names.length < COUNTED_FROM ? joinNames(names) : peopleWords(names.length)}.`;

/** "3 turns", never broken over two lines; null for a unit the campaign's clock lacks. */
export function lengthOf(seconds: number, unit: string, units: TimeUnits): string | null {
  if (unit === DAWN_UNIT) return UNTIL_DAWN;
  const span = inUnit(seconds, unit, units);
  return span && `${span.value}\u00a0${span.unit}${span.value === 1 ? '' : 's'}`;
}

/** An effect's tag: "On fire, 3 turns", "Weary, until rest", "Weary". */
export function effectWords(name: string, { timer, untilRest }: { timer: { seconds: number; unit: string } | null; untilRest: boolean }, units: TimeUnits): string {
  const time = untilRest ? 'until rest' : timer && lengthOf(timer.seconds, timer.unit, units);
  return time ? `${name}, ${time}` : name;
}

/** What each alert begins with (trp-9). */
export const ALERT_TITLE = 'You fell for a trap! Be more careful.';

const sentence = (words: string) => (/[.!?…]$/.test(words) ? words : `${words}.`);

function alertEffect(effect: TrapAlertEffect, units: TimeUnits): string {
  if ('words' in effect) return sentence(effect.words);
  const time = effect.time && lengthOf(effect.time.seconds, effect.time.unit ?? 'turn', units);
  return sentence(`${effect.name}${effect.stacks > 1 ? ` ×${effect.stacks}` : ''}${time ? ` for ${time}` : ''}`);
}

/**
 * The alert's second line: "4 damage taken. On fire for 3 turns."; empty with neither. `who`: the character's name, for a
 * player who has more than one (reading 9); an empty one is left out.
 */
export function alertWords({ damage, effects }: Pick<TrapAlert, 'damage' | 'effects'>, units: TimeUnits, who = ''): string {
  const words = [...(damage > 0 ? [`${damage}\u00a0damage taken.`] : []), ...effects.map((effect) => alertEffect(effect, units))].join(' ');
  return who ? `${who}${words ? `: ${words}` : '.'}` : words;
}
