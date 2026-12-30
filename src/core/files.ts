// Private campaign files (portraits, sigils, later handouts): where they live, removing one, and showing them
// through short-lived signed links. The storage rules decide who may get a link; links are cached for a while
// so lists don't re-ask for each picture.
import type { Db } from './supabase.ts';

export const FILES_BUCKET = 'campaign-files';

/** A pack's pictures, kept with the pack in the GM's library (B14, p2p-27): <pack id>/<map id>. Its owner's to write;
 *  read by its owner and by the GM of a campaign that uses the pack; never a player's (hard rule 5). */
export const PACK_FILES_BUCKET = 'pack-files';
export const packPicturePath = (packId: string, mapId: string) => `${packId}/${mapId}`;
/** The name a printed sheet's page is kept under, beside its pack's other pictures (PRS2 of spec print-sheets). No pack
 *  id holds a "!", so no map or art picture can take such a name: players may read by it (PRS3; hard rule 5). */
export const sheetPictureName = (imageId: string) => `sheet!${imageId}`;
/** A pack picture's path taken apart again: its folder (the pack id) and its name (the map id). */
export const splitPackPicturePath = (path: string): { folder: string; name: string } => {
  const [folder = '', name = ''] = path.split('/');
  return { folder, name };
};

/** Whether a storage write was refused by the bucket's access rules (Storage answers 403, "…row-level security…"),
 *  rather than lost on the way: the first is "not allowed", the second "try again". */
export function storageRefused(error: { message?: string; statusCode?: string | number; status?: number } | null): boolean {
  if (!error) return false;
  return String(error.statusCode ?? '') === '403' || error.status === 403 || /row-level security/i.test(error.message ?? '');
}

/** Whether a storage write was refused for the file's type, which its bucket doesn't take (Storage answers 415). Trying
 *  the same file again never helps, so the person reads `typeRefusedWords`, never "check your connection". */
export function typeRefused(error: { message?: string; statusCode?: string | number } | null): boolean {
  if (!error) return false;
  return String(error.statusCode ?? '') === '415' || /mime type/i.test(error.message ?? '');
}
/** What happened and what to do, when a bucket refused a picture for its type (#454): `sent` for a message's, `saved`
 *  for one kept (a pack's map). */
export const typeRefusedWords = (done: 'sent' | 'saved') => `That type of picture can't be ${done}. Try a JPEG or PNG.`;
/** Whether a storage write was refused because the file is over its bucket's limit (Storage answers 413, or a 400 with
 *  these words). Trying the same file again never helps (#2015). */
export function sizeRefused(error: { message?: string; statusCode?: string | number; status?: number } | null): boolean {
  if (!error) return false;
  return String(error.statusCode ?? '') === '413' || error.status === 413 || /maximum allowed size/i.test(error.message ?? '');
}
/** What happened and what to do, for a pack's picture over the `pack-files` bucket's 10 MB. */
export const PACK_PICTURE_TOO_LARGE = "That picture is too large to save. Choose one under 10 MB.";
/** A picture this device can't open, so it can't be made ready. */
export const UNREADABLE_PICTURE = "Couldn't read that picture. Try a JPEG or PNG.";

/** The database works out each file's place: <campaign id>/<asset id>. */
export const assetPath = (campaignId: string, assetId: string) => `${campaignId}/${assetId}`;

/** A portrait's larger copy, beside its file: the storage rules treat it as the asset's own (private.can_read_file). */
export const largePath = (campaignId: string, assetId: string) => `${assetPath(campaignId, assetId)}-large`;

/**
 * Removes a picture's file, a portrait's larger copy with it, and its asset row. Best effort: returns false if
 * either was refused (for example a portrait the GM uploaded, which only the GM can remove).
 */
export async function removeAssetFile(db: Db, campaignId: string, assetId: string): Promise<boolean> {
  const file = await db.storage.from(FILES_BUCKET).remove([assetPath(campaignId, assetId), largePath(campaignId, assetId)]);
  const row = await db.from('assets').delete().eq('id', assetId).select('id');
  return !file.error && !row.error && (row.data?.length ?? 0) === 1;
}
const LINK_SECONDS = 60 * 60;
// Reuse a link until 10 minutes before it would stop working.
const REUSE_MS = (LINK_SECONDS - 10 * 60) * 1000;

const cache = new Map<string, { url: string; until: number }>();
/** Counts the times all links were forgotten, so an answer asked for before one is not kept after it. */
let forgotten = 0;

/** Forget cached links (after a picture changes, when the signed-in person changes, or between tests). */
export function forgetFileLinks(path?: string): void {
  if (path) {
    cache.delete(path);
    return;
  }
  forgotten += 1;
  cache.clear();
}

/**
 * Signed links for these file paths (<campaign id>/<asset id>); paths the person can't see are left out. `bucket`
 * picks another private bucket with the same shape of path (a message's picture, M5b g4).
 */
export async function fileLinks(db: Db, paths: string[], now = Date.now(), bucket = FILES_BUCKET): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  const missing: string[] = [];
  const key = (path: string) => (bucket === FILES_BUCKET ? path : `${bucket}:${path}`);
  for (const path of new Set(paths)) {
    const hit = cache.get(key(path));
    if (hit && hit.until > now) links.set(path, hit.url);
    else missing.push(path);
  }
  if (missing.length > 0) {
    const asked = forgotten;
    const { data } = await db.storage.from(bucket).createSignedUrls(missing, LINK_SECONDS);
    for (const item of data ?? []) {
      if (item.path && item.signedUrl && !item.error) {
        links.set(item.path, item.signedUrl);
        if (asked === forgotten) cache.set(key(item.path), { url: item.signedUrl, until: now + REUSE_MS });
      }
    }
  }
  return links;
}
