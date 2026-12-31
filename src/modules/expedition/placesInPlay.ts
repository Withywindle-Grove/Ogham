// Which of the attached packs' places are in play (#2078; 07 "Supplements: parts, groups and pick lists"): a place whose
// toolkit or adventure part, or whose option, the campaign has switched off is not there, exactly as any other entry; nor
// is one the pack's newest version left out (#316). The one gate decides it (`bookView`, the setting in play). Each such
// place is marked, never dropped: the lists leave it out (`listedPlaces`, placeTree.ts), while the page of a party that
// stands in it still finds its number, the way up and its rooms. One the campaign has already is marked `known` too, so
// a part switched off later takes no place the party has seen from the lists; the places above it are `known` with it, so
// it keeps its Area.
import type { Db } from '../../core/supabase.ts';
import { allRows } from '../library/allRows.ts';
import { loadCampaignPacks, type CampaignEntry, type CampaignPack } from '../library/campaignPacks.ts';
import { readEntries, rowsOf, type EntryRow, type WholeEntryRow } from '../library/entryRead.ts';
import { readPatches } from '../library/patches.ts';
import { bookView, idsOfEntry } from '../library/settingInPlay.ts';
import { ancestorsOf, placeOf, type PackPlace } from './placeTree.ts';

/** The fields of a location the gate reads (`category`: a patch may match by it), for the read that lists the places. */
export const IN_PLAY_FIELDS = ['part', 'option', 'onlyWithOption', 'category'] as const;

/** What decides which places are in play: the attached packs with the campaign's choices, and every pack's options and patches. */
export interface PlayGate {
  packs: CampaignPack[];
  choices: WholeEntryRow[];
}

/**
 * Read for every attached pack, those with no places too: another pack's option or patch may switch a place. A caller
 * that has the attached packs' ids gives them, so both reads go side by side. By row id, as the setting rules come: where
 * two packs have an option of one id, every read then takes the same one (#2120; which pack should win is #538). Null
 * when a read fails.
 */
export async function loadPlayGate(db: Db, campaignId: string, attached?: readonly string[]): Promise<PlayGate | null> {
  const reading = loadCampaignPacks(db, campaignId);
  const packIds = attached ?? (await reading)?.map((p) => p.packId);
  if (!packIds) return null;
  const [packs, choices] = await Promise.all([reading, readEntries(db, { packIds, kinds: ['option', 'patch'], order: 'id', hidden: true }).then(rowsOf)]);
  return packs && choices ? { packs, choices } : null;
}

const asEntry = (row: EntryRow | WholeEntryRow): CampaignEntry => ({ kind: row.kind, packId: row.packId, packEntryId: row.packEntryId, name: row.name, data: row.data, ...(row.removed ? { removed: true as const } : {}) });

const keyOf = (kind: string, packId: string, entryId: string) => `${kind}\n${packId}\n${entryId}`;
/** The keys of those of the entries that are in play. */
const keysInPlay = (entries: readonly CampaignEntry[], { packs, choices }: PlayGate): ReadonlySet<string> => new Set(bookView(packs, [...choices.map(asEntry), ...entries]).map((e) => keyOf(e.kind, e.packId, e.packEntryId)));

/** The places with those not in play marked `off`; `rows` are the entries they were read from. */
export function markedOff(places: readonly PackPlace[], rows: readonly WholeEntryRow[], gate: PlayGate): PackPlace[] {
  const inPlay = keysInPlay(rows.map(asEntry), gate);
  return places.map((p) => (inPlay.has(keyOf('location', p.packId, p.entryId)) ? p : { ...p, off: true as const }));
}

/**
 * The other entries that tell the gate which entry a patch means, when it takes out an old id of one of `entries` (#2119):
 * an entry that still has the id keeps it, and an id that two entries claim is nobody's (`resolveReplaced`). So every
 * attached pack's entries of that kind. The claim may stand on another pack's copy of an entry in hand alone (#2129): with
 * more than one pack those copies are looked at first, by id. When no patch does that, none of the kind is read and there
 * are none. Null when a read fails.
 */
