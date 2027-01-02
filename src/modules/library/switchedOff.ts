// An entry of a trait list that an optional rule switches off (#2817; design/rulings/switched-off-talent-2027-01-02.md):
// it stays in its list and says why it can't be picked, and a character who has it keeps it. This file marks such an
// entry as the setting is read (settingInPlay.ts) and holds the words; what may be picked is traitLists.ts's. Pure.
import { entryOptionSpec, optionSpecOn, specParts, type Choices } from './optionGate.ts';
import { choiceWords } from './settingChoices.ts';
import { entryByRef } from './stack.ts';

/** The optional rule that switches an entry off, by its name: it can't be picked with the rule, or without it (`needs`). */
export interface SwitchedOff {
  rule: string;
  needs?: true;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

type Entry = { kind: string; packEntryId: string; packId: string; name: string; data: Record<string, unknown> };

/**
 * The rule that keeps an entry with this option spec out (sot-1, sot-5), for a spec that is off: an option's own name
 * where the entry goes with it off ("Not with Weapon skills") or on ("Only with …"); of an option with other choices,
 * the words of the choice it needs.
 */
export function switchedOffBy(options: readonly Entry[], spec: string): SwitchedOff {
  const parts = specParts(spec).map((part) => {
    const option = entryByRef(part.pack ? options.filter((e) => e.packId === part.pack) : options, 'option', part.option);
    const named = part.choice === 'off' || part.choice === 'on' || !part.choice;
    return { not: part.choice === 'off', rule: named ? (option?.name ?? part.option) : choiceWords(options, `${part.option}=${part.choice}`) };
  });
  const not = parts.filter((p) => p.not);
  return not.length > 0 ? { rule: not.map((p) => p.rule).join(' and ') } : { rule: parts.map((p) => p.rule).join(' or '), needs: true };
}

/**
 * The trait lists with each entry whose own `option` (07) names a choice not in force marked `switchedOff`; every other
 * entry as it is, the same one back. `options`: the campaign's entries, for the rule's name.
 */
export function withTalentsMarked<T extends Entry>(entries: readonly T[], choices: Choices, options: readonly Entry[]): T[] {
  const off = (e: unknown): e is Record<string, unknown> => isRecord(e) && !optionSpecOn(entryOptionSpec(e), choices);
  return entries.map((entry) => {
    const listed: unknown = entry.data.entries;
    if (entry.kind !== 'traitList' || !Array.isArray(listed) || !listed.some(off)) return entry;
    return { ...entry, data: { ...entry.data, entries: listed.map((e: unknown) => (off(e) ? { ...e, switchedOff: switchedOffBy(options, entryOptionSpec(e)) } : e)) } };
  });
}

/** An entry's mark as a list reads it; null without one. */
export const switchedOffOf = (raw: unknown): SwitchedOff | null => (isRecord(raw) && typeof raw.rule === 'string' && raw.rule.trim() ? { rule: raw.rule.trim(), ...(raw.needs === true ? { needs: true as const } : {}) } : null);

/** The warning line (sot-1, sot-3, sot-5): "Not with Weapon skills", "Only with Weapon skills"; "… Yours stays." for who has it. */
export const offLine = (off: SwitchedOff, yours = false): string => `${off.needs ? 'Only' : 'Not'} with ${off.rule}${yours ? '. Yours stays.' : ''}`;

/** Why it can't be picked, in one sentence (sot-2), or two for a character who has it and keeps it (sot-3). */
export const offWhy = (off: SwitchedOff, name: string, yours = false): string =>
  `This campaign ${off.needs ? 'doesn’t use' : 'uses'} ${off.rule}, so ${name} can’t be picked${yours ? ' any more. You had it before, and you keep it.' : '.'}`;
