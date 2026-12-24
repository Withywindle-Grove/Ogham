// A small popup card over the screen (the charges prompt, Recharge). Escape, Cancel or a tap outside it (on the dimmed
// page) closes it, and Tab stays inside it. Focus moves into it on open, for screen readers, but never into a text
// field: that would open the keyboard (ruled 2026-11-01, M5 gate A4, replacing 2026-10-24's "popups open at their
// first field"). So focus goes to its first control when that's a button or a switch, and to the card itself when it's
// a field; a field takes focus on a tap. It opens on the page itself (a portal into the body), so a column that
// clips what it holds never clips or covers it (M5 gate fix).
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icons.tsx';
import { CloseButton } from './parts.tsx';
import { useTabShown } from './tabShown.ts';
import './Dialog.css';
import './bookFaces.css';

const FOCUSABLE = 'input, select, textarea, button, [href], [tabindex]:not([tabindex="-1"])';

/** What a tap can open a pop-up from and give focus back to: anything focusable, or a control by its role. */
const OPENER = `${FOCUSABLE}, [role="button"], summary`;

/** Input types that don't open a keyboard (everything else typed into does). */
const NO_KEYBOARD = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file', 'image', 'hidden']);

/** Whether focusing this element would open the on-screen keyboard: a text field, a text area, something editable. */
export function opensKeyboard(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return !NO_KEYBOARD.has(el.type);
  return el instanceof HTMLElement && el.isContentEditable;
}

/**
 * The Sheet (final drafts A7, 2026-11-07: "pop-up" means this): inside a scope that asks for it (character creation,
 * `CreationLeave`, the Pack tab, the full sheet, the Scene's sheets), every Dialog that isn't Full screen is a sheet.
 * On a phone (under 700 px) it slides over the dimmed page from the bottom, the full width; outside the scope, or
 * under `SheetScope.Provider value={false}` (a pop-up opened inside a sheet that keeps its own form), it is the card.
 * On a tablet and a desktop the scope changes nothing about where it opens: every card is centred and fitted (pw-1,
 * loop 6; "beside the button that opened it" is retired from 700 px). ✕, Escape or a tap outside closes it.
 */
export const SheetScope = createContext(false);

/**
 * The book's type (dec-10 S2; cs-1, ts-2): inside a scope that asks for it (character creation, `BookType` in
 * creation.tsx), a pop-up is drawn in the book's faces too, by the `book-type` class on what it places on the page.
 */
export const BookTypeScope = createContext(false);

/**
 * The book's faces alone (po-3, the lead 2026-11-14; ts-1 to ts-3): Bitter for words and headings, Alegreya Sans SC
 * for small capitals, and nothing else. Unlike `BookTypeScope` it changes no part's behaviour (creation's row lines,
 * its fold chevron, the book format of entries stay creation's). A pop-up opened inside it takes the `book-faces`
 * class. The GM's place page (5b) is the first screen in it; the sweep moves the rest.
 */
export const BookFacesScope = createContext(false);

/**
 * The book's pop-ups (tfb-1, 2026-11-19; page M2, approved 2026-11-19): inside a scope that asks for it (the Player
 * tab), every pop-up takes the book's red heading (`book-heading`) and keeps its own buttons, the band of a pop-up you
 * act in (Hit points, Portrait, the Quiver, an item, a status, Notes, a blocked action). A pop-up you only read says
 * so with `reading` and ends with "Got it" too, inside the scope or out. The card carries `.dialog--book`.
 */
export const BookPopUpScope = createContext(false);

/**
 * The Scene's own pop-ups (#1952; page 97): inside a scope that asks for it (the Scene, the GM's and a player's), a
 * pop-up has the space inside that page 97 draws (`.dialog--scene`). Elsewhere the same pop-up keeps the app's.
 */
export const ScenePopUpScope = createContext(false);

/** How far a drag down on a pop-up's head must go before it leaves (px; `onLeave`), as far as the log sheet's. */
const SWIPE_DOWN = 80;

