// The error line (docs/06, The standard look; std-11, prt-4; page 105, frame 105-5, approved 2026-12-27): what happened
// and what to do, in a band, spoken at once. A warning that is not an error is a `WarningLine`.
import type { ReactNode } from 'react';
import './ErrorLine.css';
import './bookFaces.css';

/**
 * `id` is for a field that names its error (`aria-describedby`). `action` is the one button that answers the error, in
 * the band beside the words, under them on a phone (#2694, approved 2026-12-30); only the words are spoken. It wears the book's
 * faces itself, so its button has them on a page that has the older one.
 */
export function ErrorLine({ id, action, children }: { id?: string; action?: ReactNode; children: ReactNode }) {
  const words = (
    <p className={action ? 'error-line__words' : 'form-error error-line'} id={id} role="alert">
      {children}
    </p>
  );
  if (!action) return words;
  return (
    <div className="error-line error-line--action book-faces">
      {words}
      {action}
    </div>
  );
}
