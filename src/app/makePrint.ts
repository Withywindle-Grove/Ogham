// From a character to its finished pages and the PDF (PRS5 of docs/specs/print-sheets.md): the reads, the words, the
// sheet's empty pages and the drawing, in one call for the Print pop-up (PrintSheet.tsx). It reads only: printing makes
// no event and no line in the log. The order of the steps is the one that src/gallery/print/PrintTrial.tsx proved on an iPad.
import { campaignUnreached } from '../core/campaignCommands.ts';
import { assetPath, fileLinks, largePath } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { filledPages } from '../modules/characters/filledPages.ts';
import { optionSpecOn } from '../modules/library/optionGate.ts';
import type { Paper } from '../modules/library/printedSheet.ts';
import { drawFilledPage, type DrawnPage, letterMeasure, loadPrintedLetters } from './drawFilledPages.ts';
import { pagesPdf } from './pagesPdf.ts';
import { asItsPlayerReads, loadPrintReads, printedCharacter, printedSheetOf, type PrintReads } from './printedCharacter.ts';
import { keepPrintedNotes, printReadsFromDevice } from './printFromDevice.ts';
import { emptyPages } from './sheetPages.ts';
import { campaignChoices } from './weaponSetup.ts';

export type Print =
  | { kind: 'made'; name: string; file: File; pages: { picture: Blob; paper: Paper }[] }
  /** A read got no answer, or was refused (101-7). */
  | { kind: 'not-loaded' }
  /** The pack names pages that it has no pictures of (101-9). */
  | { kind: 'no-pages' }
  /** This device could not draw them (101-10). */
  | { kind: 'not-made' };

/** The PDF's name: the character's, without the signs that a file's name can't have. */
export const pdfName = (name: string): string => `${name.replace(/[\\/:*?"<>|\p{Cc}]/gu, ' ').replace(/\s+/g, ' ').replace(/^[. ]+/, '').trim() || 'Character'}.pdf`;

async function readsFor(db: Db, userId: string, campaignId: string, characterId: string): Promise<PrintReads | null> {
  const reads = await loadPrintReads(db, userId, characterId).catch(() => null);
  if (reads) keepPrintedNotes(userId, reads);
  return reads ?? ((await campaignUnreached(db, campaignId)) ? printReadsFromDevice(db, userId, campaignId, characterId) : null);
}

/**
 * The character's portrait, or null: without one, or when it can't be loaded now, its frame stays empty. Its larger copy
 * first, which a large frame needs to be sharp on paper; an older portrait, or one from a small picture, has none (#2736).
 */
async function portraitOf(db: Db, campaignId: string, assetId: string | null): Promise<ImageBitmap | null> {
  if (!assetId) return null;
  const paths = [largePath(campaignId, assetId), assetPath(campaignId, assetId)];
  const links = await fileLinks(db, paths).catch(() => null);
  for (const path of paths) {
    const address = links?.get(path);
    const answer = address ? await fetch(address).catch(() => null) : null;
    const picture = answer?.ok ? await answer.blob().then((blob) => createImageBitmap(blob)).catch(() => null) : null;
    if (picture) return picture;
  }
  return null;
}

/**
 * The finished pages of a character. `onSheet` hears the sheet's papers as soon as they are known; `signal` stops the
 * work between two steps (the pop-up was closed), and the answer then says nothing.
 */
export async function makePrint(db: Db, userId: string, character: { id: string; campaignId: string }, { signal, onSheet }: { signal: AbortSignal; onSheet: (papers: Paper[]) => void }): Promise<Print> {
  const { id, campaignId } = character;
  const reads = await readsFor(db, userId, campaignId, id);
  if (!reads) return { kind: 'not-loaded' };
  // From here on only what its player reads (prs-4): `reads` can hold the GM's truths.
  const known = asItsPlayerReads(reads);
  const found = printedSheetOf(known.setting);
  if (!found) return { kind: 'no-pages' };
  const { packId, sheet } = found;
  onSheet(sheet.pages.map(({ paper }) => paper));
  const contentRev = known.setting.packs.find((pack) => pack.packId === packId)?.contentRev ?? 0;
  const [empty, portrait, letters] = await Promise.all([
    emptyPages(db, { userId, campaignId, packId, contentRev, sheet }),
    portraitOf(db, campaignId, known.character.portraitAssetId),
    loadPrintedLetters().then(
      () => true,
      () => false,
    ),
  ]);
  try {
    if (empty === 'missing') return { kind: 'no-pages' };
    if (empty === 'not loaded' || !letters) return { kind: 'not-loaded' };
    const choices = campaignChoices(known.setting);
    const drawn: DrawnPage[] = [];
    for (const page of filledPages(sheet, printedCharacter(known), letterMeasure(), (option) => optionSpecOn(option, choices))) {
      if (signal.aborted) return { kind: 'not-made' };
      const picture = page.imageId === null ? null : await createImageBitmap(empty.get(page.imageId)!);
      try {
        drawn.push(await drawFilledPage(page, picture, portrait));
      } finally {
        picture?.close();
      }
    }
    const { name } = known.character;
    return {
      kind: 'made',
      name,
      file: new File([pagesPdf(drawn)], pdfName(name), { type: 'application/pdf' }),
      pages: drawn.map(({ jpeg, paper }) => ({ picture: new Blob([jpeg as BlobPart], { type: 'image/jpeg' }), paper })),
    };
  } catch (problem) {
    console.error('The printed pages could not be made.', problem);
    return { kind: 'not-made' };
  } finally {
    portrait?.close();
  }
}