/** Under this width a sheet comes up from the bottom; at it and over, every card is centred and fitted. */
export const SHEET_PHONE = 700;

// The last thing tapped: the button that opened a pop-up, for focus to go back to. iPad Safari doesn't focus a tapped
// button, so focus alone can't say which button opened it; the tap's target can.
let lastTapped: Element | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target instanceof Element ? event.target : null;
      lastTapped = target?.closest('button, [role="button"], a, summary') ?? target;
    },
    true,
  );
  // A key pressed after it: the keyboard is what's in use now, so the button with focus opens what comes next.
  document.addEventListener(
    'keydown',
    () => {
      lastTapped = null;
    },
    true,
  );
}

/**
 * The button that is opening a pop-up, for focus to go back to when it closes: the one just tapped, unless a key was
 * pressed since (Safari doesn't focus a tapped button, so focus may still sit on the last one given it back), else the
 * one with focus (a keyboard), else none.
 */
export function openerNow(): HTMLElement | null {
  const focused = typeof document !== 'undefined' ? document.activeElement : null;
  // The tap counts only on something that can take focus or inside one: plain words tapped can't, so then it's the
  // one with focus (review of #90).
  const tapped = lastTapped?.isConnected ? lastTapped.closest(OPENER) : null;
  const candidate = tapped ?? (focused && focused !== document.body ? focused : null);
  return candidate instanceof HTMLElement ? candidate : null;
}

// Each open pop-up's openers, nearest first, so a pop-up opened from a button inside another (or a step that replaced
// it) can go back past that button once it has gone with its pop-up.
const openersOf = new WeakMap<Element, readonly HTMLElement[]>();

/**
 * The opener now, then, when it sits inside an open pop-up, that pop-up's card itself (so focus with the button gone
 * stays in the pop-up still open, review of #90) and its own openers; only those still on the page, each once, so going
 * Back and on between steps doesn't pile them up. Exported for the tests.
 */
export function openersNow(): readonly HTMLElement[] {
  const first = openerNow();
  if (!first) return [];
  const host = first.closest<HTMLElement>('[role="dialog"]');
  const chain = host ? [first, host, ...(openersOf.get(host) ?? [])] : [first];
  return chain.filter((el, i) => el.isConnected && chain.indexOf(el) === i);
}

/** Whether focus has nowhere on purpose: on the page's body, or on something no longer in it (the pop-up just gone). */
function focusFell(): boolean {
  const at = document.activeElement;
  return at === null || at === document.body || !at.isConnected;
}

/**
 * Focus back to the opener as a pop-up closes (fix-dialog-focus-on-close, Home Two's audits 24–25 Nov), for every
 * pop-up: only when focus fell to the page (✕, Escape, a tap outside), never when the closing action moved it on purpose
 * (after lighting, the Light fact; a step that opened as another pop-up, its own first control). The first opener still
 * on the page that takes focus gets it; one gone, disabled, inert or behind a pop-up still open (outside the top one) is
 * passed over, and with none focus is left where it fell.
 */
export function giveFocusBack(openers: readonly HTMLElement[]): void {
  if (typeof document === 'undefined' || !focusFell()) return;
  const open = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
  const top = open[open.length - 1] ?? null;
  for (const el of openers) {
    if (!el.isConnected || el.hasAttribute('disabled') || el.closest('[inert]') || (top && !top.contains(el))) continue;
    el.focus({ preventScroll: true });
    if (document.activeElement === el) return;
  }
}

/**
 * The foot's one rule (ft-1, "buttons are right justified"): two or more buttons sit side by side at the right, in
 * code order; when they don't fit one row they stack, each at the right, in the same order. Measured in the row: any
 * button that starts below the first one's foot has wrapped, so the foot stacks (`.dialog__actions--stacked`). The
 * foot's width is the card's, never its buttons', so stacking can't change the answer and set off another measure.
 * A group of stacked buttons (stk-2, `StackedGroup`) is one row that never wraps, so it stacks when it is wider than
 * the foot; stacked, it is one column of buttons at the widest one's width.
 */
