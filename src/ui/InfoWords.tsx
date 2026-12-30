// ⓘ, variant "words" (D6 of the 17 Dec redraw; Francis's #1133 B picks; page 75, its `redraw-17-dec` note, approved
// 2026-12-17; LU-D, #1330): a rule's how-to or source line moved off the screen and behind ⓘ. The line is the ⓘ's
// spoken name ("its words are the ⓘ's name"), and a tap opens it in a reading pop-up, titled by what it
// is about. It stands immediately after the words it explains (`WithInfo`; std-21, #2456), never alone.
import { useState, type ReactNode } from 'react';
import { Dialog, SheetScope } from './Dialog.tsx';
import { InfoButton } from './parts.tsx';

/** The title of the ⓘ a rule sheet's source line moved behind (page 75's redraw, D6). */
export const RULE_SOURCE_TITLE = 'Where this rule comes from';

export function InfoWords({ title, words, children }: {
  /** The pop-up's title: what the line is about ("Who trains", "Where this rule comes from"). */
  title: string;
  /** The line, as the screen showed it: the ⓘ's spoken name and the pop-up's words. */
  words: string;
  /** More in the pop-up, under the line (a rules sheet's lines). */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <InfoButton label={title} said={words} onOpen={() => setOpen(true)} />
      {open && (
        // A pop-up opened from inside a sheet keeps its own form (CLAUDE.md, Things Claude gets wrong).
        <SheetScope.Provider value={false}>
          <Dialog label={title} onClose={() => setOpen(false)} reading>
            <p className="reading">{words}</p>
            {children}
          </Dialog>
        </SheetScope.Provider>
      )}
    </>
  );
}