async function othersByOldId(db: Db, entries: readonly CampaignEntry[], { packs, choices }: PlayGate): Promise<CampaignEntry[] | null> {
  const takenOut = readPatches(choices.filter((c) => !c.removed), []).filter((p) => p.removes);
  const oldIds = (e: CampaignEntry) => (e.removed ? [] : idsOfEntry(e).slice(1));
  const kindsClaimed = (read: readonly CampaignEntry[]) => [...new Set(read.filter((e) => takenOut.some((p) => p.match.kind === e.kind && oldIds(e).some((id) => p.match.ids?.includes(id)))).map((e) => e.kind))];
  let kinds = kindsClaimed(entries);
  const has = new Set(entries.map((e) => `${e.kind}/${e.packEntryId}`));
  const unsure = [...new Set(entries.map((e) => e.kind))].filter((kind) => !kinds.includes(kind) && takenOut.some((p) => p.match.kind === kind && p.match.ids?.some((id) => !has.has(`${kind}/${id}`))));
  if (packs.length > 1 && unsure.length > 0) {
    const entryIds = [...new Set(entries.filter((e) => unsure.includes(e.kind)).map((e) => e.packEntryId))];
    const copies = rowsOf(await readEntries(db, { packIds: packs.map((p) => p.packId), kinds: unsure, entryIds, removed: false, fields: ['replaces'], hidden: true }));
    if (!copies) return null;
    kinds = [...kinds, ...kindsClaimed(copies.map(asEntry))];
  }
  if (kinds.length === 0) return [];
  const rows = rowsOf(await readEntries(db, { packIds: packs.map((p) => p.packId), kinds, removed: false, fields: ['replaces', ...IN_PLAY_FIELDS], order: 'id', hidden: true }));
  const inHand = new Set(entries.map((e) => keyOf(e.kind, e.packId, e.packEntryId)));
  return rows && rows.map(asEntry).filter((e) => !inHand.has(keyOf(e.kind, e.packId, e.packEntryId)));
}

/**
 * The ways from a place that the GM is offered (#2086): each that is in play and leads to a place in play. To a place
 * the campaign has already (`has`), a way stays though a part is off, unless its own option is off; and a party that
 * stands in a place that is off keeps all its ways. `rows`: the place itself, the far ends and the routes, all of the
 * place's pack. What the campaign switched on is read only where one of them names a part or an option, so Move on asks
 * for nothing more in any other pack; a patch that takes out an entry that names neither is not seen here. Null when
 * a read fails. `kept`: a route that stays whatever is off, because the players have it already.
 */
export async function waysInPlay<T extends { route: { id: string }; farEnd: string }>(db: Db, campaignId: string, ways: readonly T[], here: { packId: string; entryId: string }, rows: readonly (EntryRow | WholeEntryRow)[], has: (entryId: string) => boolean, kept: (routeId: string) => boolean): Promise<T[] | null> {
  const ids = new Set([here.entryId, ...ways.flatMap((w) => [w.farEnd, w.route.id])]);
  const gated = rows.filter((r) => ids.has(r.packEntryId) && (r.removed || r.data.part || r.data.option || r.data.onlyWithOption));
  if (gated.length === 0) return [...ways];
  const gate = gated.every((r) => r.removed) ? { packs: [], choices: [] } : await loadPlayGate(db, campaignId);
  if (!gate) return null;
  const entries = gated.map(asEntry);
  const others = await othersByOldId(db, entries, gate);
  if (!others) return null;
  const offOf = (read: readonly CampaignEntry[]) => {
    const inPlay = keysInPlay([...read, ...others], gate);
    const off = new Set(read.map((r) => keyOf(r.kind, r.packId, r.packEntryId)).filter((key) => !inPlay.has(key)));
    return (kind: 'location' | 'route', id: string) => off.has(keyOf(kind, here.packId, id));
  };
  const isOff = offOf(entries);
  // Off whatever its part: by its own option, or taken out of the pack.
  const isGone = offOf(entries.map((e) => ({ ...e, data: { ...e.data, part: undefined } })));
  if (isOff('location', here.entryId)) return [...ways];
  return ways.filter(({ route, farEnd }) => kept(route.id) || (has(farEnd) ? !isGone('route', route.id) : !isOff('route', route.id) && !isOff('location', farEnd)));
}

/**
 * The places with those the campaign has marked `known`, read afresh each time the list is asked for: a party in a
 * dungeon that is off goes on to its next room. The list itself when none is off; null when the read fails.
 */
export async function markedKnown(db: Db, campaignId: string, places: PackPlace[]): Promise<PackPlace[] | null> {
  const packIds = [...new Set(places.flatMap((p) => (p.off ? [p.packId] : [])))];
  if (packIds.length === 0) return places;
  const made = await allRows((from, to) => db.from('places').select('pack_id, pack_entry_id').eq('campaign_id', campaignId).eq('undone', false).in('pack_id', packIds).order('id').range(from, to));
  if (!made) return null;
  // Under the id it was made with, which may be an older one (`replaces`).
  const had = made.flatMap((row) => (row.pack_id && row.pack_entry_id ? (placeOf(places, row.pack_id, row.pack_entry_id) ?? []) : []));
  const known = new Set(had.flatMap((p) => [p, ...ancestorsOf(places, p)]));
  return places.map((p) => (p.off ? { ...p, known: known.has(p) } : p));
}
