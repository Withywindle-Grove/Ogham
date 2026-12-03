// The places part of an Update's preview (spec update-at-scale D4, ticket #384; frames 58-4 and 58-5 of december/58,
// approved 2026-12-02; A-I2, ⚑ D-1 and D-2 ruled A). What the Update does to the places the GM's campaigns made from
// the pack is `placesRefreshed`'s (#381); this file reads those places as stored and gives the preview its lines: the
// places that take the book's new words (with their campaigns), each place that keeps the GM's words with Compare, and
// each campaign using the pack whose GM is someone else, named and left (story 25).
import type { Db } from '../../core/supabase.ts';
import { allRows } from '../library/allRows.ts';
import type { PackEntry } from '../library/packFile.ts';
import { comparePlace, type ComparePart } from './placeCompare.ts';
import { placesRefreshed, type StoredPackPlace } from './placeRefresh.ts';
import { NOTE_HEADINGS, type PieceKind, type PlaceNotes } from './placePlay.ts';

/** A stored place made from the pack, with its campaign. */
export interface CampaignPackPlace extends StoredPackPlace {
  campaignName: string;
}

/** A campaign using the pack whose GM is someone else: named, its places left as they are. */
export interface OtherGmCampaign {
  campaignName: string;
  /** The GM's name, where the reader may see it; null: not known. */
  gmName: string | null;
}

/** A place that keeps the GM's words, for its row and its Compare. */
export interface KeptPlaceLine {
  placeId: string;
  name: string;
  campaignName: string;
  /** Parts players saw that keep their words (p58-10); 0 for a place the GM edited. */
  shownKept: number;
  compare: ComparePart[];
}

/** The preview's places: none of the three lists drawn means no Places section (58's Empty state). */
export interface UpdatePlaces {
  /** The places that take the book's new words whole, by name and campaign, A to Z. */
  refreshed: { placeId: string; name: string; campaignName: string }[];
  /** Their campaigns, each once, in the places' order. */
  refreshedIn: string[];
  kept: KeptPlaceLine[];
  others: OtherGmCampaign[];
}

/** The preview's places from the stored places, the pack's entries before and after, and the other GMs' campaigns. */
export function updatePlaces(places: readonly CampaignPackPlace[], before: readonly PackEntry[], after: readonly PackEntry[], others: readonly OtherGmCampaign[]): UpdatePlaces {
  const summary = placesRefreshed(places, before, after);
  const byId = new Map(places.map((p) => [p.id, p]));
  const keptIds = new Set(summary.kept.map((k) => k.placeId));
  const refreshed = summary.refreshes
    .filter((r) => !keptIds.has(r.placeId))
    .map((r) => byId.get(r.placeId)!)
    .map((p) => ({ placeId: p.id, name: p.name, campaignName: p.campaignName }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.campaignName.localeCompare(b.campaignName));
  const kept = summary.kept.map((k) => {
    const place = byId.get(k.placeId)!;
    return { placeId: k.placeId, name: k.name, campaignName: place.campaignName, shownKept: k.shownKept, compare: comparePlace(place, k.entry) };
  });
  return { refreshed, refreshedIn: [...new Set(refreshed.map((r) => r.campaignName))], kept, others: [...others] };
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const KINDS: readonly PieceKind[] = ['description', 'exit', 'person', 'clue', 'treasure', 'hazard', 'other'];

/**
 * The places made from the pack in the campaigns using it where the reader is the GM (the GM's alone to read), with
 * their notes, their pieces in order and whether any group has been shown each piece (a show row, shown or hidden
 * since, means players saw its words); and the campaigns using the pack the reader is not the GM of. Null if any part
 * couldn't be read.
 */
export async function loadUpdatePlaces(db: Db, packId: string, userId: string, campaigns: readonly { id: string; name: string }[]): Promise<{ places: CampaignPackPlace[]; others: OtherGmCampaign[] } | null> {
  if (campaigns.length === 0) return { places: [], others: [] };
  const gms = await db.from('members').select('campaign_id, user_id, profiles!members_user_id_fkey(display_name)').in('campaign_id', campaigns.map((c) => c.id)).eq('base_role', 'gm');
  if (gms.error) return null;
  const mine = new Set(gms.data.filter((g) => g.user_id === userId).map((g) => g.campaign_id));
  const others = campaigns
    .filter((c) => !mine.has(c.id))
    .map((c) => {
      const gm = gms.data.find((g) => g.campaign_id === c.id);
      const name = text((gm?.profiles as { display_name?: unknown } | null | undefined)?.display_name).trim();
      return { campaignName: c.name, gmName: name || null };
    });
  const ids = campaigns.filter((c) => mine.has(c.id)).map((c) => c.id);
  if (ids.length === 0) return { places: [], others };
  // Read by campaign, a page at a time (a campaign may hold more than a request's rows, and a list of ids too long for one).
  const [rows, notes, pieces, shows, townShows] = await Promise.all([
    allRows((from, to) => db.from('places').select('id, campaign_id, name, players_name, pack_id, pack_entry_id').in('campaign_id', ids).eq('pack_id', packId).eq('undone', false).order('id').range(from, to)),
    allRows((from, to) => db.from('place_notes').select('id, campaign_id, traps, puzzles, encounters, treasure, doors').in('campaign_id', ids).order('id').range(from, to)),
    allRows((from, to) => db.from('place_pieces').select('id, place_id, kind, body, lead, position, gm_value, gm_trigger, gm_stat_line, created_at').in('campaign_id', ids).eq('undone', false).order('id').range(from, to)),
    allRows((from, to) => db.from('piece_shows').select('id, piece_id').in('campaign_id', ids).eq('undone', false).order('id').range(from, to)),
    allRows((from, to) => db.from('town_piece_shows').select('id, piece_id').in('campaign_id', ids).eq('undone', false).order('id').range(from, to)),
  ]);
  if (!rows || !notes || !pieces || !shows || !townShows) return null;
  const seen = new Set([...shows, ...townShows].map((s) => String(s.piece_id)));
  const inOrder = pieces.filter((p) => p.kind !== 'picture').sort((a, b) => Number(a.position) - Number(b.position) || String(a.created_at).localeCompare(String(b.created_at)));
  const notesOf = new Map(notes.map((n) => [String(n.id), n as Record<string, unknown>]));
  const campaignName = new Map(campaigns.map((c) => [c.id, c.name]));
  return {
    others,
    places: rows.map((r) => {
      const n = notesOf.get(String(r.id)) ?? {};
      return {
        id: String(r.id),
        campaignName: campaignName.get(String(r.campaign_id)) ?? 'A campaign',
        name: text(r.name),
        playersName: text(r.players_name),
        notes: Object.fromEntries(NOTE_HEADINGS.map((h) => [h, text(n[h])])) as PlaceNotes,
        pack: { packId: String(r.pack_id), entryId: String(r.pack_entry_id) },
        pieces: inOrder
          .filter((p) => p.place_id === r.id)
          .map((p) => ({
            id: String(p.id),
            kind: KINDS.includes(p.kind as PieceKind) ? (p.kind as PieceKind) : 'other',
            text: text(p.body),
            ...(text(p.lead) ? { lead: text(p.lead) } : {}),
            gm: { value: text(p.gm_value), trigger: text(p.gm_trigger), statLine: text(p.gm_stat_line) },
            shown: seen.has(String(p.id)),
          })),
      };
    }),
  };
}
