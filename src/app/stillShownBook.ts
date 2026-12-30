// The campaign's packs and entries as the list "Players still see" (#2083) judges by them: the same rows, and the same
// reader of an id in a text, as the GM's cards (placeLinesAtHand.ts). Not the setting rules in play: there one pack's
// entry stands before another's of the same id, and a card draws its own pack's.
import { holdersOfLocations, placeTypeOf } from '../modules/expedition/placeTree.ts';
import type { StillShownBook } from '../modules/expedition/stillShown.ts';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { bookReader } from './placeLinesAtHand.ts';

const idOf = (value: unknown): string | null => (typeof value === 'string' && value.trim()) || null;

export function stillShownBook({ packs, entries }: { packs: readonly CampaignPack[]; entries: readonly CampaignEntry[] }): StillShownBook {
  const now = entries.filter((e) => !e.removed);
  const versions = new Map(packs.map((pack) => [pack.packId, pack.formatVersion ?? 1]));
  const places = now.flatMap((e) =>
    e.kind === 'location'
      ? [{ entry: e, packId: e.packId, entryId: e.packEntryId, parentId: idOf(e.data.parentId), type: placeTypeOf(idOf(e.data.type), versions.get(e.packId) ?? 1), hex: idOf(e.data.hex) }]
      : [],
  );
  // An Area or a Region with Locations opens no card (p2p-2): the party never stands there, and the lists don't read it.
  const closed = new Set([...holdersOfLocations(places)].map(({ entry }) => entry));
  const readers = new Map<string, ReturnType<typeof bookReader>>();
  return {
    entries: now.filter((e) => !closed.has(e)),
    opens: (home, kind, id) => {
      const reader = readers.get(home) ?? bookReader({ packs, entries: now }, home);
      readers.set(home, reader);
      const found = reader.byRef(`${kind}/${id}`);
      // An entry with no name but its id has no sheet: its tap says that no pack has it.
      return found && idOf(found.name) !== null && found.name.trim() !== found.packEntryId ? found : null;
    },
  };
}
