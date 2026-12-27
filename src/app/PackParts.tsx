// The Pack tab's dress, and the "New" tag that its rows and the Purse tile share.
import { createContext, type ReactNode } from 'react';
import { BookType } from '../ui/creation.tsx';
import { BookToasts } from '../ui/ToastHost.tsx';
import './PackScreen.css';

/**
 * The Pack tab's dress (K29; Francis, 2026-11-24; frames PK1 to PK13 of pack/08, approved 2026-11-14, and page 07's
 * PC1 to PC10, approved 2026-11-13): the book's type (`BookType`: the book's faces, here and in every pop-up opened from
 * the tab), and `.pack-dress` for the Pack's own sizes and gaps (PackScreen.css). Its pop-ups keep the app's plain title
 * (psw-4: an action's sheet, the coin's sheets, PC3, PK4b); a thing's own sheet takes its name as the entry's red
 * heading (PK8; `ItemSheet`). Its toasts take the book's faces (`BookToasts`, PK4b). It adds no box.
 * What is put beside the pack (the load and coin, Add item, the stash's room) is wrapped again where it is placed, since
 * a page's classes do not reach into another column.
 */
export function PackDress({ children }: { children: ReactNode }) {
  return (
    <PackDressScope.Provider value>
      <BookType>
        <BookToasts>
          <div className="pack-dress">{children}</div>
        </BookToasts>
      </BookType>
    </PackDressScope.Provider>
  );
}

/**
 * Inside the Pack's dress (K29's review, finding 1): `ItemSheet` reads it, so a thing's sheet opened from the Pack tab
 * (placed outside the tab's page) takes the frame's look (PK8: no grey panel, 16 px rows), while the same sheet on the
 * Player tab keeps its own (pq-1, as built).
 */
export const PackDressScope = createContext(false);

/**
 * The "New" tag (K20b; pk-5, p45-11; FD1, FD3, FD8b, approved 2026-11-26): the word in a box after a row's name and on
 * the coin line, until Got it. Not a target. The space before it does not break, so it stays with the name's last word.
 */
export function NewTag() {
  return (
    <>
      {' '}
      <span className="pack__new">New</span>
    </>
  );
}
