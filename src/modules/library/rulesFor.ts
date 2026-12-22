// The gear mark (spec pack-tab-lists-and-rules, B1, ruled 2026-12-10; 07 "The gear mark"): one optional field, `rulesFor`,
// on any rule text a pack carries (a chapter's group, a rules part, a GM reference panel, or one entry of a panel), naming
// it as gear's rules: what Equipment rules sets out. From PF7 of spec pack-format-for-the-scene (#1563; P23) a second
// value, `"adventuring"`, names it as the setting's adventuring chapter, which the Adventure tile reads (the Scene build).
// The one home of its values; the pack reader (readParts, readGroups) and the pack checker (scripts/pack-reference.mjs,
// scripts/pack-additions.mjs) read it here. Pure.

/** The values the mark knows. */
export const RULES_FOR = ['gear', 'adventuring'] as const;
export type RulesFor = (typeof RULES_FOR)[number];

/** A mark as read: its value, or null (none, or one the app doesn't know, then with a note saying so). */
export function readRulesFor(raw: unknown): { value: RulesFor | null; note: string | null } {
  if (raw === undefined) return { value: null, note: null };
  const known = RULES_FOR.find((v) => v === raw);
  if (known) return { value: known, note: null };
  return { value: null, note: `rulesFor ${JSON.stringify(raw)} isn't a mark the app knows; the marks are "${RULES_FOR.join('" and "')}". It is read as no mark.` };
}

/** Whether a piece of a pack (its data as written) carries this mark. */
export const isRuleFor = (data: unknown, mark: RulesFor): boolean =>
  typeof data === 'object' && data !== null && readRulesFor((data as Record<string, unknown>).rulesFor).value === mark;
