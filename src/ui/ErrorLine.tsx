// The error line (docs/06, The standard look; std-11, prt-4; page 105, frame 105-5, approved 2026-12-27): what happened
// and what to do, in a band, spoken at once. A warning that is not an error is a `WarningLine`.
import type { ReactNode } from 'react';
import './ErrorLine.css';

/** `id` is for a field that names its error (`aria-describedby`). */
export function ErrorLine({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p className="form-error error-line" id={id} role="alert">
      {children}
    </p>
  );
}
