// The words for a rule whose stored choice its pack no longer has (#2634; page 134, 134-4, approved 2027-01-02; rsm-4, rsm-5,
// rsm-9): `isGone` (renamedChoices.ts) says which rules. The stored choice is never changed by the app itself, so a later
// pack that has it again finds it. Pure.

/** The line on the rule; `until` names the choice that counts until the GM picks. */
export const goneWords = (until: string): string => `Your choice is no longer in the pack. Pick again. Until then: ${until}.`;

/** Under a fold's name, open or closed: how many of its rules have such a choice; undefined with none. `gone`: their ids. */
export function pickAgainWords(rules: readonly { id: string }[], gone: ReadonlySet<string> | undefined): string | undefined {
  const count = gone ? rules.filter((rule) => gone.has(rule.id)).length : 0;
  return count > 0 ? `${count} to pick again` : undefined;
}
