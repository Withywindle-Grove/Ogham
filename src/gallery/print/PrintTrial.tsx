// The print trial (docs/specs/print-sheets.md, PRS1; #1975): does an app opened from the iPad's Home Screen reach a
// printer? It takes the app's own way: each page drawn on a canvas at 300 dots an inch, made a JPEG, put in a PDF
// (pagesPdf) and given to the device (giveFile). Only the two filled pages are pictures made beforehand: writing the
// words is the next tickets' work. The sheet and the character are invented.
import { useEffect, useState } from 'react';
import { giveFile, sharesFile, type Given } from '../../app/giveFile.ts';
import { pagesPdf, type PageJpeg } from '../../app/pagesPdf.ts';
import front from './low-marsh-filled-1.png';
import back from './low-marsh-filled-2.png';
import './PrintTrial.css';

const PAGES = [front, back];

/** What the page says after the button's tap. */
const RESULT: Record<Given, string> = {
  shared: 'The share sheet did its work.',
  closed: 'You closed the share sheet. Tap the button to open it again.',
  downloaded: 'The PDF is downloaded.',
  failed: 'The PDF could not be shared or downloaded.',
};

/** One page at a time, and its canvas emptied after, so that a tablet doesn't run out of memory. */
async function pageJpeg(address: string): Promise<PageJpeg> {
  const picture = new Image();
  picture.src = address;
  await picture.decode();
  const canvas = document.createElement('canvas');
  canvas.width = picture.naturalWidth;
  canvas.height = picture.naturalHeight;
  canvas.getContext('2d')!.drawImage(picture, 0, 0);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
  const { width, height } = canvas;
  canvas.width = 0;
  if (!blob) throw new Error('The page could not be made.');
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), width, height, paper: 'a4' };
}

async function makePdf(): Promise<File> {
  const pages: PageJpeg[] = [];
  for (const address of PAGES) pages.push(await pageJpeg(address));
  return new File([pagesPdf(pages)], 'Brannoch.pdf', { type: 'application/pdf' });
}

const yesNo = (is: boolean) => (is ? 'yes' : 'no');

export function PrintTrial() {
  const [file, setFile] = useState<File | 'making' | 'failed'>('making');
  const [given, setGiven] = useState<Given | null>(null);
  useEffect(() => {
    let here = true;
    makePdf().then(
      (made) => here && setFile(made),
      () => here && setFile('failed'),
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
      {file === 'making' && <p role="status">Making the pages</p>}
      {file === 'failed' && <p role="alert">The pages could not be made. Close this page and open it again.</p>}
      {file instanceof File && (
        <>
          <button type="button" className="button-primary" onClick={() => void giveFile(file).then(setGiven)}>
            Print or save
          </button>
          <p role="status">{given && RESULT[given]}</p>
          <ul>
            <li>Opened from the Home Screen: {yesNo(window.matchMedia('(display-mode: standalone)').matches)}</li>
            <li>The button opens the share sheet: {yesNo(sharesFile(file))}</li>
            <li>Size of the PDF: {(file.size / 1_000_000).toFixed(1)} MB</li>
          </ul>
        </>
      )}
      <div className="print-trial__pages">
        {PAGES.map((address, i) => (
          <img key={address} src={address} alt={`Page ${i + 1} of ${PAGES.length}, Brannoch's sheet`} />
        ))}
      </div>
    </main>
  );
}