export function stackFeet(card: HTMLElement): void {
  for (const foot of card.querySelectorAll<HTMLElement>('.dialog__actions')) {
    foot.classList.remove('dialog__actions--stacked');
    const buttons = [...foot.children];
    const room = foot.getBoundingClientRect().width;
    const groupTooWide = room > 0 && buttons.some((b) => b.classList.contains('stacked-group') && b.children.length > 1 && b.getBoundingClientRect().width > room + 0.5);
    if (groupTooWide) {
      foot.classList.add('dialog__actions--stacked');
      continue;
    }
    if (buttons.length < 2) continue;
    const first = buttons[0]!.getBoundingClientRect();
    if (buttons.some((b) => b.getBoundingClientRect().top >= first.bottom - 0.5 && first.height > 0)) foot.classList.add('dialog__actions--stacked');
  }
}

/**
 * Keeps every foot in this card stacked only while its buttons don't fit one row (ft-1): on open, on a resize, when a
 * button comes or goes or its words change (a foot's buttons can change without the card changing size), and once
 * more when the webfonts have loaded (they change the buttons' widths).
 */
function useStackedFeet(card: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    let open = true;
    const run = () => {
      if (open) stackFeet(el);
    };
    run();
    const size = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(run) : null;
    size?.observe(el);
    // Elements and words only, never attributes: the stacked class is ours, so the measure can't set itself off.
    const content = typeof MutationObserver !== 'undefined' ? new MutationObserver(run) : null;
    content?.observe(el, { subtree: true, childList: true, characterData: true });
    void (typeof document !== 'undefined' ? document.fonts?.ready.then(run) : undefined);
    return () => {
      open = false;
      size?.disconnect();
      content?.disconnect();
    };
  }, [card]);
}

/** Whether a pop-up's words are longer than it (FX2-7, #748; frame 72-B3): the card holds more than it shows. */
function overflows(card: HTMLElement): boolean {
  return card.scrollHeight > card.clientHeight + 1;
}

/**
 * Pop-ups fit the screen (FX2-7): keeps the card's `--dialog-head-block` at its head's height (a strip that sticks in
 * the card, the long table's, sticks under the head, which stays in view), and says whether its words are longer than
 * it (the foot then takes its rule, `.dialog--overflows`). Measured on open, on a resize and when its content changes.
 */
function useFit(card: RefObject<HTMLElement | null>): boolean {
  const [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    let open = true;
    const run = () => {
      if (!open) return;
      const head = el.querySelector<HTMLElement>(':scope > .dialog__head');
      el.style.setProperty('--dialog-head-block', `${head?.offsetHeight ?? 0}px`);
      setLong(overflows(el));
    };
    run();
    const size = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(run) : null;
    size?.observe(el);
    const content = typeof MutationObserver !== 'undefined' ? new MutationObserver(run) : null;
    content?.observe(el, { subtree: true, childList: true, characterData: true });
    void (typeof document !== 'undefined' ? document.fonts?.ready.then(run) : undefined);
    return () => {
      open = false;
      size?.disconnect();
      content?.disconnect();
    };
  }, [card]);
  return long;
}

/** Whether this pop-up is the newest one open (each opens into the body, so the last in the page is on top). */
function onTop(card: HTMLElement | null): boolean {
  const open = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
  return card !== null && open[open.length - 1] === card;
}

/**
 * A pop-up card with its title and Close (✕, top right; tf-8), or (`full`, variant "Full screen", M5b step g3) a whole screen over the page with a bar: the title,
 * an optional quiet `meta` line, and the same Close ✕ at the right (it closes, like Escape; ruled B 2026-11-03, tf-8's
 * scope check). A full screen that is a step inside something (a table opened from a list) also has Back ‹ at the left
 * (`onBack`): that goes back a step; the ✕ closes the whole thing. Variant "Wide" (`wide`, M5b step g6, B6): a wider
 * centred card on a tablet and the whole screen on a phone (the + Status pop-up).
 */
