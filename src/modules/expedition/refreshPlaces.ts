// The places an Update refreshes, read and written out for the Update's own request (spec update-at-scale, D2, ticket
// #382). `placesRefreshed` decides (T-4); the database writes them inside `import_pack` (`meta.places`), so a failed
// Update writes nothing, and checks for itself that each place is the updating GM's and the pack's, and that a piece
// players have been shown keeps its words (supabase/migrations/…_update_at_scale_382_refresh_places.sql).
// `loadMadePlaces` is the one read of those places: the Update's preview reads them here too (review of #476).
import type { Json } from '../../core/database.types.ts';
import type { Db } from '../../core/supabase.ts';
import { allRows } from '../library/allRows.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';
import type { PackEntry } from '../library/packFile.ts';
import { addPiece, asKind, removePiece } from './placePlay.ts';
import { placesRefreshed, type StoredPackPiece, type StoredPackPlace } from './placeRefresh.ts';

/** A place made from a pack as stored, with its campaign and the versions its refresh is written over (one changed since is refused). */
export interface MadePlace extends StoredPackPlace {
  campaignId: string;
  campaignName: string;
  version: number;
  notesVersion: number;
  pieces: (StoredPackPiece & { version: number })[];
  removed: (StoredPackPiece & { version: number })[];
  /** The GM's pictures among the pieces, in order: each one's position, and how many pieces come before it. */
  pictures: { position: number; after: number }[];
}

/** The places an Update reaches, and the pack's places as the library holds them now (the version they were made from). */
export interface PackPlaces {
  places: MadePlace[];
  /** The pack's places in the library, those an earlier version removed and the library kept included (B-1 A). */
  before: PackEntry[];
}

/**
 * The one read of the places an Update reaches, for its preview and for the Update itself (review of #476): the places
 * made from the pack in the campaigns using it where this person is the GM and that are not retired, as
 * `private.refresh_places` reaches them; and the pack's places as stored. A piece counts as shown once any group has
 * been shown it, at the place or from its town, hidden again or not. A piece the GM took off since is read
 * apart (`removed`), and one the GM wrote is marked (`byGm`), both by the log's lines: the row alone doesn't tell the GM's
 * hand from an Update's or its Undo's (#2423). Null if any part couldn't be read.
 */
export async function loadMadePlaces(db: Db, packId: string, userId: string): Promise<PackPlaces | null> {
  const [links, gmOf, stored] = await Promise.all([
    db.from('campaign_packs').select('campaign_id, campaigns(name, retired_at)').eq('pack_id', packId),
    db.from('members').select('campaign_id').eq('user_id', userId).eq('base_role', 'gm'),
    readEntries(db, { packIds: [packId], kinds: ['location'], order: 'id', hidden: true }).then(rowsOf),
  ]);
  if (links.error || gmOf.error || !stored) return null;
  const before = stored.map((e): PackEntry => ({ kind: 'location', packEntryId: e.packEntryId, name: e.name, data: e.data }));
  const mine = new Set(gmOf.data.map((m) => m.campaign_id));
  const reached = links.data.filter((l) => mine.has(l.campaign_id) && !l.campaigns?.retired_at);
  const campaignName = new Map(reached.map((l) => [l.campaign_id, l.campaigns?.name ?? 'A campaign']));
  const campaigns = [...campaignName.keys()];
  if (campaigns.length === 0) return { places: [], before };
  // By campaign, not by place: a list of every place's id may be too long for one request.
  const [places, notes, pieces, shows, townShows, byHand] = await Promise.all([
    allRows((from, to) =>
      db.from('places').select('id, campaign_id, name, players_name, pack_entry_id, version').in('campaign_id', campaigns).eq('pack_id', packId).eq('undone', false).order('id').range(from, to),
    ),
    allRows((from, to) => db.from('place_notes').select('id, traps, puzzles, encounters, treasure, doors, version').in('campaign_id', campaigns).order('id').range(from, to)),
    allRows((from, to) =>
      db
        .from('place_pieces')
        .select('id, place_id, kind, body, lead, position, gm_value, gm_trigger, gm_stat_line, version, undone')
        .in('campaign_id', campaigns)
        .order('position')
        .order('created_at')
        .order('id')
        .range(from, to),
    ),
    allRows((from, to) => db.from('piece_shows').select('id, piece_id').in('campaign_id', campaigns).eq('undone', false).order('id').range(from, to)),
    allRows((from, to) => db.from('town_piece_shows').select('id, piece_id').in('campaign_id', campaigns).eq('undone', false).order('id').range(from, to)),
    allRows((from, to) =>
      db.from('events').select('id, type, target_id').in('campaign_id', campaigns).in('type', [addPiece.name, removePiece.name]).eq('target_table', 'place_pieces').order('id').range(from, to),
    ),
  ]);
  if (!places || !notes || !pieces || !shows || !townShows || !byHand) return null;
  const shown = new Set([...shows, ...townShows].map((s) => s.piece_id));
  const by = (command: string) => new Set(byHand.filter((e) => e.type === command).map((e) => e.target_id));
  const added = by(addPiece.name);
  const takenOff = by(removePiece.name);
  const notesOf = new Map(notes.map((n) => [n.id, n]));
  const piecesOf = new Map<string, Pick<MadePlace, 'pieces' | 'removed' | 'pictures'>>();
  for (const p of pieces) {
    const of = piecesOf.get(p.place_id) ?? { pieces: [], removed: [], pictures: [] };
    piecesOf.set(p.place_id, of);
    // A picture is the GM's own, never the pack's words: only where it stands counts.
    if (p.kind === 'picture') {
      if (!p.undone) of.pictures.push({ position: p.position, after: of.pieces.length });
      continue;
    }
    // Taken off by an Update or its Undo, or the GM's own line: nothing of the book's that the GM removed.
    if (p.undone && (!takenOff.has(p.id) || added.has(p.id))) continue;
    (p.undone ? of.removed : of.pieces).push({
      id: p.id,
      kind: asKind(p.kind),
      text: p.body,
      ...(p.lead ? { lead: p.lead } : {}),
      gm: { value: p.gm_value, trigger: p.gm_trigger, statLine: p.gm_stat_line },
      shown: shown.has(p.id),
      ...(added.has(p.id) ? { byGm: true } : {}),
      version: p.version,
    });
  }
  return {
    before,
    places: places.flatMap((p) => {
      const n = notesOf.get(p.id);
      if (!n || !p.pack_entry_id) return [];
      return [
        {
          id: p.id,
          campaignId: p.campaign_id,
          campaignName: campaignName.get(p.campaign_id) ?? 'A campaign',
          name: p.name,
          playersName: p.players_name,
          notes: { traps: n.traps, puzzles: n.puzzles, encounters: n.encounters, treasure: n.treasure, doors: n.doors },
          ...(piecesOf.get(p.id) ?? { pieces: [], removed: [], pictures: [] }),
          pack: { packId, entryId: p.pack_entry_id },
          version: p.version,
          notesVersion: n.version,
          notesAsMade: n.version === 1,
        },
      ];
    }),
  };
}

