// Which of the attached packs' places are in play (#2078; 07 "Supplements: parts, groups and pick lists"): a place whose
// toolkit or adventure part, or whose option, the campaign has switched off is not there, exactly as any other entry; nor
// is one the pack's newest version left out (#316). The one gate decides it (`bookView`, the setting in play). Each such
// place is marked, never dropped: the lists leave it out (`listedPlaces`, placeTree.ts), while the page of a party that
// stands in it still finds its number, the way up and its rooms. One the campaign has already is marked `known` too, so
// a part switched off later takes no place the party has seen from the lists; the places above it are `known` with it, so
// it keeps its Area.
import type { Db } from '../../core/supabase.ts';
import { loadCampaignPacks, type CampaignEntry, type CampaignPack } from '../library/campaignPacks.ts';
import { readEntries, rowsOf, type WholeEntryRow } from '../library/entryRead.ts';
import { bookView } from '../library/settingInPlay.ts';
import { ancestorsOf, placeOf, type PackPlace } from './placeTree.ts';

/** The fields of a location the gate reads (`category`: a patch may match by it), for the read that lists the places. */
export const IN_PLAY_FIELDS = ['part', 'option', 'onlyWithOption', 'category'] as const;

/** What decides which places are in play: the attached packs with the campaign's choices, and every pack's options and patches. */
export interface PlayGate {
  packs: CampaignPack[];
  choices: WholeEntryRow[];
}

/** Read for every attached pack, those with no places too: another pack's option or patch may switch a place. Null when a read fails. */
export async function loadPlayGate(db: Db, campaignId: string, packIds: readonly string[]): Promise<PlayGate | null> {
  const [packs, choices] = await Promise.all([loadCampaignPacks(db, campaignId), readEntries(db, { packIds, kinds: ['option', 'patch'], hidden: true }).then(rowsOf)]);
  return packs && choices ? { packs, choices } : null;
}

const asEntry = (row: WholeEntryRow): CampaignEntry => ({ kind: row.kind, packId: row.packId, packEntryId: row.packEntryId, name: row.name, data: row.data, ...(row.removed ? { removed: true as const } : {}) });

/** The places with those not in play marked `off`; `rows` are the entries they were read from. */
export function markedOff(places: readonly PackPlace[], rows: readonly WholeEntryRow[], { packs, choices }: PlayGate): PackPlace[] {
  const inPlay = new Set(bookView(packs, [...choices, ...rows].map(asEntry)).flatMap((e) => (e.kind === 'location' ? [`${e.packId}\n${e.packEntryId}`] : [])));
  return places.map((p) => (inPlay.has(`${p.packId}\n${p.entryId}`) ? p : { ...p, off: true as const }));
}

/**
 * The places with those the campaign has marked `known`, read afresh for each opening of a list: a party in a dungeon
 * that is off goes on to its next room. The list itself when none is off; null when the read fails.
 */
export async function markedKnown(db: Db, campaignId: string, places: PackPlace[]): Promise<PackPlace[] | null> {
  const packIds = [...new Set(places.flatMap((p) => (p.off ? [p.packId] : [])))];
  if (packIds.length === 0) return places;
  const made = await db.from('places').select('pack_id, pack_entry_id').eq('campaign_id', campaignId).eq('undone', false).in('pack_id', packIds);
  if (made.error) return null;
  // Under the id it was made with, which may be an older one (`replaces`).
  const had = (made.data ?? []).flatMap((row) => (row.pack_id && row.pack_entry_id ? (placeOf(places, row.pack_id, row.pack_entry_id) ?? []) : []));
  const known = new Set(had.flatMap((p) => [p, ...ancestorsOf(places, p)]));
  return places.map((p) => (p.off ? { ...p, known: known.has(p) } : p));
}
