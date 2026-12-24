// The Print pop-up (PRS5 of docs/specs/print-sheets.md; mockup december/101, 101-5 to 101-10 and 101-P2 to 101-P7,
// approved 2026-12-23): small pictures of a character's finished pages and one button, "Print or save", which hands the
// PDF to the device. It takes a character and stands on no tab; the Print row opens it (#1980). It opens at once with
// empty pages, and what it made does not change while it is open. The words on the pages are its player's, also when the
// GM prints (makePrint.ts).
import { useEffect, useState } from 'react';
import { possessive } from '../core/nameWords.ts';
import type { Db } from '../core/supabase.ts';
import type { Paper } from '../modules/library/printedSheet.ts';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { giveFile } from './giveFile.ts';
import { makePrint, type Print } from './makePrint.ts';
import '../ui/creation.css'; // The book's red heading (.book-heading): no screen under this pop-up has to bring it.
import './PrintSheet.css';

const FAILED: Record<Exclude<Print['kind'], 'made'>, { words: string; again: boolean }> = {
  'not-loaded': { words: 'The sheet did not load. Check your connection, then try again.', again: true },
  'no-pages': { words: 'The sheet’s pages are missing. The GM can import the setting’s .zip again.', again: false },
  'not-made': { words: 'The pages could not be made. Try again.', again: true },
};

type Shown =
  | { kind: 'making'; papers: Paper[] }
  | { kind: 'made'; name: string; file: File; pages: { address: string; paper: Paper }[] }
  | { kind: Exclude<Print['kind'], 'made'> };

/** Before the sheet is read: two pages of A4, as most sheets are. */
const MAKING: Shown = { kind: 'making', papers: ['a4', 'a4'] };

const pageClass = (paper: Paper) => `print-sheet__page print-sheet__page--${paper}`;

export function PrintSheet({
  db,
  userId,
  character: { id, campaignId },
  shownTo,
  onClose,
}: {
  db: Db;
  /** The person who prints. */
  userId: string;
  character: { id: string; campaignId: string };
  /** For the GM: the name of the character's player, for the line that says what the paper shows (101-8). */
  shownTo?: string;
  onClose: () => void;
}) {
  const [shown, setShown] = useState<Shown>(MAKING);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    const closed = new AbortController();
    let addresses: string[] = [];
    const onSheet = (papers: Paper[]) => !closed.signal.aborted && setShown({ kind: 'making', papers });
    void makePrint(db, userId, { id, campaignId }, { signal: closed.signal, onSheet })
      .catch((problem: unknown): Print => {
        // A fault nobody foresaw (a kept copy of another shape): said, never empty pages for ever.
        console.error('The print stopped.', problem);
        return { kind: 'not-made' };
      })
      .then((print) => {
        if (closed.signal.aborted) return;
        if (print.kind !== 'made') return setShown(print);
        addresses = print.pages.map(({ picture }) => URL.createObjectURL(picture));
        setShown({ kind: 'made', name: print.name, file: print.file, pages: print.pages.map(({ paper }, i) => ({ paper, address: addresses[i]! })) });
      });
    return () => {
      closed.abort();
      for (const address of addresses) URL.revokeObjectURL(address);
    };
  }, [db, userId, id, campaignId, tries]);

  const again = (button: HTMLElement) => {
    // The button goes away with this tap: focus stays in the pop-up.
    button.closest<HTMLElement>('[role="dialog"]')?.focus();
    setShown(MAKING);
    setTries((n) => n + 1);
  };
  const failed = shown.kind === 'making' || shown.kind === 'made' ? null : FAILED[shown.kind];
  const count = shown.kind === 'making' ? shown.papers.length : shown.kind === 'made' ? shown.pages.length : 0;
  const pagesClass = `print-sheet__pages${count > 2 ? ' print-sheet__pages--many' : ''}`;

  return (
    <SheetScope.Provider value>
      <BookFacesScope.Provider value>
        <Dialog label="Print" onClose={onClose} bookHeading>
          <div className="print-sheet">
            {shown.kind === 'making' && (
              <>
                <div className={`${pagesClass} print-sheet__pages--making`} aria-hidden="true">
                  {shown.papers.map((paper, i) => (
                    <div key={i} className={pageClass(paper)} />
                  ))}
                </div>
                <p className="print-sheet__words" role="status">
                  Making the pages
                </p>
              </>
            )}
            {shown.kind === 'made' && (
              <>
                <div className={pagesClass} role="region" aria-label="Pages" tabIndex={0}>
                  {shown.pages.map(({ address, paper }, i) => (
                    <img key={address} className={pageClass(paper)} src={address} alt={`Page ${i + 1} of ${count}, ${possessive(shown.name)} sheet`} />
                  ))}
                </div>
                <div className="dialog__actions print-sheet__foot">
                  {shownTo && <p className="print-sheet__words print-sheet__knows">The sheet shows what {shownTo} knows.</p>}
                  <button
                    type="button"
                    className="button-secondary button-secondary--small"
                    // Straight from the tap: an iPad opens the share sheet only then (giveFile.ts).
                    onClick={() => void giveFile(shown.file).then((given) => given === 'failed' && setShown({ kind: 'not-made' }))}
                  >
                    Print or save
                  </button>
                </div>
              </>
            )}
            {failed && (
              <>
                <p className="print-sheet__words" role="alert">
                  {failed.words}
                </p>
                {failed.again && (
                  <div className="dialog__actions print-sheet__foot">
                    <button type="button" className="button-secondary button-secondary--small" onClick={(event) => again(event.currentTarget)}>
                      Try again
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </Dialog>
      </BookFacesScope.Provider>
    </SheetScope.Provider>
  );
}