/**
 * The positions of a place's pieces after a refresh, around the GM's pictures, which the refresh never moves (review of
 * #476, nit 4): each picture stays after as many pieces as it stood after (after all of them, if there are fewer now),
 * and the pieces before it, between two pictures or after the last take the numbers beside it, so none ties with a
 * picture. Pure. Where two pictures have too few numbers between them for the pieces there now, those pieces run on
 * past the later picture: only a database change that moves pictures could keep that order.
 */
export function positionsAround(count: number, pictures: readonly { position: number; after: number }[]): number[] {
  const at = pictures.map((p) => ({ position: p.position, after: Math.min(p.after, count) }));
  return Array.from({ length: count }, (_, i) => {
    const last = at.filter((p) => p.after <= i).at(-1);
    if (last) return last.position + 1 + (i - last.after);
    const first = at[0];
    return first ? first.position - first.after + i : i;
  });
}

/**
 * The refreshes an Update to these entries writes (`import_pack`'s `meta.places`): each place's new words, and each of
 * its pieces to rewrite, add (no id) or take off (`drop`). Null if the places or the entries couldn't be read.
 */
export async function refreshesOf(db: Db, userId: string, packId: string, incoming: readonly PackEntry[]): Promise<Json[] | null> {
  const loaded = await loadMadePlaces(db, packId, userId);
  if (!loaded) return null;
  const refreshOf = new Map(placesRefreshed(loaded.places, loaded.before, incoming).refreshes.map((r) => [r.placeId, r.refresh]));
  return loaded.places.flatMap((place) => {
    const refresh = refreshOf.get(place.id);
    if (!refresh) return [];
    const kept = new Set(refresh.pieces.map((p) => p.id));
    const positions = positionsAround(refresh.pieces.length, place.pictures);
    // A piece the refresh rewrites is one of this place's stored pieces (placeRefresh pairs only those); a version not
    // found would go as null, which the database refuses as changed since.
    const versionOf = (id: string) => place.pieces.find((p) => p.id === id)?.version ?? null;
    return [
      {
        id: place.id,
        version: place.version,
        notes_version: place.notesVersion,
        name: refresh.name,
        players_name: refresh.playersName,
        notes: { ...refresh.notes },
        pieces: [
          ...refresh.pieces.map(({ id, piece }, i) => ({ ...piece, id, version: id ? versionOf(id) : null, position: positions[i] ?? i })),
          ...place.pieces.filter((p) => !kept.has(p.id)).map((p) => ({ id: p.id, version: p.version, drop: true })),
        ],
      },
    ];
  });
}
