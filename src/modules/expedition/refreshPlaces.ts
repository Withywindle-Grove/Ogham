// The places an Update refreshes, read and written out for the Update's own request (spec update-at-scale, D2, ticket
// #382). `placesRefreshed` decides (T-4); the database writes them inside `import_pack` (`meta.places`), so a failed
// Update writes nothing, and checks for itself that each place is the updating GM's and the pack's, and that a piece
// players have been shown keeps its words (supabase/migrations/…_update_at_scale_382_refresh_places.sql).
import type { Json } from '../../core/database.types.ts';
import type { Db } from '../../core/supabase.ts';
import { allRows } from '../library/allRows.ts';
import type { PackEntry } from '../library/packFile.ts';
import type { PackPieceKind } from './placeFromPack.ts';
import { placesRefreshed, type StoredPackPiece, type StoredPackPlace } from './placeRefresh.ts';

/** A place made from a pack as stored, with the versions its refresh is written over (one changed since is refused). */
export interface MadePlace extends StoredPackPlace {
  version: number;
  notesVersion: number;
  pieces: (StoredPackPiece & { version: number })[];
}

/**
 * The places made from a pack in the campaigns this person is the GM of (the database sends no one else's). A piece
 * counts as shown once any group has been shown it, at the place or from its town, hidden again or not. Null if any
 * part couldn't be read.
 */
export async function loadMadePlaces(db: Db, packId: string): Promise<MadePlace[] | null> {
  const places = await allRows((from, to) =>
    db.from('places').select('id, campaign_id, name, players_name, pack_entry_id, version').eq('pack_id', packId).eq('undone', false).order('id').range(from, to),
  );
  if (!places) return null;
  if (places.length === 0) return [];
  // By campaign, not by place: a list of every place's id may be too long for one request.
  const campaigns = [...new Set(places.map((p) => p.campaign_id))];
  const [notes, pieces, shows, townShows] = await Promise.all([
    allRows((from, to) => db.from('place_notes').select('id, traps, puzzles, encounters, treasure, doors, version').in('campaign_id', campaigns).order('id').range(from, to)),
    allRows((from, to) =>
      db
        .from('place_pieces')
        .select('id, place_id, kind, body, lead, gm_value, gm_trigger, gm_stat_line, version')
        .in('campaign_id', campaigns)
        .eq('undone', false)
        .order('position')
        .order('created_at')
        .order('id')
        .range(from, to),
    ),
    allRows((from, to) => db.from('piece_shows').select('id, piece_id').in('campaign_id', campaigns).eq('undone', false).order('id').range(from, to)),
    allRows((from, to) => db.from('town_piece_shows').select('id, piece_id').in('campaign_id', campaigns).eq('undone', false).order('id').range(from, to)),
  ]);
  if (!notes || !pieces || !shows || !townShows) return null;
  const shown = new Set([...shows, ...townShows].map((s) => s.piece_id));
  const notesOf = new Map(notes.map((n) => [n.id, n]));
  const piecesOf = new Map<string, MadePlace['pieces']>();
  for (const p of pieces) {
    if (p.kind === 'picture') continue; // the GM's own, never the pack's words
    const piece = {
      id: p.id,
      kind: p.kind as PackPieceKind,
      text: p.body,
      ...(p.lead ? { lead: p.lead } : {}),
      gm: { value: p.gm_value, trigger: p.gm_trigger, statLine: p.gm_stat_line },
      shown: shown.has(p.id),
      version: p.version,
    };
    piecesOf.set(p.place_id, [...(piecesOf.get(p.place_id) ?? []), piece]);
  }
  return places.flatMap((p) => {
    const n = notesOf.get(p.id);
    if (!n || !p.pack_entry_id) return [];
    return [
      {
        id: p.id,
        name: p.name,
        playersName: p.players_name,
        notes: { traps: n.traps, puzzles: n.puzzles, encounters: n.encounters, treasure: n.treasure, doors: n.doors },
        pieces: piecesOf.get(p.id) ?? [],
        pack: { packId, entryId: p.pack_entry_id },
        version: p.version,
        notesVersion: n.version,
      },
    ];
  });
}

/**
 * The refreshes an Update to these entries writes (`import_pack`'s `meta.places`): each place's new words, and each of
 * its pieces to rewrite, add (no id) or take off (`drop`). Null if the places or the entries couldn't be read.
 */
export async function refreshesOf(db: Db, packId: string, incoming: readonly PackEntry[]): Promise<Json[] | null> {
  const places = await loadMadePlaces(db, packId);
  if (!places || places.length === 0) return places && [];
  // The version the places were made from, the entries kept, marked removed, included (B-1 A).
  const stored = await allRows((from, to) =>
    db.from('library_entries').select('id, pack_entry_id, name, data').eq('pack_id', packId).eq('kind', 'location').order('id').range(from, to),
  );
  if (!stored) return null;
  const before = stored.map((e): PackEntry => ({ kind: 'location', packEntryId: e.pack_entry_id, name: e.name, data: (e.data ?? {}) as Record<string, unknown> }));
  const placeOf = new Map(places.map((p) => [p.id, p]));
  return placesRefreshed(places, before, incoming).refreshes.map(({ placeId, refresh }) => {
    const place = placeOf.get(placeId)!;
    const versions = new Map(place.pieces.map((p) => [p.id, p.version]));
    const kept = new Set(refresh.pieces.map((p) => p.id));
    return {
      id: placeId,
      version: place.version,
      notes_version: place.notesVersion,
      name: refresh.name,
      players_name: refresh.playersName,
      notes: { ...refresh.notes },
      pieces: [
        ...refresh.pieces.map(({ id, piece }, position) => ({ ...piece, id, version: id ? versions.get(id)! : null, position })),
        ...place.pieces.filter((p) => !kept.has(p.id)).map((p) => ({ id: p.id, version: p.version, drop: true })),
      ],
    };
  });
}
