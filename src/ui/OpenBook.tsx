// The Open book (specs/magic-tab.md, MGT13; page 104, frames 104-G1 to G3 and Q18 to Q20): a pop-up that is a book
// lying open, its sections at the left and the chosen one's words at the right. On a phone the sections come first and
// a section opens in their place, with a way back. It knows nothing of what the book is about: the caller gives the
// sections in groups and draws one section's words (`BookBlocks` for a pack's text). `BookBand` and `BookNames` are a
// list's page (104-G3): names that open, under a band for each part.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BookTypeScope, Dialog, SheetScope } from './Dialog.tsx';
import { Icon } from './icons.tsx';
import './OpenBook.css';

export interface OpenBookSection {
  /** Unique in the book. */
  id: string;
  title: string;
  /** A sub-heading: it stands in a step under the heading before it. */
  sub?: boolean;
  /** The section whose words a tap shows, for a heading with none of its own; left out, itself. */
  opens?: string;
  /** What stands before its name, inside the chosen one's frame: the Pin star, a button of its own (99-P8, 99-Q5). */
  lead?: ReactNode;
  /** Its name is muted: an ability not gained yet (99-P11). */
  quiet?: boolean;
  /** The page's own name, where it is not the one at the left: "Bog folk" under Race (99-P12). */
  heading?: string;
  /** Its page draws no name, which would repeat the row just tapped, and keeps it spoken (99-P37). */
  unnamed?: boolean;
}

export interface OpenBookGroup {
  id: string;
  /** The small name over the group ("Spell lists", another pack's name); null for the book's own sections, first. */
  name: string | null;
  /**
   * The chapter it stands in (Reference; 99-P15, 99-Q8): groups of one chapter stand together under its heading, which
   * folds. One chapter is open at a time; a second tap closes it, and the page at the right stays.
   */
  chapter?: { id: string; name: string };
  sections: readonly OpenBookSection[];
}

