// The pictures in a place's book text (sfm-1, #2043; page 102, 102-G1, 102-G2, 102-H1), drawn for BookRows.tsx: a picture
// with its eye in the eyes' column, a diagram with none, and the small copy on a shut heading.
import type { ReactNode } from 'react';
import { bookPictureName, mayShow } from '../modules/expedition/bookCard.ts';
import type { BookRowPicture } from '../modules/expedition/bookRows.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { EyeToggle } from './parts.tsx';
import './BookRows.css';

/** The files of the text's pictures, and their eyes for one group. */
export interface BookRowPictures {
  /** What stands for a picture: its file's address, `missing` where the pack doesn't hold it, else a line that says why; null while it loads. */
  of: (id: string) => { src: string } | 'missing' | { line: ReactNode } | null;
  /** The browser can't draw the file. */
  onBroken: (id: string) => void;
  /** Null until they have been read, as `BookRowEyes`. */
  eyes: { shown: (id: string) => boolean; onToggle: (id: string) => void; glowClass: (className: string, id: string) => string } | null;
}

/** Where players still see a picture that the pack has lost: only its eye is left, to hide it. */
export const PICTURE_LOST = 'The pack no longer has this picture.';

/** A picture and its eye, side by side; null where nothing stands for it: it still loads, or the pack doesn't hold it. */
export function pictureRow(pictures: BookRowPictures | undefined, one: BookRowPicture, key: number): ReactNode {
  if (!pictures) return null;
  const { eyes } = pictures;
  const found = one.kept ? pictures.of(one.id) : 'missing';
  const shown = !!eyes?.shown(one.id);
  // A diagram has an eye only while players still see it: the pack had it as a picture when it was shown.
  const withEye = mayShow(one) || shown;
  if (found === null || (found === 'missing' && !shown)) return null;
  const drawn =
    found === 'missing' ? <p className="book-rows__p">{PICTURE_LOST}</p> : 'line' in found ? found.line : <img className="book-rows__picture" src={found.src} alt={plainLinks(one.kept?.alt ?? '')} onError={() => pictures.onBroken(one.id)} />;
  return (
    <div key={`picture:${key}`} className={`book-rows__row${withEye ? ' book-rows__row--eye' : ''}`}>
      {drawn}
      {withEye && (
        <span className="book-rows__eye">
          {eyes && (
            <span className={eyes.glowClass('book-rows__glow', one.id)}>
              <EyeToggle label={`Show players: ${bookPictureName(one)}`} shown={shown} onChange={() => eyes.onToggle(one.id)} />
            </span>
          )}
        </span>
      )}
    </div>
  );
}

/** The small copy on a shut heading: the address of the section's first picture that has come. */
export function smallCopy(pictures: BookRowPictures | undefined, own: BookRowPicture[]): string | null {
  for (const one of own) {
    const found = one.kept && pictures?.of(one.id);
    if (found && found !== 'missing' && 'src' in found) return found.src;
  }
  return null;
}
