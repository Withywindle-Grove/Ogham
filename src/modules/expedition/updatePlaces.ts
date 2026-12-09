// The places part of an Update's preview (spec update-at-scale D4, ticket #384; frames 58-4 and 58-5 of december/58,
// approved 2026-12-02; A-I2, ⚑ D-1 and D-2 ruled A). What the Update does to the places the GM's campaigns made from
// the pack is `placesRefreshed`'s (#381); the places are read as the Update reads them (`loadMadePlaces`, #382), and
// this file gives the preview its lines: the places that take the book's new words (with their campaigns), each place
// that keeps the GM's words with Compare, and each campaign using the pack whose GM is someone else, named and left
// (story 25).
import type { Db } from '../../core/supabase.ts';
import type { PackEntry } from '../library/packFile.ts';
import { comparePlace, type ComparePart } from './placeCompare.ts';
import { placesRefreshed, type StoredPackPlace } from './placeRefresh.ts';

/** A stored place made from the pack, with its campaign. */
export interface CampaignPackPlace extends StoredPackPlace {
  campaignName: string;
}

/** A campaign using the pack whose GM is someone else: named, its places left as they are. */
export interface OtherGmCampaign {
  campaignId: string;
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
  /** Compare's parts, worked out when Compare opens: the preview lists every kept place, and few are opened (#568, 5). */
  compare: () => ComparePart[];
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
  const keptOf = new Map(summary.kept.map((k) => [k.placeId, k]));
  const refreshing = new Set(summary.refreshes.map((r) => r.placeId));
  // Walked over the places themselves, so each line has its place: no lookup that could miss.
  const refreshed = places
    .filter((p) => refreshing.has(p.id) && !keptOf.has(p.id))
    .map((p) => ({ placeId: p.id, name: p.name, campaignName: p.campaignName }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.campaignName.localeCompare(b.campaignName));
  const keptPlaces = new Map(places.filter((p) => keptOf.has(p.id)).map((p) => [p.id, p]));
  const kept = summary.kept.flatMap((k) => {
    const place = keptPlaces.get(k.placeId);
    return place ? [{ placeId: k.placeId, name: k.name, campaignName: place.campaignName, shownKept: k.shownKept, compare: () => comparePlace(place, k.entry) }] : [];
  });
  return { refreshed, refreshedIn: [...new Set(refreshed.map((r) => r.campaignName))], kept, others: [...others] };
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** The campaigns using the pack the reader is not the GM of, each with its GM's name where the reader may see it. Null if they couldn't be read. */
export async function loadOtherGmCampaigns(db: Db, userId: string, campaigns: readonly { id: string; name: string }[]): Promise<OtherGmCampaign[] | null> {
  if (campaigns.length === 0) return [];
  const gms = await db.from('members').select('campaign_id, user_id, profiles!members_user_id_fkey(display_name)').in('campaign_id', campaigns.map((c) => c.id)).eq('base_role', 'gm');
  if (gms.error) return null;
  const mine = new Set(gms.data.filter((g) => g.user_id === userId).map((g) => g.campaign_id));
  return campaigns
    .filter((c) => !mine.has(c.id))
    .map((c) => {
      const gm = gms.data.find((g) => g.campaign_id === c.id);
      const name = text((gm?.profiles as { display_name?: unknown } | null | undefined)?.display_name).trim();
      return { campaignId: c.id, campaignName: c.name, gmName: name || null };
    });
}
