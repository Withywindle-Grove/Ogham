// The empty pages of a setting's printed sheet (PRS5 of docs/specs/print-sheets.md; prs-7), from the store or from this
// device. After the first print they stay on the device with the pack's copy, under its rules (packCache.ts). With a
// connection the store is always asked when each page was last saved, so an Update's new page takes the old one's place.
import type { Db } from '../core/supabase.ts';
import { loadSheetPage, loadSheetPageSaves } from '../modules/library/packPictures.ts';
import type { PrintedSheet } from '../modules/library/printedSheet.ts';
import { dropSheetPage, readSheetPages, storeSheetPage } from './packCache.ts';

/** Each page's picture by its image's id. 'missing': the pack names a page that is not in the store (101-9). */
export type EmptyPages = Map<string, Blob> | 'missing' | 'not loaded';

export interface SheetOf {
  userId: string;
  campaignId: string;
  packId: string;
  /** The pack's content stamp that the sheet's boxes were read under. */
  contentRev: number;
  sheet: PrintedSheet;
}

const jpegOf = (bytes: ArrayBuffer) => new Blob([bytes], { type: 'image/jpeg' });

export async function emptyPages(db: Db, { userId, campaignId, packId, contentRev, sheet }: SheetOf): Promise<EmptyPages> {
  const ids = [...new Set(sheet.pages.map(({ imageId }) => imageId))];
  const [kept, saves] = await Promise.all([readSheetPages(userId, campaignId, packId), loadSheetPageSaves(db, packId).catch(() => null)]);
  if (!saves) {
    // No answer: this device's pages, when they are those that these boxes were made for.
    const held = new Map(kept.flatMap((page) => (page.contentRev === contentRev ? [[page.imageId, jpegOf(page.jpeg)] as const] : [])));
    return ids.every((id) => held.has(id)) ? held : 'not loaded';
  }
  for (const page of kept) if (!ids.includes(page.imageId)) void dropSheetPage(page); // an Update took it off the sheet
  if (ids.some((id) => !saves.has(id))) return 'missing';
  const pages = await Promise.all(
    ids.map(async (imageId): Promise<readonly [string, Blob] | null> => {
      const savedAt = saves.get(imageId) ?? '';
      const held = savedAt ? kept.find((page) => page.imageId === imageId && page.savedAt === savedAt) : undefined;
      const picture = held ? jpegOf(held.jpeg) : await loadSheetPage(db, packId, imageId, savedAt).catch(() => null);
      if (!picture) return null;
      // Not waited for: the page is printed whether or not this device keeps it.
      if (held?.contentRev !== contentRev) void picture.arrayBuffer().then((jpeg) => storeSheetPage({ userId, campaignId, packId, imageId, contentRev, savedAt, jpeg }));
      return [imageId, picture];
    }),
  );
  const read = pages.filter((page) => page !== null);
  return read.length === ids.length ? new Map(read) : 'not loaded';
}
