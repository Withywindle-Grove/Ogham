// The print trial (docs/specs/print-sheets.md, PRS1 and PRS4; #1975, #1978): the app's own way from a character to the
// paper, on an invented sheet. The words are put in the sheet's boxes (filledPages), drawn on its empty pages at 300
// dots an inch (drawFilledPages), put in a PDF (pagesPdf) and given to the device (giveFile). It says how long that took
// and how large the PDF is, so that an iPad can be asked too. The sheet and the character are invented.
import { useEffect, useState } from 'react';
import { drawFilledPage, letterMeasure, loadPrintedLetters } from '../../app/drawFilledPages.ts';
import { giveFile, sharesFile, type Given } from '../../app/giveFile.ts';
import { type PageJpeg, pagesPdf } from '../../app/pagesPdf.ts';
import { filledPages, type PrintedCharacter } from '../../modules/characters/filledPages.ts';
import { brannoch, laden, lowMarshSheet } from '../../testing/printSheet/brannoch.ts';
import back from '../../testing/printSheet/low-marsh-back.png';
import portrait from '../../testing/printSheet/low-marsh-portrait.png';
import front from '../../testing/printSheet/low-marsh-front.png';
import './PrintTrial.css';

const EMPTY_PAGES: Record<string, string> = { 'low-marsh-front': front, 'low-marsh-back': back };

/** What the page says after the button's tap. */
const RESULT: Record<Given, string> = {
  shared: 'The share sheet did its work.',
  closed: 'You closed the share sheet. Tap the button to open it again.',
  downloaded: 'The PDF is downloaded.',
  failed: 'The PDF could not be shared or downloaded.',
};

interface Made {
  file: File;
  /** The pages as pictures, to look at. */
  pictures: string[];
  seconds: number;
}

async function pictureAt(address: string): Promise<HTMLImageElement> {
  const picture = new Image();
  picture.src = address;
  await picture.decode();
  return picture;
}

/** The PDF of a character. One page at a time, so that a tablet doesn't run out of memory. */
async function makePdf(character: PrintedCharacter): Promise<Made> {
  const start = performance.now();
  await loadPrintedLetters();
  const face = await pictureAt(portrait);
  const pages: PageJpeg[] = [];
  for (const page of filledPages(lowMarshSheet(), character, letterMeasure(), () => true)) {
    pages.push(await drawFilledPage(page, page.imageId ? await pictureAt(EMPTY_PAGES[page.imageId]!) : null, face));
  }
  const file = new File([pagesPdf(pages)], `${character.name}.pdf`, { type: 'application/pdf' });
  const seconds = (performance.now() - start) / 1000;
  return { file, seconds, pictures: pages.map(({ jpeg }) => URL.createObjectURL(new Blob([jpeg as BlobPart], { type: 'image/jpeg' }))) };
}

const yesNo = (is: boolean) => (is ? 'yes' : 'no');

export function PrintTrial() {
  const [made, setMade] = useState<Made | 'making' | 'failed'>('making');
  const [given, setGiven] = useState<Given | null>(null);
  useEffect(() => {
    let here = true;
    // `?laden`: the same character with more things and words than its boxes hold, so with an extra page.
    makePdf(new URLSearchParams(window.location.search).has('laden') ? laden : brannoch).then(
      (pdf) => here && setMade(pdf),
      () => here && setMade('failed'),
    );
    return () => {
      here = false;
    };
  }, []);

  return (
    <main className="print-trial">
      <h1>Print trial</h1>
      <p>This page tests one thing: can the app print from your iPad? The sheet is invented.</p>
      <ol>
        <li>In Safari, open the share menu and tap Add to Home Screen.</li>
        <li>Open Print trial from the Home Screen.</li>
        <li>Tap Print or save, then Print.</li>
      </ol>
      {made === 'making' && <p role="status">Making the pages</p>}
      {made === 'failed' && <p role="alert">The pages could not be made. Close this page and open it again.</p>}
      {typeof made === 'object' && (
        <>
          <button type="button" className="button-primary" onClick={() => void giveFile(made.file).then(setGiven)}>
            Print or save
          </button>
          <p role="status">{given && RESULT[given]}</p>
          <ul>
            <li>Opened from the Home Screen: {yesNo(window.matchMedia('(display-mode: standalone)').matches)}</li>
            <li>The button opens the share sheet: {yesNo(sharesFile(made.file))}</li>
            <li>Time to make the PDF: {made.seconds.toFixed(1)} seconds</li>
            <li>Size of the PDF: {(made.file.size / 1_000_000).toFixed(1)} MB</li>
          </ul>
          <div className="print-trial__pages">
            {made.pictures.map((address, i) => (
              <img key={address} src={address} alt={`Page ${i + 1} of ${made.pictures.length}, Brannoch's sheet`} />
            ))}
          </div>
        </>
      )}
    </main>
  );
}
