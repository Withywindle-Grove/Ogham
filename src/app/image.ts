// Shrinking a chosen photo on the device before upload, with the browser's own tools (no library).
// A portrait's circle is small, so 512 pixels on the longest side is plenty and keeps lists quick; the Portrait pop-up has
// a larger copy of its own.
import { UNREADABLE_PICTURE } from '../core/files.ts';

export const PORTRAIT_SIZE = 512;
/** The larger copy, for the Portrait pop-up: sharp across a tablet's screen (Francis, 29 Dec 2026). */
export const PORTRAIT_LARGE_SIZE = 1600;
/** The largest picture the app accepts from a device; one that fits as it is (a map) is sent at up to this size, so
 *  the `campaign-files` bucket takes up to this much and no more (audit 2026-12-02, finding 2). */
export const MAX_INPUT_BYTES = 25 * 1024 * 1024;

/** The width and height that fit within `max` on the longest side, never enlarging. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export class PhotoError extends Error {}

/** How a picture is made smaller: the type it's sent as, and whether one that already fits is sent untouched. */
export interface ShrinkOptions {
  /** PNG keeps a picture's lines and see-through parts exactly; JPEG (the default) keeps photos small. */
  as?: 'image/jpeg' | 'image/png';
  /** A picture already within `max` that a browser shows as it is (JPEG, PNG, WebP, GIF) is sent as it came. */
  keepWhenFits?: boolean;
  /** When the browser's picture reader can't open the file (an SVG, a HEIC outside Safari), open it as a page shows a
   *  picture, through an `<img>`, which runs no script (#454). */
  throughImg?: boolean;
  /** Drawn on white, so a see-through part doesn't turn black in a JPEG. */
  onWhite?: boolean;
}

/** The types every browser shows as they are, so a picture of one that fits needn't be redrawn. The buckets take these
 *  four only (#426, #441, #454). */
export const SHOWN_AS_IS = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/** A JPEG (or `options.as`) no larger than `max` pixels on its longest side. Throws PhotoError with a plain message. */
export async function shrinkImage(file: Blob, max = PORTRAIT_SIZE, options: ShrinkOptions = {}): Promise<Blob> {
  refuseUnfit(file);
  const picture = await openPicture(file, options.throughImg ?? false);
  try {
    const size = fitWithin(picture.width, picture.height, max);
    if (options.keepWhenFits && size.width === picture.width && size.height === picture.height && SHOWN_AS_IS.includes(file.type)) return file;
    return await drawn(picture, max, options.as, options.onWhite);
  } finally {
    picture.close();
  }
}

/** A portrait's two copies, neither ever enlarged: the circles' own, and the pop-up's where the picture is larger. */
export async function shrinkPortrait(file: Blob): Promise<{ image: Blob; large: Blob | null }> {
  refuseUnfit(file);
  const picture = await openPicture(file, false);
  try {
    const image = await drawn(picture, PORTRAIT_SIZE);
    const larger = Math.max(picture.width, picture.height) > PORTRAIT_SIZE;
    // The larger copy is an extra: a device that can't draw it still has the portrait.
    return { image, large: larger ? await drawn(picture, PORTRAIT_LARGE_SIZE).catch(() => null) : null };
  } finally {
    picture.close();
  }
}

/** Refuses a file that is no picture, or one too large to open. */
function refuseUnfit(file: Blob): void {
  if (!file.type.startsWith('image/')) throw new PhotoError("That isn't a picture. Choose a photo or image file.");
  if (file.size > MAX_INPUT_BYTES) throw new PhotoError('That picture is too large. Choose one under 25 MB.');
}

/** An open picture drawn again, no larger than `max` pixels on its longest side. */
async function drawn(picture: OpenPicture, max: number, as = 'image/jpeg', onWhite = false): Promise<Blob> {
  const size = fitWithin(picture.width, picture.height, max);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw new PhotoError("Couldn't prepare that picture on this device.");
  if (onWhite) {
    context.fillStyle = 'white';
    context.fillRect(0, 0, size.width, size.height);
  }
  context.drawImage(picture.source, 0, 0, size.width, size.height);
  // A browser that won't hand back what an <img> drew (a "tainted" canvas) throws here: not prepared, never sent.
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, as, 0.85)).catch(() => null);
  if (!blob) throw new PhotoError("Couldn't prepare that picture on this device.");
  return blob;
}

