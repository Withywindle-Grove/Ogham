// Who is in an encounter (scene-build SB7, "Resolve"; #1678). The run of sheets, the encounter's panel, Resolve and the
// players' read all ask this one function. In a town the GM picks them (#2278), and they are kept with the encounter; else
// it is the encounter's group. The database's own is private.who_is_in_encounter. Pure.
import { groupOfCheckName } from './card.ts';

type Card = { encounter: { groupNumber?: number | null; who?: readonly string[] | null }; hit: { name: string } | null };

/** The group an encounter is for: the card's own, else the one its check names, else the first. */
export const groupOfEncounter = (card: Card): number => card.encounter.groupNumber ?? (card.hit ? groupOfCheckName(card.hit.name) : 1);

/**
 * The ids of the characters in an encounter: those the GM picked for it; else those of its group in a split party, else the whole party's. The group is the
 * card's own, else the one its check names; a card that names none (made before the split, or the party's own check) is
 * group 1's, as the database sends its lines.
 */
export function whoIsInEncounter(groups: readonly { number: number; ids: readonly string[] }[], card: Card): readonly string[] {
  if (card.encounter.who) return card.encounter.who;
  const group = groupOfEncounter(card);
  if (groups.length > 1) return groups.find((g) => g.number === group)?.ids ?? [];
  return groups.flatMap((g) => g.ids);
}