export function OpenBook({
  label,
  groups,
  at = null,
  start = null,
  twoPages,
  backTo,
  children,
  foot,
  onClose,
  preview = false,
}: {
  /** The pop-up's spoken name; the page draws none. */
  label: string;
  /** Without an empty group, and with at least one section in all. */
  groups: readonly OpenBookGroup[];
  /** The section to open at, on a phone too; null, or one the book has not: `start`. */
  at?: string | null;
  /** The section two pages open at when `at` names none; null: the first. */
  start?: string | null;
  /** Both pages side by side (from 700 px); else one at a time. */
  twoPages: boolean;
  /** The way back's words on a phone ("Spells"). */
  backTo: string;
  /** One section's words, under its name. */
  children: (id: string) => ReactNode;
  /** One section's foot, which stays while its page scrolls (Edit's Done, #1844). */
  foot?: (id: string) => ReactNode;
  onClose: () => void;
  /** Drawn in place for the gallery. */
  preview?: boolean;
}) {
  const nameId = useId();
  const sections = groups.flatMap((group) => group.sections);
  const [chosen, setChosen] = useState<string | null>(at);
  const [lastRead, setLastRead] = useState<string | null>(null);
  const find = (id: string | null) => sections.find((s) => s.id === id);
  const tapped = find(chosen) ?? (twoPages ? (find(start) ?? sections[0]) : undefined);
  const shown = tapped && (find(tapped.opens ?? tapped.id) ?? tapped);
  const shownId = shown?.id ?? null;

  // The chapter that is open: the read section's, else the first.
  const [openChapter, setOpenChapter] = useState(() => (groups.find((g) => g.sections.some((s) => s.id === (find(at) ?? find(start))?.id)) ?? groups[0])?.chapter?.id ?? null);
  const chapters = groups.reduce<{ chapter: OpenBookGroup['chapter']; groups: OpenBookGroup[] }[]>((found, group) => {
    const last = found.at(-1);
    if (last && last.chapter?.id === group.chapter?.id) last.groups.push(group);
    else found.push({ chapter: group.chapter, groups: [group] });
    return found;
  }, []);
  const heading = useRef<HTMLButtonElement>(null);
  // The one that shut above it takes its sections away: the heading just tapped stays in sight.
  useLayoutEffect(() => {
    heading.current?.scrollIntoView?.({ block: 'nearest' });
  }, [openChapter]);

  const current = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const turned = useRef(false);
  const read = (id: string | null) => {
    setLastRead(shownId);
    turned.current = true;
    setChosen(id);
  };
  // A long list of sections opens with the one that is read in sight.
  useLayoutEffect(() => {
    // In braces: a newer browser gives back a promise, which React would take for the effect's clean-up.
    current.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  // On a phone a tap takes away the button it was made on: focus goes on to the way back, and back to that section.
  useEffect(() => {
    if (!turned.current || twoPages) return;
    turned.current = false;
    (shownId ? back : current).current?.focus();
  }, [shownId, twoPages]);

  const listOf = (shownGroups: readonly OpenBookGroup[]) =>
    shownGroups.map((group) => (
      <div key={group.id} className="open-book__group">
        {group.name !== null && (
          <p id={`${nameId}-${group.id}`} className="open-book__group-name">
            {group.name}
          </p>
        )}
        <ul className="open-book__list" {...(group.name !== null ? { 'aria-labelledby': `${nameId}-${group.id}` } : {})}>
          {group.sections.map((section) => (
            <li key={section.id} className={section.lead ? 'open-book__led' : undefined}>
              {/* What a lead opens (why a star could not pin) is a pop-up of its own form, not the book's. */}
              {section.lead && (
                <SheetScope.Provider value={false}>
                  <BookTypeScope.Provider value={false}>{section.lead}</BookTypeScope.Provider>
                </SheetScope.Provider>
              )}
              <button
                type="button"
                ref={section.id === (shownId ?? lastRead) ? current : undefined}
                className={`open-book__entry${section.sub ? ' open-book__entry--sub' : ''}${section.quiet ? ' open-book__entry--quiet' : ''}`}
                aria-current={section.id === shownId ? 'true' : undefined}
                onClick={() => read(section.id)}
              >
                {section.title}
              </button>
            </li>
          ))}
        </ul>
      </div>
    ));
  const contents = (
    <nav className="open-book__contents" aria-label="Contents">
      {chapters.map(({ chapter, groups: inIt }) => {
        if (!chapter) return listOf(inIt);
        const open = chapter.id === openChapter;
        return (
          <div key={chapter.id}>
            <button type="button" ref={open ? heading : undefined} className="open-book__chapter" aria-expanded={open} onClick={() => setOpenChapter(open ? null : chapter.id)}>
              {chapter.name}
              <Icon name={open ? 'chevron-down' : 'chevron'} size={20} />
            </button>
            {open && listOf(inIt)}
          </div>
        );
      })}
    </nav>
  );

  // Keyed by its section, so each one opens at its top.
  const page = shown && (
    <article key={shown.id} className="open-book__page" aria-labelledby={nameId} tabIndex={0}>
      {!twoPages && (
        <div className="open-book__top">
          <button type="button" ref={back} className="open-book__back" aria-label={`Back to ${backTo}`} onClick={() => read(null)}>
            <Icon name="back" size={20} />
            {backTo}
          </button>
        </div>
      )}
      <h3 id={nameId} className={shown.unnamed ? 'visually-hidden' : 'book-heading open-book__name'}>
        {shown.heading ?? shown.title}
      </h3>
      <div className="open-book__words">{children(shown.id)}</div>
      {foot && <div className="open-book__foot">{foot(shown.id)}</div>}
    </article>
  );

  return (
    <SheetScope.Provider value>
      <BookTypeScope.Provider value>
        <Dialog
          label={label}
          firstRow={
            <div className={twoPages ? 'open-book open-book--two' : 'open-book'}>
              {(twoPages || !shown) && contents}
              {page}
            </div>
          }
          onClose={onClose}
          preview={preview}
        />
      </BookTypeScope.Provider>
    </SheetScope.Provider>
  );
}

/** What the book prints up to one source line. */
export interface OpenLeaf {
  id: string;
  /** The name it opens with, for a leaf after the first; null for none. */
  name: ReactNode | null;
  /** Its parts, each kept on one page where it fits. */
  parts: readonly ReactNode[];
}

/**
 * The open book with words on both pages (104-F1, F2, F5 and Q21): a text the pack has whole, with no list of sections.
 * Its first row is the name with `mark` beside it. The words run from the left page to the right one, a part kept
 * whole where it fits; what is left stands on the next pages, a round chevron away, and each leaf starts on pages of its
 * own. On a phone it is one scroll, the mark under the name, and the name stays while the words move.
 */
export function OpenPages({ label, mark, leaves, twoPages, onClose }: { label: string; mark?: ReactNode; leaves: readonly OpenLeaf[]; twoPages: boolean; onClose: () => void }) {
  const [at, setAt] = useState({ leaf: 0, opening: 0 });
  const [openings, setOpenings] = useState(1);
  const pages = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLSpanElement>(null);
  const leaf = leaves[Math.min(at.leaf, leaves.length - 1)];
  const opening = Math.min(at.opening, openings - 1);

  // The words are laid in columns, two to an opening: how many there are is measured, on each draw and when the size or
  // the faces change. `room` keeps a last opening with one page as wide as the others, so it can stand at the left.
  const fit = useCallback(() => {
    const el = pages.current;
    if (!el || !room.current) return;
    room.current.style.inlineSize = '0';
    const step = openingStep(el);
    const count = step > 0 ? Math.max(1, Math.round((el.scrollWidth + columnGap(el)) / step + 0.25)) : 1;
    room.current.style.inlineSize = `${count * step - columnGap(el)}px`;
    setOpenings(count);
    el.scrollLeft = Math.min(at.opening, count - 1) * step;
  }, [at.opening]);
  useLayoutEffect(fit);
  useEffect(() => {
    if (!pages.current || typeof ResizeObserver === 'undefined') return;
    let live = true;
    void document.fonts.ready.then(() => live && fit());
    const size = new ResizeObserver(fit);
    size.observe(pages.current);
    return () => {
      live = false;
      size.disconnect();
    };
  }, [fit, at.leaf, twoPages]);

  const turn = (by: 1 | -1) => {
    const next = opening + by;
    const to = next < 0 ? { leaf: at.leaf - 1, opening: Infinity } : next >= openings ? { leaf: at.leaf + 1, opening: 0 } : { leaf: at.leaf, opening: next };
    setAt(to);
    // The chevron that was tapped may go with the last page: the words take the focus, so it never falls out of the book.
    pages.current?.focus({ preventScroll: true });
  };
  // Focus that moves on to a link of another opening brings that opening whole.
  const settle = () => {
    const el = pages.current;
    if (!el) return;
    const shown = Math.min(openings - 1, Math.max(0, Math.round(el.scrollLeft / openingStep(el))));
    if (shown !== opening) setAt({ leaf: at.leaf, opening: shown });
    else if (Math.abs(el.scrollLeft - shown * openingStep(el)) > 1) el.scrollLeft = shown * openingStep(el);
  };

  const partOf = (part: ReactNode, n: number) => (
    <div key={n} className="open-book__part">
      {part}
    </div>
  );
  // What a leaf opens with and its first part are one piece: Safari parts a name from a part it keeps whole, whatever
  // `break-after` says, and the name then stands alone on the left page.
  const words = (one: OpenLeaf, first: ReactNode = null) => (
    <>
      <div className="open-book__opening">
        {first}
        {one.name !== null && <h3 className="book-heading open-book__leaf-name">{one.name}</h3>}
        {one.parts.slice(0, 1).map(partOf)}
      </div>
      {one.parts.slice(1).map((part, n) => partOf(part, n + 1))}
    </>
  );
  const name = <h3 className="book-heading open-book__leaf-name">{label}</h3>;

  return (
    <SheetScope.Provider value>
      <BookTypeScope.Provider value>
        <Dialog
          label={label}
          firstRow={
            twoPages ? (
              <div className="open-book open-book--two open-book--pages">
                <div key={at.leaf} ref={pages} className="open-book__columns" role="group" aria-label="Pages" tabIndex={-1} onScroll={settle}>
                  {leaf &&
                    words(
                      leaf,
                      at.leaf === 0 && (
                        <div className="open-book__first">
                          {name}
                          {mark}
                        </div>
                      ),
                    )}
                  <span ref={room} className="open-book__room" aria-hidden />
                </div>
                {(at.leaf > 0 || opening > 0) && (
                  <button type="button" className="open-book__turn open-book__turn--back" aria-label="Page before" onClick={() => turn(-1)}>
                    <Icon name="chevron" size={24} />
                  </button>
                )}
                {(at.leaf < leaves.length - 1 || opening < openings - 1) && (
                  <button type="button" className="open-book__turn open-book__turn--next" aria-label="Next page" onClick={() => turn(1)}>
                    <Icon name="chevron" size={24} />
                  </button>
                )}
              </div>
            ) : (
              <div className="open-book open-book--pages">
                <div className="open-book__page" role="group" aria-label="Page" tabIndex={0}>
                  <div className="open-book__top">{name}</div>
                  {mark}
                  {leaves.map((one) => (
                    <section key={one.id}>{words(one)}</section>
                  ))}
                </div>
              </div>
            )
          }
          onClose={onClose}
        />
      </BookTypeScope.Provider>
    </SheetScope.Provider>
  );
}

const columnGap = (el: Element) => parseFloat(getComputedStyle(el).columnGap) || 0;
/** How far one opening lies from the next: two pages and the two gaps between them. */
function openingStep(el: Element): number {
  const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(el);
  return el.clientWidth > 0 ? el.clientWidth - parseFloat(paddingInlineStart) - parseFloat(paddingInlineEnd) + columnGap(el) : 0;
}

/** The green band over a part of a page ("Level 1"; 104-G3). */
export function BookBand({ children }: { children: ReactNode }) {
  return <h4 className="open-book__band">{children}</h4>;
}

/** Names that open, each with its small line under it, in two columns where there is room (104-G3; one on a phone). */
export function BookNames({ names, onOpen }: { names: readonly { id: string; name: string; line: string }[]; onOpen: (id: string) => void }) {
  const lineId = useId();
  return (
    <ul className="open-book__names">
      {names.map(({ id, name, line }, n) => (
        <li key={id}>
          <button type="button" className="open-book__open" aria-haspopup="dialog" aria-label={name} {...(line ? { 'aria-describedby': `${lineId}-${n}` } : {})} onClick={() => onOpen(id)}>
            <span className="open-book__open-name">{name}</span>
            {line && (
              <span id={`${lineId}-${n}`} className="open-book__open-line">
                {line}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
