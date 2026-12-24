// A pack's person, as the app reads one of its marks (07 Adventure packs §5; spec adventure-format, B2, #373). The
// importer keeps each of `npcs` whole as the GM's entry (kind `npc`, never sent to a player; packFile.ts); this reads
// `canJoin`, the one way the person may join the party. Pure. Nothing in the app reads it yet: joining is M9's (`11`
// G-255); the checker does (scripts/pack-adventure-marks.mjs).

/** The ways a person may join the party, as a pack writes them. A pet needs its stat block (`statBlockId` or `statBlockRef`). */
export const JOIN_AS = ['hireling', 'retainer', 'pet'] as const;
export type JoinAs = (typeof JOIN_AS)[number];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A person's `canJoin`: one of `JOIN_AS`, or null when the pack writes none or another word (pack:check names it). */
export function canJoinOf(person: unknown): JoinAs | null {
  if (!isRecord(person)) return null;
  return (JOIN_AS as readonly unknown[]).includes(person.canJoin) ? (person.canJoin as JoinAs) : null;
}
