// A town's pop-up whose first read got no answer (docs/12, cs-55; docs/specs/town.md, M117): it says so, and tries again.
import { useOnline } from '../ui/creation.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import './TownServices.css';

/** `what`: "the services". */
export function NotRead({ what, onRetry }: { what: string; onRetry: () => void }) {
  const online = useOnline();
  return (
    <div className="not-read">
      <ErrorLine>
        Couldn’t read {what}. {online ? 'Check your connection and try again.' : 'You’re offline, and it needs a connection.'}
      </ErrorLine>
      <button type="button" className="button-secondary" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
