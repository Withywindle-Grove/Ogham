// A rule's choices and how they read (tf-3, sp-14, of-1). Pure: the rule rows draw a rule's control by them
// (src/ui/ruleRows.tsx, which re-exports them), and a setting's counts read which rules are on by them.

export interface RuleChoice {
  id: string;
  name: string;
  notes?: string;
  /** The pack's short label (`choices[].short`, about 14 letters; tf-3). */
  short?: string;
  /** The pack it comes from, on a rule another pack extends (of-1): the choices are labelled with it. */
  pack?: string;
}

/** A rule's choices from more than one pack (of-1, `extends`): shown under each pack's name, never as segments. */
export const fromSeveralPacks = (choices: readonly RuleChoice[]): boolean => new Set(choices.map((c) => c.pack ?? '')).size > 1;

const ON_WORDS = new Set(['on', 'yes']);
const OFF_WORDS = new Set(['off', 'no']);

/**
 * A two-state rule's choices (sp-14, C-2 A ruled at sitting B, 2026-11-30): exactly two choices from one pack, one
 * reading on and the other off by its id or its name (on/off, yes/no, in either order); null otherwise, so two named
 * ways ("Ascending", "Descending") and three choices or more keep their segments or ▾ button.
 */
export function switchChoices(choices: readonly RuleChoice[]): { on: string; off: string } | null {
  if (choices.length !== 2 || fromSeveralPacks(choices)) return null;
  const reads = (c: RuleChoice, words: Set<string>) => words.has(c.id.trim().toLowerCase()) || words.has(c.name.trim().toLowerCase());
  const on = choices.filter((c) => reads(c, ON_WORDS) && !reads(c, OFF_WORDS));
  const off = choices.filter((c) => reads(c, OFF_WORDS) && !reads(c, ON_WORDS));
  return on.length === 1 && off.length === 1 ? { on: on[0]!.id, off: off[0]!.id } : null;
}
