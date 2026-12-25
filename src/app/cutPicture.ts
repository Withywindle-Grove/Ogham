// The part of a pack's picture that a dungeon level covers, cut out on the GM's device (#2044; 07 §2, "Two pictures of one
// level"): one page may hold two floors and a margin, and the map and the players' copy both lay the level's squares from
// a picture's top left corner.
import type { PictureGrid } from '../modules/expedition/levelPictures.ts';
import { MAP_SIZE } from './image.ts';

/** A level's squares, and the pixels a square the cut must have; without `pixels`, as many as the picture has. */
export interface CutTo {
  width: number;
  height: number;
  pixels?: number;
}

/** The size to cut to, and its pixels a square; without squares, the part's own size. Pure. */
export function cutSize(image: { width: number; height: number }, part: PictureGrid, to: CutTo | null): { width: number; height: number; pixels: number } {
  const across = ((part.right - part.left) / 100) * image.width;
  const down = ((part.bottom - part.top) / 100) * image.height;
  if (!to) return { width: Math.max(1, Math.round(across)), height: Math.max(1, Math.round(down)), pixels: 1 };
  const own = Math.max(across / to.width, down / to.height);
  const pixels = to.pixels ?? Math.max(1, Math.min(Math.round(own), Math.floor(MAP_SIZE / Math.max(to.width, to.height))));
  return { width: to.width * pixels, height: to.height * pixels, pixels };
}

/** The part of the picture, as a PNG; null when the picture can't be read or painted. */
export async function cutPicture(picture: Blob, part: PictureGrid, to: CutTo | null): Promise<{ image: Blob; pixels: number } | null> {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return null;
  try {
    const image = await createImageBitmap(picture);
    const size = cutSize(image, part, to);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.imageSmoothingQuality = 'high';
    const [x, y] = [(part.left / 100) * image.width, (part.top / 100) * image.height];
    context.drawImage(image, x, y, ((part.right - part.left) / 100) * image.width, ((part.bottom - part.top) / 100) * image.height, 0, 0, size.width, size.height);
    image.close?.();
    const cut = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
    return cut && { image: cut, pixels: size.pixels };
  } catch {
    return null;
  }
}
