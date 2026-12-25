// Skills and Abilities on the new Player tab (#1838; page 99, 99-P8 to P11, Q5, Q6): one Open book, its names each with
// its star at the left, the chosen one's words at the right; on a phone the names, then the words with a way back.
import type { ReactNode } from 'react';
import { BookTypeScope, Dialog, SheetScope } from '../../ui/Dialog.tsx';
import { OpenBook } from '../../ui/OpenBook.tsx';
import type { BookPage } from '../BookPages.tsx';
import { useCreationSplit } from '../useWide.ts';

export function PinnableBook({ label, pages, at, star, onClose }: { label: 'Skills' | 'Abilities'; pages: readonly BookPage[]; at: string | null; star: (page: BookPage) => ReactNode; onClose: () => void }) {
  const twoPages = useCreationSplit();
  if (pages.length === 0) {
    return (
      <Dialog label={label} untitled onClose={onClose}>
        <p>No {label.toLowerCase()}.</p>
      </Dialog>
    );
  }
  const sections = pages.map((page) => ({
    id: page.id,
    title: page.name,
    quiet: page.later,
    // Why a star could not pin opens as a pop-up of its own form, not the book's.
    lead: (
      <SheetScope.Provider value={false}>
        <BookTypeScope.Provider value={false}>{star(page)}</BookTypeScope.Provider>
      </SheetScope.Provider>
    ),
  }));
  return (
    <OpenBook label={label} groups={[{ id: 'names', name: null, sections }]} at={at} twoPages={twoPages} backTo={label} onClose={onClose}>
      {(id) => pages.find((page) => page.id === id)?.page()}
    </OpenBook>
  );
}
