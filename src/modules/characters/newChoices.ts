// What a class or a kindred gives since the character was made, and nobody picked yet (Francis, 2027-01-01: "Any feature
// we've added to a class after creation should send a notification to the existing character to make their new
// selection"). Worked out from the setting as it stands, never stored, so a pack's update and a rule switched on later
// both show here. Pure. A list picked once at creation (a background) is not asked again: its player may have emptied it.
import { allGiven, rollRows, type FirstSpellsPlan } from './firstSpells.ts';

/**
 * Whether the class's whole part of First spells is still to make: it asks for a pick, and the book holds nothing that
 * the class gives or offers. With level-0 spells alone it is not: those have a line of their own (`cantripsOwedPlan`).
 * `now`: an id as the packs have it today.
 */
export function classSpellsUnmade(plan: FirstSpellsPlan, book: readonly string[], now: (id: string) => string): boolean {
  const rolls = plan.rolls.filter((g) => g.from === 'class');
  // A table this device can't read could not be rolled on here, and the line would stay for ever.
  if (rolls.some((g) => g.unreadable)) return false;
  const rows = rollRows({ ...plan, rolls });
  const level0 = plan.knownLevel === 0 ? [] : (plan.cantrips?.options ?? []);
  const asked = [...(plan.choose?.options ?? []), ...plan.learned.flatMap((g) => g.options), ...level0, ...rows.flatMap((r) => r.spells)];
  if (asked.length === 0) return false;
  const mine = new Set([...asked, ...(plan.cantrips?.options ?? []), ...allGiven({ ...plan, kindredGiven: [] })].map((s) => now(s.id)));
  return !book.some((id) => mine.has(now(id)));
}
