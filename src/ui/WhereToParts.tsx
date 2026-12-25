// A read that failed, said in a row of its own (page 18 of the December mockups, PL9, approved 2026-11-14, ap-10).
// Callbacks and props only.
import { StackedButton, WarningSign } from './parts.tsx';
import './WhereToParts.css';

/**
 * PL9: the ways didn't refresh (or didn't load), in a row of its own: the warning sign, the words, "Try again". Never
 * colour alone: the sign and the words say it. Read out as it appears (role="status").
 */
export function RefreshFailedRow({ words, onRetry }: { words: string; onRetry: () => void }) {
  return (
    <div className="refresh-failed" role="status">
      <span className="refresh-failed__sign" aria-hidden="true">
        <WarningSign />
      </span>
      <p className="refresh-failed__words">{words}</p>
      <StackedButton icon="refresh" label="Try again" onClick={onRetry} />
    </div>
  );
}
