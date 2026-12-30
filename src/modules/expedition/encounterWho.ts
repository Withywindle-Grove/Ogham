// Who is in an encounter (scene-build SB7, "Resolve"; #1678). The run of sheets, the encounter's panel, Resolve and the
// players' read all ask this one function, so a later loop's step "Who" (sts-14, a settlement) changes it alone. Today
// it answers the encounter's group; nothing new is stored. Pure.
import { groupOfCheckName } from './card.ts';

type Card = { encounter: { groupNumber?: number | null }; hit: { name: string } | null };

/** The group an encounter is for: the card's own, else the one its check names, else the first. */
export const groupOfEncounter = (card: Card): number => card.encounter.groupNumber ?? (card.hit ? groupOfCheckName(card.hit.name) : 1);

/**
 * The ids of the characters in an encounter: those of its group in a split party, else the whole party's. The group is the
 * card's own, else the one its check names; a card that names none (made before the split, or the party's own check) is
 * group 1's, as the database sends its lines.
 */
export function whoIsInEncounter(groups: readonly { number: number; ids: readonly string[] }[], card: Card): readonly string[] {
  const group = groupOfEncounter(card);
  if (groups.length > 1) return groups.find((g) => g.number === group)?.ids ?? [];
  return groups.flatMap((g) => g.ids);
}
