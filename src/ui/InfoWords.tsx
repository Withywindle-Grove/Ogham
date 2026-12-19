// ⓘ, variant "words" (D6 of the 17 Dec redraw; Francis's #1133 B picks; page 75, its `redraw-17-dec` note, approved
// 2026-12-17; LU-D, #1330): a rule's how-to or source line moved off the screen and behind ⓘ. The line is the ⓘ's
// spoken name ("its words are the ⓘ's name"), and a tap opens it in a reading pop-up, titled by what it is about, with
// Got it. `end`: the ⓘ alone at the right of its own line, where a source line stood (75-A2, C1, D1, G1).
import { useState, type ReactNode } from 'react';
import { Dialog, SheetScope } from './Dialog.tsx';
import { InfoButton } from './parts.tsx';
import './InfoWords.css';

/** The title of the ⓘ a rule sheet's source line moved behind (page 75's redraw, D6). */
export const RULE_SOURCE_TITLE = 'Where this rule comes from';

export function InfoWords({ title, words, said, end = false, children }: {
  /** The pop-up's title: what the line is about ("Who trains", "Where this rule comes from"). */
  title: string;
  /** The line, as the screen showed it: the ⓘ's spoken name and the pop-up's words. */
  words: string;
  /**
   * The ⓘ's spoken name, where the line can't be (it would share a word with a button beside it: the entry editor's
   * "Saved in …" beside Save, #1133 c R4-25). Default: the line.
   */
  said?: string;
  /** The ⓘ on its own line at the right (a source line's place). */
  end?: boolean;
  /** More in the pop-up, under the line (a rules sheet's lines). */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const button = <InfoButton label={title} said={said ?? words} onOpen={() => setOpen(true)} />;
  return (
    <>
      {end ? <p className="info-words--end">{button}</p> : button}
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
