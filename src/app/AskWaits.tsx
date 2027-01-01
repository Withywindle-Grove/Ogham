// An ask that the GM opened before the setting was read: its answer needs the setting's coins. It waits, or it says that the
// setting could not be read, with Try again (docs/12, cs-55; the last review, 17). Then the answer takes its place.
import { BookFacesScope, Dialog } from '../ui/Dialog.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { NotRead } from './NotRead.tsx';

/** `title`: what was asked for. `unread`: the read got no answer; reads again. */
export function AskWaits({ title, unread, onClose }: { title: string; unread: (() => void) | null; onClose: () => void }) {
  return (
    <BookFacesScope.Provider value>
      <Dialog label={title} onClose={onClose}>
        {unread ? <NotRead what="the setting" onRetry={unread} /> : <SkeletonRows rows={3} label="Reading the setting" />}
      </Dialog>
    </BookFacesScope.Provider>
  );
}
