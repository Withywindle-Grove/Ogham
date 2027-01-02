// Drawing the filled pages (PRS4 of docs/specs/print-sheets.md): the words that src/modules/characters/filledPages.ts
// placed, on a picture of the sheet's page, 300 dots an inch. One page at a time, and its canvas emptied after, so that
// an iPad doesn't run out of memory. src/app/pagesPdf.ts makes the file of them.
import latin400 from '@fontsource/eb-garamond/files/eb-garamond-latin-400-normal.woff2?url';
import latinExt400 from '@fontsource/eb-garamond/files/eb-garamond-latin-ext-400-normal.woff2?url';
import latin700 from '@fontsource/eb-garamond/files/eb-garamond-latin-700-normal.woff2?url';
import latinExt700 from '@fontsource/eb-garamond/files/eb-garamond-latin-ext-700-normal.woff2?url';
import type { Measure } from '../modules/characters/brokenLines.ts';
import type { FilledPage } from '../modules/characters/filledPages.ts';
import { type Paper, PAPERS } from '../modules/library/printedSheet.ts';

/** EB Garamond under a name of its own: the app's headings use that face in one weight, and must not change by these two. */
const FAMILY = 'Printed sheet';
/** The letters each file is for, as the package's own style sheet says. */
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF';
/** Dots for each point: 300 an inch, 72 points an inch. */
const DOTS = 300 / 72;
/** Paper is white and its ink is black in the app's dark mode too, so these are not tokens. */
const INK = 'black';
const PAPER = 'white';

let letters: Promise<void> | null = null;

/** The sheet's letters, ready to draw with. Loaded once; a load that failed is tried again at the next call. */
export function loadPrintedLetters(): Promise<void> {
  letters ??= Promise.all(
    [
      new FontFace(FAMILY, `url(${latin400})`, { weight: '400', unicodeRange: LATIN }),
      new FontFace(FAMILY, `url(${latinExt400})`, { weight: '400', unicodeRange: LATIN_EXT }),
      new FontFace(FAMILY, `url(${latin700})`, { weight: '700', unicodeRange: LATIN }),
      new FontFace(FAMILY, `url(${latinExt700})`, { weight: '700', unicodeRange: LATIN_EXT }),
    ].map(async (face) => document.fonts.add(await face.load())),
  ).then(
    () => undefined,
    (problem: unknown) => {
      letters = null;
      throw problem;
    },
  );
  return letters;
}

const setLetters = (pen: CanvasRenderingContext2D, size: number, bold: boolean) => {
  pen.font = `${bold ? 700 : 400} ${size * DOTS}px "${FAMILY}", serif`;
};

/** How wide words are on the paper, in points. After `loadPrintedLetters`. */
export function letterMeasure(): Measure {
  const pen = document.createElement('canvas').getContext('2d')!;
  return (text, size, bold) => {
    setLetters(pen, size, bold);
    return pen.measureText(text).width / DOTS;
  };
}

export interface DrawnPage {
  jpeg: Uint8Array;
  width: number;
  height: number;
  paper: Paper;
}

/** One page as a JPEG: the sheet's own page (null for a plain one), the portrait in its place, and the words. */
export async function drawFilledPage(page: FilledPage, sheet: CanvasImageSource | null, portrait: ImageBitmap | HTMLImageElement | null): Promise<DrawnPage> {
  const canvas = document.createElement('canvas');
  const width = Math.round((PAPERS[page.paper].width / 10) * DOTS);
  const height = Math.round((PAPERS[page.paper].height / 10) * DOTS);
  canvas.width = width;
  canvas.height = height;
  try {
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = PAPER;
    pen.fillRect(0, 0, width, height);
    if (sheet) pen.drawImage(sheet, 0, 0, width, height);
    // A portrait is often made smaller here (its larger copy, #2736): the browser's quick way would leave it rough.
    pen.imageSmoothingQuality = 'high';
    for (const place of portrait ? page.portraits : []) {
      // Cut to the frame from its middle, never stretched.
      const [w, h] = 'naturalWidth' in portrait! ? [portrait.naturalWidth, portrait.naturalHeight] : [portrait!.width, portrait!.height];
      const scale = Math.min(w / place.width, h / place.height);
      const [cutWidth, cutHeight] = [place.width * scale, place.height * scale];
      pen.drawImage(portrait!, (w - cutWidth) / 2, (h - cutHeight) / 2, cutWidth, cutHeight, place.left * DOTS, place.top * DOTS, place.width * DOTS, place.height * DOTS);
    }
    pen.fillStyle = INK;
    if (page.rule) pen.fillRect(page.rule.left * DOTS, page.rule.top * DOTS, page.rule.width * DOTS, page.rule.height * DOTS);
    for (const { text, left, baseline, size, bold } of page.words) {
      setLetters(pen, size, bold);
      pen.fillText(text, left * DOTS, baseline * DOTS);
    }
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
    if (!blob) throw new Error('The page could not be made.');
    return { jpeg: new Uint8Array(await blob.arrayBuffer()), width, height, paper: page.paper };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