/** A picture opened for drawing, its size, and what lets it go once drawn. */
interface OpenPicture {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

/** Opens the file with the browser's picture reader or, with `throughImg`, through an `<img>` when the reader can't.
 *  Throws PhotoError (UNREADABLE_PICTURE) when neither can, or the picture has no size of its own. */
async function openPicture(file: Blob, throughImg: boolean): Promise<OpenPicture> {
  try {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  } catch {
    if (!throughImg) throw new PhotoError(UNREADABLE_PICTURE);
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('no size of its own');
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new PhotoError(UNREADABLE_PICTURE);
  }
}

/**
 * A picture a GM attaches to a message, ready to send (#454): one of the four types goes as it came, whatever its size;
 * any other is redrawn as JPEG, no larger than a map, opened through an `<img>` when the browser's picture reader can't
 * open it (an SVG). One neither can open is refused. Throws PhotoError with a plain message.
 */
export async function messagePicture(file: Blob): Promise<Blob> {
  return SHOWN_AS_IS.includes(file.type) ? file : shrinkImage(file, MAP_SIZE, { throughImg: true });
}

/**
 * A map (dec-7 5m-2; 07 §9; mc-32: never altered beyond the smaller copy) is kept to 2400 pixels on its longest side:
 * room to zoom in on a tablet, and quick to send. A PNG stays a PNG (its lines and see-through parts kept exactly); a
 * map that already fits goes as it came.
 */
export const MAP_SIZE = 2400;

/** The words when a map's file is over the limit (mockup december/11, frame 2c). */
export const MAP_TOO_LARGE = 'That picture is too large for a map. Nothing was added.';

/** A map's copy for the campaign, ready to send. Throws PhotoError with a plain message. */
export async function shrinkMap(file: Blob): Promise<Blob> {
  if (file.type.startsWith('image/') && file.size > MAX_INPUT_BYTES) throw new PhotoError(MAP_TOO_LARGE);
  return shrinkImage(file, MAP_SIZE, { as: file.type === 'image/png' ? 'image/png' : 'image/jpeg', keepWhenFits: true });
}

/** A creature's or a person's picture kept with its pack (PF6; 07 §9: art up to 1600 px on its long edge). */
export const ART_SIZE = 1600;

/** A pack's art, made smaller as a map is, to 1600 px: a PNG stays a PNG, and art that already fits goes as it came. */
export async function shrinkArt(file: Blob): Promise<Blob> {
  return shrinkImage(file, ART_SIZE, { as: file.type === 'image/png' ? 'image/png' : 'image/jpeg', keepWhenFits: true });
}

/** A printed sheet's page kept with its pack (PRS2 of spec print-sheets): 300 dots an inch on A4. */
export const SHEET_SIZE = 3508;

/** The most the `pack-files` bucket takes for one picture (20261122160000_b14_pack_files.sql). */
const PACK_FILE_BYTES = 10 * 1024 * 1024;

/** A printed sheet's page, always a JPEG, up to 3508 px: the PDF holds JPEGs. One that is a JPEG by its first bytes (its
 *  type is only its file name's), fits and is not too large for the store goes as it came; any other is drawn again. */
export async function shrinkSheet(file: Blob): Promise<Blob> {
  const [first, second] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  const jpeg = first === 0xff && second === 0xd8;
  const page = jpeg && file.type !== 'image/jpeg' ? file.slice(0, file.size, 'image/jpeg') : file;
  return shrinkImage(page, SHEET_SIZE, { as: 'image/jpeg', keepWhenFits: jpeg && file.size <= PACK_FILE_BYTES, onWhite: true });
}