export function Dialog({
  label,
  onClose,
  children,
  preview = false,
  noClose = false,
  full = false,
  wide = false,
  foot = false,
  meta,
  onBack,
  onEscape,
  drawer = false,
  table = false,
  menu = false,
  headAction,
  titleIcon,
  titleMark,
  bookHeading = false,
  picture = false,
  over,
  overNode,
  figure,
  reading = false,
  readingAction,
  plainTitle = false,
  untitled = false,
  largeTitle = false,
  firstRow,
  backTo,
  onLeave,
  headRow,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
  preview?: boolean;
  /**
   * No ✕ (cs-27: a pop-up has an X or buttons, never both): a two-answer dialog whose buttons are the ways out
   * ("Pick a patron first", "Start over?"). Escape and a tap on the dimmed page still close it.
   */
  noClose?: boolean;
  full?: boolean;
  wide?: boolean;
  /**
   * Variant "At the foot" (97-G63, 97-H24; SB21, #1793): the card stands at the screen's foot and what is over it is not
   * dimmed again, so the map it was opened from stays bright. With `wide`.
   */
  foot?: boolean;
  meta?: string;
  /**
   * A step back inside it (Back ‹ at the left of the bar or the head): full screen, or a sheet opened from a list in
   * another sheet (Roll for a name's tables, R3-1); without it only the ✕.
   */
  onBack?: () => void;
  /**
   * What Escape does instead of closing: a step inside the pop-up goes back that step, as its Back does (the Light
   * pop-up's "Which light?", the audit of #86). Without it Escape closes, as ✕ does.
   */
  onEscape?: () => void;
  /**
   * Variant "Drawer" (the phone's navigation, final drafts A11, slice E): the whole height at the left, over the dimmed
   * page; the title and ✕ at its top. A tap outside, ✕ or Escape closes it, as every pop-up does.
   */
  drawer?: boolean;
  /**
   * Variant "Table" (T4, retest 4): a table sheet (a describing table, names, a kit's rolls) takes the screen's width
   * on a tablet, up to the page's; on a phone it is the sheet from the bottom.
   */
  table?: boolean;
  /**
   * Variant "Menu" (scene-build SB14, #1689; page 97, 97-P23): a short list that drops from the top row's left end,
   * under the row, its title a small muted line. On a phone the screen's width less its margins. With `noClose`: a row,
   * a tap outside or Escape closes it.
   */
  menu?: boolean;
  /** A button beside ✕ in the head (the drawer's gear, for the GM). */
  headAction?: ReactNode;
  /**
   * Variant "Title icon" (85-B2; ruling 14 of sitting C on PR 1053): an icon before the title's words, hidden from a
   * screen reader (the title's words name the pop-up); a container's sheet on the Pack tab shows its bag.
   */
  titleIcon?: ReactNode;
  /**
   * Variant "Title mark" (page 84, frames 84-N1 and 84-N1b; MP-5 #993): a mark after the title's words, read with them
   * (the patron's mask, read "Favoured" or "Disfavoured"); a long title wraps before it.
   */
  titleMark?: ReactNode;
  /** The title as a book's heading (dec-10 S3, cs-4): an entry in the book format, inside creation's book type. */
  bookHeading?: boolean;
  /**
   * Variant "Picture" (dec-7 piece 5a, mc-43; mockup december/01 frames 2, M3 to M6): a picture shown whole, the
   * widest centred card (up to 1,120 px) and the screen's height, its body filling what the head leaves; the whole
   * screen on a phone. The map pop-up (`MapPopup`).
   */
  picture?: boolean;
  /** A small line over the title, saying whose it is ("Reedmouth" over "The map"; mockup december/01, M3). */
  over?: string;
  /**
   * The line over the title drawn as a node, in place of `over`'s words (the encounter run's counter, "Encounter" a
   * link to the setting's encounter rules; es-3, page 78, 78-1). `over` stays the words the pop-up is named by.
   */
  overNode?: ReactNode;
  /**
   * Variant "Figure head" (plan dec-player-figure-sheet, the lead's ruling on ⚑ 2; mockup december/14 frames P7, P7b):
   * a figure's sheet (a save, a score, armour class, attack) carries its number large at the right of the head, level
   * with the title, before ✕. The title wraps; the number never breaks. Only the figure sheets pass it.
   */
  figure?: ReactNode;
  /**
   * Variant "Book, to read" (tfb-1, tfb-2, 2026-11-19; page M2 frames M2c to M2g): a pop-up you only read (a figure
   * explained, the Abilities and Traits lists). The book's red heading, and at its foot "Got it" at the right, a plain
   * button that closes it (tfb-2's exception to mc-43a and cs-27: the ✕ stays too). Wherever it opens.
   */
  reading?: boolean;
  /**
   * A plain button before "Got it" in a reading pop-up's foot (G-208, ex-6; mockup december/29 X6: the GM's Move points
   * on a skill's sheet). Only with `reading`.
   */
  readingAction?: ReactNode;
  /**
   * Variant "Plain title" (page 32, M3f, M3f2, M3j; audit fix 4, 2026-11-24): the title in ink and sentence case at the
   * Sheet's title size, as M3f draws it, never the book's red heading, even with `reading` or inside `BookPopUpScope`.
   * The GM's player-only pop-ups ("Only Sam can …", `BlockedSheet`'s "To read").
   */
  plainTitle?: boolean;
  /**
   * Variant "Untitled" (Francis's mark on PR 1809, 2026-12-22): a short note with no title drawn; its words begin on the
   * ✕'s line. `label` is still its spoken name. For a card with one short block of words and no foot: the words stand in
   * the head, so long words would take the ✕ with them as they scroll. Not with `full` or `onLeave`.
   */
  untitled?: boolean;
  /**
   * Variant "Large title" (page 84, frames 84-G1 and 84-H1, approved 2026-12-10; delta review 1 of PR 1009, Important 2):
   * the title in ink and sentence case at 24 px (`--text-24`), never the book's red heading. A sheet of the Magic tab
   * you read across (Magic rules, Spell lists).
   */
  largeTitle?: boolean;
  /**
   * Variant "First row" (Francis, 2026-12-22: no header says again what was tapped; page 97, frames 97-G68 and 97-G69;
   * #1742): what the sheet begins with (its tabs, a rule's own heading) stands in the title's place, on the ✕'s line,
   * and no title is drawn. `label` stays the pop-up's spoken name. `null` leaves the ✕ alone.
   */
  firstRow?: ReactNode;
  /**
   * Variant **step back** (06, Close; enc-22; page 65, frames 65-4 to 65-6, 65-12 B to D): a pop-up that is one step of
   * a run carries a quiet Back (the back icon, then the word; #1133 R3-52) at its head's left, spoken "Back to <step>": it goes back a step inside the run
   * (`onBack`) and never closes it. Only with `onBack`; the ✕ keeps its place and its 44 px.
   */
  backTo?: string;
  /**
   * What Escape, a tap outside and a swipe down on the head do when they mean something else than the ✕ (the encounter
   * run, enc-22 finding 5: the ✕ skips one step, these end the whole run). Without it they close, as the ✕ does, and a
   * swipe down does nothing here.
   */
  onLeave?: () => void;
  /**
   * Variant "Head row" (page 97, 97-G77 and 97-G80; SB25): these controls stand in the head in the title's place, on
   * one line with the ✕. No title is drawn; `label` still names the pop-up for a screen reader.
   */
  headRow?: ReactNode;
}) {
  const head = figure !== undefined && figure !== null && figure !== '' ? <span className="dialog__figure">{figure}</span> : null;
  const card = useRef<HTMLDivElement>(null);
  useStackedFeet(card);
  const long = useFit(card);
  // The sheet from the bottom on a phone (under 700 px, Dialog.css); from 700 px it is a card like any other.
  const sheet = useContext(SheetScope) && !full && !preview && !drawer && !picture && !menu;
  // One rule off the phone (pw-1 to pw-4, loop 6): every card on every screen opens in the middle (the dimmed page
  // centres it; nothing places it beside its button) and fits its content, 440 to 720 px (`.dialog--centred`, from
  // 700 px). Wide keeps its own 720 px (and the phone's whole screen), centred but never fitted to its content; Full,
  // Table, Picture and the drawer keep their own forms, and Hit points its keypad's width (PlayerScreen.css). The Side
  // panel at the right is retired (fx3-7, #813): what opened there opens here.
  const centred = !full && !preview && !drawer && !picture && !table && !wide && !menu;
  const faces = useContext(BookFacesScope);
  const book = useContext(BookTypeScope) ? ' book-type' : faces ? ' book-faces' : '';
  // The book's pop-ups (tfb-1): the red heading on a card (never the navigation drawer or a full screen's bar), and
  // "Got it" at the foot of one to read (tfb-2).
  const bookPopUp = (useContext(BookPopUpScope) || reading) && !full && !drawer;
  const titled = (bookHeading || bookPopUp) && !plainTitle && !largeTitle;
  const onScene = useContext(ScenePopUpScope) && !full && !drawer && !menu;
  const bookCard = `${bookPopUp ? ' dialog--book' : ''}${onScene ? ' dialog--scene' : ''}`;
  // Who opened it, read once as it opens (before focus moves into it), for focus to go back to as it closes.
  const [openers] = useState(() => (preview || typeof document === 'undefined' ? [] : openersNow()));
  // The latest onClose, so a re-render doesn't run the opening effect again.
  const close = useRef(onClose);
  const escape = useRef(onEscape);
  const leave = useRef(onLeave);
  useEffect(() => {
    close.current = onClose;
    escape.current = onEscape;
    leave.current = onLeave;
  });
  // Where a drag down on the head began (`onLeave` only): a long enough one leaves, as the log sheet's does.
  const dragFrom = useRef<number | null>(null);
  const away = () => (leave.current ?? close.current)();
  // Whether the tap now under way began on the dimmed page (fix-tap-through).
  const downOutside = useRef(false);
  const gotIt = reading && !full && !drawer ? <GotItFoot onClose={() => close.current()} action={readingAction} /> : null;

  useEffect(() => {
    if (preview) return;
    const el = card.current;
    if (el) openersOf.set(el, openers);
    // The first control, past the ✕ (tf-8): Close sits first, at the top right, but focus starts on the content. A wide
    // table's box is a stop only to scroll it, not a control (RuleText, #1952), so a pop-up never opens on it.
    const first = [...(card.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].find((el) => !el.hasAttribute('data-close') && !el.hasAttribute('data-scroll-stop')) ?? null;
    (first && !opensKeyboard(first) ? first : card.current)?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      // A pop-up opened from inside another (Where now? from the location view's sheet) takes the keys: Escape closes
      // the top one only, and Tab stays in it.
      if (!onTop(card.current)) return;
      if (event.key === 'Escape') (escape.current ?? leave.current ?? close.current)();
      else if (event.key === 'Tab' && card.current) {
        const stops = [...card.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute('disabled'));
        if (stops.length === 0) return;
        const at = document.activeElement;
        // From the card itself (a pop-up that opened on a field), Shift+Tab goes round to the last stop.
        if (event.shiftKey && (at === stops[0] || at === card.current)) {
          event.preventDefault();
          stops[stops.length - 1]!.focus();
        } else if (!event.shiftKey && at === stops[stops.length - 1]) {
          event.preventDefault();
          stops[0]!.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      // Once the close's own work is done (its effects, a step's next pop-up taking focus): back to the opener if focus
      // fell to the page.
      queueMicrotask(() => giveFocusBack(openers));
    };
  }, [preview, openers]);

  // A tab change hides the tab it was opened on (SB-5: the tabs stay drawn): it leaves, as Escape and a tap outside do
  // (`away`: its onLeave, else onClose), as it went when the tab was unmounted; never through a ✕ that is not "leave"
  // (a run's ✕ skips a step; the review of PR 906, finding 3). Outside a kept tab the tab is always shown.
  const tabShown = useTabShown();
  useEffect(() => {
    if (!tabShown && !preview) (leave.current ?? close.current)();
  }, [tabShown, preview]);

  // The "preview" variant (the component gallery): the open card in place, without the dimmed page or the focus trap.
  if (preview) {
    return (
      <div ref={card} className={`dialog dialog--preview${drawer ? ' dialog--drawer' : ''}${table ? ' dialog--table' : ''}${picture ? ' dialog--picture' : ''}${bookCard}${book}`} role="group" aria-label={`${label} (preview)`}>
        <div className={`dialog__head${head ? ' dialog__head--figure' : ''}${untitled ? ' dialog__head--untitled' : ''}`}>
          {untitled ? <div className="dialog__lead">{children}</div> : firstRow !== undefined ? <div className="dialog__first-row">{firstRow}</div> : <Title label={label} over={over} bookHeading={titled} plain={plainTitle} icon={titleIcon} mark={titleMark} large={largeTitle} />}
          {head}
          {headAction}
          {!noClose && <CloseButton onClose={onClose} />}
        </div>
        {!untitled && children}
        {gotIt}
      </div>
    );
  }

  if (full) {
    return createPortal(
      <div className={`dialog__backdrop dialog__backdrop--full${book}`}>
        <div ref={card} className="dialog dialog--full" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
          <div className="dialog__bar">
            {onBack && (
              <button type="button" className="dialog__back" aria-label="Back" onClick={onBack}>
                {/* #1133 R3-52 (Francis, 2026-12-19): the back icon, not the "‹" character. */}
                <Icon name="back" size={20} />
              </button>
            )}
            <h2 className="dialog__title dialog__title--bar">{label}</h2>
            {meta && <span className="dialog__meta">{meta}</span>}
            <CloseButton onClose={() => close.current()} />
          </div>
          <div className="dialog__body">{children}</div>
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    // A tap on the dimmed page closes it, never one that started inside the card (selecting text, a drag). It only
    // closes (06 rule 12, fix-tap-through): a finger's or a pen's tap closes it on its click, so the dimmed page is still
    // there to take that click and the tap never also lands on what lies under it; a mouse closes it on the press, as
    // before (its click doesn't fall through).
    <div
      className={`dialog__backdrop${wide || picture ? ' dialog__backdrop--wide' : ''}${sheet ? ' dialog__backdrop--sheet' : ''}${foot ? ' dialog__backdrop--foot' : ''}${drawer ? ' dialog__backdrop--drawer' : ''}${menu ? ' dialog__backdrop--menu' : ''}${book}`}
      onPointerDown={(event) => {
        const outside = event.target === event.currentTarget;
        const finger = event.pointerType === 'touch' || event.pointerType === 'pen';
        downOutside.current = outside && finger;
        // A mouse's press closes it, and its own default (the mousedown that follows) would then move focus to the page,
        // off the opener the pop-up's close has just focused (Home Two's re-check, Francis picked 1b, 24 Nov): it is
        // stopped. A finger's tap still closes it on its click, as before.
        if (outside && !finger) {
          event.preventDefault();
          away();
        }
      }}
      onPointerCancel={() => {
        downOutside.current = false;
      }}
      onClick={(event) => {
        if (downOutside.current && event.target === event.currentTarget) away();
        downOutside.current = false;
      }}
    >
      <div
        ref={card}
        className={`dialog${wide ? ' dialog--wide' : ''}${picture ? ' dialog--picture' : ''}${table ? ' dialog--table' : ''}${sheet ? ' dialog--sheet' : ''}${centred ? ' dialog--centred' : ''}${drawer ? ' dialog--drawer' : ''}${menu ? ' dialog--menu' : ''}${bookCard}${long ? ' dialog--overflows' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={over ? `${over}: ${label}` : label}
        tabIndex={-1}
      >
        <div
          className={`dialog__head${head ? ' dialog__head--figure' : ''}${headRow !== undefined ? ' dialog__head--row' : ''}${onLeave ? ' dialog__head--swipe' : ''}${untitled ? ' dialog__head--untitled' : ''}`}
          {...(onLeave
            ? {
                onPointerDown: (event: ReactPointerEvent) => {
                  dragFrom.current = event.clientY;
                },
                // Captured only once it is a drag, so a tap on Back or the ✕ in the head stays their own click.
                onPointerMove: (event: ReactPointerEvent) => {
                  if (dragFrom.current !== null && event.clientY - dragFrom.current > 8 && !event.currentTarget.hasPointerCapture?.(event.pointerId)) {
                    event.currentTarget.setPointerCapture?.(event.pointerId);
                  }
                },
                onPointerUp: (event: ReactPointerEvent) => {
                  const from = dragFrom.current;
                  dragFrom.current = null;
                  if (from !== null && event.clientY - from > SWIPE_DOWN) away();
                },
                onPointerCancel: () => {
                  dragFrom.current = null;
                },
              }
            : {})}
        >
          {headRow !== undefined ? (
            headRow
          ) : (
            <>
              {onBack && backTo !== undefined ? (
                <button type="button" className="dialog__back dialog__back--step" aria-label={`Back to ${backTo}`} onClick={onBack}>
                  <Icon name="back" size={20} />
                  Back
                </button>
              ) : (
                onBack && (
                  <button type="button" className="dialog__back" aria-label="Back" onClick={onBack}>
                    <Icon name="back" size={20} />
                  </button>
                )
              )}
              {untitled ? <div className="dialog__lead">{children}</div> : firstRow !== undefined ? <div className="dialog__first-row">{firstRow}</div> : <Title label={label} over={overNode ?? over} bookHeading={titled} plain={plainTitle} icon={titleIcon} mark={titleMark} large={largeTitle} />}
              {head}
              {headAction}
            </>
          )}
          {!noClose && <CloseButton onClose={() => close.current()} />}
        </div>
        {!untitled && children}
        {gotIt}
      </div>
    </div>,
    document.body,
  );
}

/**
 * A reading pop-up's foot (tfb-2, 2026-11-19; page M2: "Got it" is the plain button, approved 2026-11-19): "Got it" at
 * the right over the foot's rule, as an entry from the book ends today. It closes the pop-up, as ✕ does.
 */
export function GotItFoot({ onClose, action }: { onClose: () => void; /** A plain button before Got it (the GM's Move points). */ action?: ReactNode }) {
  return (
    <div className="dialog__actions dialog__got-it">
      {action}
      <button type="button" className="button-secondary" onClick={onClose}>
        Got it
      </button>
    </div>
  );
}

/** The head's title; with `over`, the small line over it (the picture pop-up's place name), read as one heading. */
function Title({ label, over, bookHeading, plain = false, icon, mark, large = false }: { label: string; over?: ReactNode; bookHeading: boolean; plain?: boolean; icon?: ReactNode; mark?: ReactNode; large?: boolean }) {
  const title = (
    <h2 className={`dialog__title${bookHeading ? ' book-heading' : ''}${plain ? ' dialog__title--plain' : ''}${icon || mark ? ' dialog__title--icon' : ''}${large ? ' dialog__title--large' : ''}`}>
      {icon}
      {mark ? <span className="dialog__title-words">{label}</span> : label}
      {mark}
    </h2>
  );
  if (!over) return title;
  return (
    <div className="dialog__titles">
      <p className="dialog__over">{over}</p>
      {title}
    </div>
  );
}
