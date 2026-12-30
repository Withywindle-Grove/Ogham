// A run step's words as its sheet lays them out (scene-build SB7; page 97, frames 97-G14 to 97-G17; #1678): the roll, on
// a line of its own beside its die, then the rest, side by side in boxes where every piece has a name of its own. The
// pack's words as written: none is dropped and none is added. Pure.
import { plainLinks } from '../library/linkMarks.ts';
import type { RuleText } from '../library/ruleText.ts';
import { blocksOfRead, type RuleBlock } from './placeRules.ts';

/** A dice roll in a line of words, with its multiplier: "d6", "2d6", "4d6 × 10". */
export const DICE_ROLL = /\b\d*d\d+\b(?:\s*[×x*]\s*\d+)?/i;

/** A piece with a name of its own (a lead-in), as a box draws it. */
export interface NamedWords {
  name: string;
  text: string;
}

export interface StepWords {
  /** The first paragraph that names a die, its own name (a lead-in) before it; null with none. */
  roll: string | null;
  /** The other words, in their order. */
  rest: RuleBlock[];
  /** `rest` as named pieces, where each is a paragraph with a lead-in; null where one is not. */
  named: NamedWords[] | null;
}

export function stepWordsOf(text: RuleText | null): StepWords {
  const blocks = blocksOfRead(text);
  const at = blocks.findIndex((b) => b.kind === 'p' && DICE_ROLL.test(plainLinks(b.text)));
  const roll = blocks[at];
  const rest = blocks.filter((_, i) => i !== at);
  const named = rest.flatMap((b) => (b.kind === 'p' && b.lead ? [{ name: b.lead, text: b.text }] : []));
  const lead = roll?.kind === 'p' && roll.lead ? `${roll.lead}${/[.:!?]$/.test(roll.lead) ? '' : '.'} ` : '';
  return { roll: roll?.kind === 'p' ? lead + plainLinks(roll.text) : null, rest, named: named.length > 0 && named.length === rest.length ? named : null };
}
