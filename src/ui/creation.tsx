// The creation step shell and its parts (docs/06 Components: Creation step shell, Option row pick variant, Score
// tiles, Adjust tiles, Scores strip, Fit line; design/rulings/m5b-0c-creation-rebuild-2026-11-01.md cr-1, cr-2, cr-5,
// cr-9, cr-10, cr-11; mockups creation/00–03). Every creation step is built from these and never rebuilds one.
//   CreationStep: in character creation (cw-11, mockup creation/12) Leave (a worded button), "Step N of M" read
//     aloud only (#2402); elsewhere (New campaign) ‹ Back · the title · the counter, as before. Then the why-line with Help me
//     choose · an optional scores strip · the content · a foot in the page's flow with Decide later (absent when
//     required) · the hint · Back · Next (the one accent, always tappable: the step's validator says what's wrong).
//   PickRow: the row's text opens the entry (name · blurb · fit line · source and page); PickButton at its end reads
//     Pick, then Picked ✓ (ct-1); its pick-twice variant (`pickedLabel`, ct-8) reads Specialised ✓✓ on a second Pick.
//     PickTick, the older ✓ slot, is campaign set-up's Pack row lead only.
//   EntryPanel: the entry's full rules under small-caps headings, bullet lines and chips (ct-2), a book's spells one row
//     each (ct-7), with Pick <name> / Picked ✓ at its foot; a sheet on a phone, a panel beside the list on a wide
//     screen (the step lays it out).
//   ScoreTile / AdjustTile: an ability's tile (Adjust: only the rule's button, ct-3); TradeChips: the trades, each ✕
//     undoing that one; ScoresStrip: the scores under the title from the race step on, a capped score's entry the tap
//     to its pop-up (cl-11).
//   StartOverCallout: the setting's start-over rule, offered, never forced. FoldedGroup: "Not open to … · N" with a
//     plus or minus square at its end (cw-11). CreationLeave: the Leave a creation host hands its steps.
//   DerivedFields: the layout's `fill` fields, read-only, in a FoldedGroup (cr-12). StepField: a labelled input.
//   PickGroup: a heading with its count over pick rows (First spells, Gear, Languages, Weapon skills). OtherRow: Other…, a
//   typed entry the list doesn't have, with an optional note (cr-15, cr-17). ReviewSections: the review's read-only
//   cards, each with a small Change button back to its step (cr-18, cw-11).
import { createContext, Fragment, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { BackButton, BookPopUpScope, BookTypeScope, Dialog, SheetScope, useStackedFeet } from './Dialog.tsx';
import { onFonts, wordWidths } from './wordWidths.ts';
import { DiceWords, DieGlyph, dieOf, RollRow } from './dice.tsx';
import { Icon, type IconName } from './icons.tsx';
import { MenuItem } from './MoreMenu.tsx';
import { blurbsOf, ButtonRow, CloseButton, GuidedInstruction, HelpMeChoose, HelpWords, OptionRow, SkeletonRows, StatTile, StepCounter, TapValue, TypedStepper, WarningLine, WarningSign } from './parts.tsx';
import type { SetIconName } from './iconSet.ts';
import { useRefusal } from './refusal.tsx';
import { plainLinks, textRuns } from '../modules/library/linkMarks.ts';
import { nameFromWords } from '../modules/library/namesakes.ts';
import type { RuleTextBlocks } from '../modules/library/ruleText.ts';
import type { TableOf } from '../modules/expedition/placeRules.ts';
import { BookBlocks, BookWords, type BookLinks } from './BookBlocks.tsx';
import { InStyle, StyledWords } from './BookMarks.tsx';
import { BookTable } from './BookTable.tsx';
import { RuleText } from './RuleText.tsx';
import { StepWords } from './StepWords.tsx';
import { SectionHeading } from './SectionHeading.tsx';
import { SmallName } from './SmallName.tsx';
import { entryHasMore, type EntryContent } from './entryHasMore.ts';
import './creation.css';

export { BookTable };

export interface FitPart {
  text: string;
  strong?: boolean;
  /** The book's word on a pair of kindred and class ("Rare"; lrs-4): in ink, on a line of its own. */
  word?: boolean;
  /** A warning (plan final drafts A4): the warning sign and the words, bold in the warning colour, on a line of its own. */
  warn?: boolean;
}

/**
 * Leave (cw-11): character creation's host hands its steps the way out of creation, and every step's shell shows a
 * worded **Leave** at its top instead of ‹ (Back is in the foot). Without it (New campaign's steps) the shell keeps
 * its ‹ Back: the "‹ ›" removal outside creation waits for its own mockup (the plan's scope checks).
 */
const LeaveContext = createContext<(() => void) | null>(null);
/**
 * The top button's word (follow-up E, nit 4, cw-13): "Leave" until the draft exists, then "Save and leave" (the
 * review's own Save and leave goes: one exit button). The host's steps set it with `useLeaveWord`.
 */
const LeaveWordContext = createContext<{ word: string; claim: (on: boolean) => () => void }>({ word: 'Leave', claim: () => () => {} });

/**
 * The app's own ⋯ items (final draft 9, 2026-11-07): the host hands them in (`ShellMenuItems`), and creation's ⋯ sheet
 * shows them first. `away` marks a leave that goes somewhere else (an item of that menu): the picks are kept through
 * the same path as Save and leave, then the item goes where it goes instead of the host's Leave.
 */
const MenuContext = createContext<{ items: ReactNode; leaveElsewhere: (leave: () => void) => void }>({ items: null, leaveElsewhere: () => {} });

/**
 * The foot's Back word (P22, 2026-11-06): "Back to review" on a step opened from the review, else "Back". The host's
 * steps set it with `useBackWord`; null is the plain "Back".
 */
const BackWordContext = createContext<{ word: string | null; setWord: (word: string | null) => void }>({ word: null, setWord: () => {} });

/** At the top of every step and of the review (#672, sb-2): the GM's note, until a character that was sent back goes again. */
const StepNoteContext = createContext<ReactNode>(null);

/**
 * The book's type (dec-10 S2; cs-1, ts-1 to ts-3): what it holds, and the pop-ups opened from it, are drawn in the
 * book's faces (`.book-type`, creationType.css). Creation's host (`CreationLeave`) uses it; so do the gallery's creation
 * specimens drawn without the host. It adds no box of its own. With `popUps` (the Player tab; tfb-1, row C8) every
 * pop-up opened from it is one of the book's pop-ups too (`BookPopUpScope`): the red heading over its own buttons.
 */
export function BookType({ children, popUps = false }: { children: ReactNode; popUps?: boolean }) {
  const host = (
    <BookTypeScope.Provider value>
      <div className="book-type book-type--host">{children}</div>
    </BookTypeScope.Provider>
  );
  return popUps ? <BookPopUpScope.Provider value>{host}</BookPopUpScope.Provider> : host;
}

/** What a leave saves first, given by the screen that holds it (`LeaveKeeps`): false when it could not, already said. */
type KeepOnLeave = () => Promise<boolean>;
/** `give` takes that save, `none` says that nothing is left to keep, `savingRef` holds whether the open step's own save runs, `keeping` whether the leave's does. */
const KeepOnLeaveContext = createContext<{ give: (keep: KeepOnLeave) => () => void; none: () => void; savingRef: { current: boolean }; keeping: boolean }>({ give: () => () => {}, none: () => {}, savingRef: { current: false }, keeping: false });

/** While on screen, `keep` runs before creation is left (#2653): Save and leave waits for it, an item of the app's menu doesn't. */
export function LeaveKeeps({ keep }: { keep: KeepOnLeave }) {
  const { give, none } = useContext(KeepOnLeaveContext);
  // Before the paint, as the step's save ends: a leave that waited for it finds the picks still to keep.
  useLayoutEffect(() => give(keep), [give, keep]);
  useEffect(() => none, [none]);
  return null;
}

export function CreationLeave({ onLeave, menu = null, note = null, children }: { onLeave: () => void; menu?: ReactNode; /** Stands at the top of every step: the GM's note on a character that was sent back (#672). */ note?: ReactNode; children: ReactNode }) {
  // "Save and leave" while any step claims something is kept (a draft, or picks on this device); else "Leave". One
  // item, never both (final draft 9).
  const [claims, setClaims] = useState(0);
  const [backWord, setBackWord] = useState<string | null>(null);
  const away = useRef(false);
  const keeps = useRef<KeepOnLeave | null>(null);
  const [keeping, setKeeping] = useState(false);
  const keepingNow = useRef(false);
  // An item of the menu was tapped while a leave still kept the picks: that item goes, not the leave.
  const elsewhere = useRef(false);
  // One save at a time: beside the open step's own, a background's gear would go in twice.
  const savingRef = useRef(false);
  // A save that failed was said once: the next Save and leave tries again, and leaves either way, until all is kept.
  const saidOnce = useRef(false);
  const none = useCallback(() => {
    saidOnce.current = false;
  }, []);
  const giveKeep = useCallback((keep: KeepOnLeave) => {
    keeps.current = keep;
    return () => {
      if (keeps.current === keep) keeps.current = null;
    };
  }, []);
  const claim = useCallback((on: boolean) => {
    if (!on) return () => {};
    setClaims((n) => n + 1);
    return () => setClaims((n) => n - 1);
  }, []);
  /** Runs a step's leave (it keeps the picks) with the host's navigation skipped: the menu item goes elsewhere. */
  const leaveElsewhere = useCallback((stepLeave: () => void) => {
    away.current = true;
    try {
      stepLeave();
    } finally {
      away.current = false;
    }
  }, []);
  // The host's Leave, skipped when the leave goes elsewhere (an item of the app's menu, which navigates itself).
  const leave = () => {
    if (away.current) {
      away.current = false;
      if (keepingNow.current) elsewhere.current = true;
      else void keeps.current?.().catch(() => false);
      return;
    }
    if (keepingNow.current) return;
    if (!keeps.current && !savingRef.current) return onLeave();
    keepingNow.current = true;
    elsewhere.current = false;
    setKeeping(true);
    void (async () => {
      // The step's own save first (its Next was tapped); then what is left to keep, as that save leaves it.
      // At least one turn: the menu it was tapped in has closed, so a refusal isn't said from a button that goes.
      do await new Promise((next) => setTimeout(next, savingRef.current ? 50 : 0));
      while (savingRef.current);
      const kept = !keeps.current || (await keeps.current().catch(() => false));
      const go = kept || saidOnce.current;
      saidOnce.current = !go;
      keepingNow.current = false;
      setKeeping(false);
      if (go && !elsewhere.current) onLeave();
    })();
  };
  const keepOnLeave = useMemo(() => ({ give: giveKeep, none, savingRef, keeping }), [giveKeep, none, keeping]);
  return (
    <LeaveContext.Provider value={leave}>
      <KeepOnLeaveContext.Provider value={keepOnLeave}>
      <MenuContext.Provider value={{ items: menu, leaveElsewhere }}>
      <LeaveWordContext.Provider value={{ word: claims > 0 ? 'Save and leave' : 'Leave', claim }}>
        <BackWordContext.Provider value={{ word: backWord, setWord: setBackWord }}>
          {/* Every pop-up in creation is a Sheet (final drafts A7), and creation is drawn in the book's type (dec-10 S2). */}
          <SheetScope.Provider value>
            <StepNoteContext.Provider value={note}>
              <BookType>{children}</BookType>
            </StepNoteContext.Provider>
          </SheetScope.Provider>
        </BackWordContext.Provider>
      </LeaveWordContext.Provider>
      </MenuContext.Provider>
      </KeepOnLeaveContext.Provider>
    </LeaveContext.Provider>
  );
}

/**
 * Claims "Save and leave" while the caller is on screen and has something kept (the draft exists, or guided creation
 * kept a pick on this device); with no claim the word is "Leave".
 */
export function useLeaveWord(word: string) {
  const { claim } = useContext(LeaveWordContext);
  useEffect(() => claim(word === 'Save and leave'), [word, claim]);
}

/** Sets the foot's Back word while the caller is on screen ("Back to review", P22); back to plain "Back" when it goes. */
export function useBackWord(word: string | null) {
  const { setWord } = useContext(BackWordContext);
  useEffect(() => {
    setWord(word);
    return () => setWord(null);
  }, [word, setWord]);
}

/** The host's Leave, for a step that does something first (guided creation keeps its picks, cw-13). */
export function useCreationLeave(): (() => void) | null {
  return useContext(LeaveContext);
}

/**
 * Gives the bar's title a row of its own under Back and ⋯ where its longest word is wider than the room between them
 * (#2402: a long name with Larger text on a phone), so a name wraps between its words. Measured as a pop-up's foot is.
 */
function useTitleRow(bar: RefObject<HTMLElement | null>, title: string) {
  useLayoutEffect(() => {
    const el = bar.current;
    const words = el?.querySelector<HTMLElement>('.creation-step__title');
    if (!el || !words) return;
    let open = true;
    let width = -1;
    let drawn = '';
    const measure = () => {
      if (!open) return;
      width = el.clientWidth;
      el.classList.remove('creation-step__bar--title-row');
      const room = words.getBoundingClientRect().width;
      el.classList.add('creation-step__bar--measure');
      const longest = words.getBoundingClientRect().width;
      el.classList.remove('creation-step__bar--measure');
      // The part of a pixel is the browser's own rounding.
      el.classList.toggle('creation-step__bar--title-row', longest > room + 0.05);
      drawn = wordWidths([words]);
    };
    measure();
    // Its height is its own doing (the title's row): only another width asks again.
    const again = () => {
      if (el.clientWidth !== width) measure();
    };
    const size = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(again) : null;
    size?.observe(el);
    // Safari tells of many loads that change no word: each measure lays the whole page out twice.
    const fontsDone = onFonts(() => {
      if (open && wordWidths([words]) !== drawn) measure();
    });
    return () => {
      open = false;
      size?.disconnect();
      fontsDone();
    };
  }, [bar, title]);
}

/**
 * Creation's app bar (final drafts A1; 106-1): ← Back at the left, the title centred, ⋯ at the right holding the app's
 * menu, then Leave or Save and leave. The steps' own, and the shop's of the Gear step (106-4b). With no host to leave
 * (`CreationLeave`), no ⋯.
 */
export function CreationBar({ title, titleId, onBack, backTo, onLeave, actions }: { /** Icons before ⋯: Messages and the Log on the review that the GM sent back (#2501). */ actions?: ReactNode; title: string; titleId?: string; onBack: () => void; /** Where Back goes, said to a screen reader: "the list" is "Back to the list". */ backTo?: string; onLeave?: (() => void) | undefined }) {
  const hostLeave = useContext(LeaveContext);
  const leave = hostLeave ? (onLeave ?? hostLeave) : null;
  const leaveWord = useContext(LeaveWordContext).word;
  const shell = useContext(MenuContext);
  const [menuOpen, setMenuOpen] = useState(false);
  const bar = useRef<HTMLElement>(null);
  useTitleRow(bar, title);
  /**
   * A tap inside creation's ⋯ sheet (final draft 9): a setting that stays on screen (theme, text size: pressed
   * buttons) leaves it open; any other item leaves creation, so the picks are kept first through Save and leave's own
   * path (the step's leave), then the item goes where it goes.
   */
  const onMenuTap = (event: MouseEvent<HTMLDivElement>) => {
    const tapped = (event.target as HTMLElement).closest('button');
    if (!tapped || tapped.hasAttribute('aria-pressed') || tapped.hasAttribute('data-close') || tapped.closest('.creation-menu__leave')) return;
    if (leave) shell.leaveElsewhere(leave);
    setMenuOpen(false);
  };
  // ⋯ opens a Sheet (final draft 9, pattern 13): the app's menu, a divider, then Leave or Save and leave.
  const more = leave && (
    <button type="button" className="creation-step__icon" aria-label="More" aria-haspopup="dialog" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
      <span aria-hidden="true" className="creation-step__more">
        ⋯
      </span>
    </button>
  );
  return (
    <>
      <header ref={bar} className={`creation-step__bar creation-step__bar--app${actions ? ' creation-step__bar--actions' : ''}`}>
        <BackButton to={backTo} onBack={onBack} />
        <h1 id={titleId} className="creation-step__title creation-step__title--centred">
          {title}
        </h1>
        {actions ? (
          <span className="creation-step__bar-actions">
            {actions}
            {more}
          </span>
        ) : (
          more
        )}
      </header>
      {menuOpen && leave && (
        <Dialog label="More" onClose={() => setMenuOpen(false)}>
          <div className="creation-menu" onClickCapture={onMenuTap}>
            {shell.items}
            <div className="more-menu__section more-menu__section--items creation-menu__leave">
              <MenuItem
                icon="sign-out"
                sub={leaveWord === 'Save and leave' ? 'Your picks are kept on this device' : undefined}
                onClick={() => {
                  setMenuOpen(false);
                  leave();
                }}
              >
                {leaveWord}
              </MenuItem>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** The shell. The foot's Next is always tappable; `onNext` runs the step's check and says what's wrong. */
export function CreationStep({
  title,
  counter,
  why,
  help,
  helpChoices,
  helpExtra,
  intro,
  onBack,
  strip,
  panel,
  children,
  decideLater,
  footExtra,
  hint,
  nextLabel = 'Next',
  waitWords,
  onNext,
  busy: stepBusy = false,
  wide,
  backOnFirst = false,
  backInFoot = false,
  onLeave,
  stop = false,
  nextAccent = true,
  footQuiet,
  unchanged = false,
  waitsOnline = false,
  roll,
  skipped = false,
  barActions,
}: {
  title: string;
  /** "Step N of M", in character creation read aloud only (#2402); left out where the step opens on its own (the review's Gear, m5b-0c slice 5; the To finish card). */
  /** `of` null: no total yet ("Step 2"; ruled B 2026-11-05: none before the class is picked). */
  counter?: { at: number; of: number | null; note?: string };
  /** The step's one line; Adjust scores' lead names the prime in bold (final draft 1). */
  why: ReactNode;
  /** The book's own words on the step, in ink, in place of `why` (#2492). */
  intro?: ReactNode;
  /** The step's Roll row (final drafts A2), between the line and Help me choose (final draft 1). */
  roll?: ReactNode;
  /** The pack's help, else the app's own (cr-6); null hides the link (only when there are no choices either). */
  help: string | null;
  helpChoices?: { name: string; blurb: string }[];
  /** Inside Help me choose, after its words (R3-7: the prime experience table). */
  helpExtra?: ReactNode;
  onBack: () => void;
  /** The scores strip (cr-10), from the race step on. */
  strip?: ReactNode;
  /** An entry's full rules beside the list on a wide screen (an EntryPanel). */
  panel?: ReactNode;
  children: ReactNode;
  /** Decide later (quiet); absent when the step is required or the choice decides the steps. */
  decideLater?: { label?: string; onPick: () => void };
  /** Quiet actions in the foot before the hint (set-up: Import a file…, Reset to the books' defaults; lr-5, lr-6). */
  footExtra?: ReactNode;
  /** What's picked, or what Next needs: "Bog folk picked", "CHA is missing". */
  hint: ReactNode;
  /**
   * The hint says what stops Next (proposal mockup creation/13, the footer's unmet line): "▲" before it, in the warning
   * colour and bold, so it reads by shape and words, never colour alone. Next stays tappable.
   */
  stop?: boolean;
  nextLabel?: string;
  /** Said in place of `nextLabel` while it goes ("Sending…"): the button keeps the width of its own words (#2401). */
  waitWords?: string | undefined;
  onNext: () => void;
  busy?: boolean;
  /** The Scores step: wide enough for three roomy score tiles on an iPad's landscape row (3 + 3, ct3-2). */
  wide?: boolean;
  /** Back in the foot on the first step too: a step opened from the review (its Back returns there). */
  backOnFirst?: boolean;
  /**
   * Back in the foot outside creation too, beside Next: a step opened in a pop-up of its own (the Expertise pop-up from
   * To finish and the GM's Move points; mockup december/29 X5, G-208 flag 2, Francis 2026-11-20). It is the bar's ‹:
   * onBack closes without saving.
   */
  backInFoot?: boolean;
  /** Leave with something done first (guided creation keeps its picks on the device, cw-13); only inside creation. */
  onLeave?: () => void;
  /**
   * The accent follows the ask (final drafts A8): false while the step's one ask is a Pick not yet made (the default
   * Pick carries the accent then); Next is plain until it moves the player on.
   */
  nextAccent?: boolean;
  /**
   * The review's foot (final drafts D; cs-36): quiet buttons before Next (Start over, Save and leave), a fragment of
   * buttons. On a phone these are halves of one row and Next has the row under them; the foot's Back is left to the bar's ←.
   */
  footQuiet?: ReactNode;
  /** A step opened from the review with nothing changed (P22): Next reads Back to review too. */
  unchanged?: boolean;
  /**
   * The step's Next saves to the campaign (final drafts F, mockup creation/final/08): offline, a line at the top with
   * the sign says so, and Next is plain and repeats it when tapped (never disabled). Steps kept on the device leave it out.
   */
  waitsOnline?: boolean;
  /**
   * A step skipped (nothing to choose now) and reached by Back (23-H3; L5, approved by Francis 2026-11-27 with two fixes):
   * its line in ink at body size, and the hint at the left of Back and Next on one row, a phone too (`creation-step--skipped`).
   */
  skipped?: boolean;
  /** Icons before ⋯ in creation's bar (the review that the GM sent back, #2501). */
  barActions?: ReactNode;
}) {
  const id = useId();
  const hostLeave = useContext(LeaveContext);
  const note = useContext(StepNoteContext);
  const leave = hostLeave ? (onLeave ?? hostLeave) : null;
  const leaveWord = useContext(LeaveWordContext).word;
  // Save and leave waits for the step's own save, and the step's saves wait while it keeps the picks: one at a time.
  const { savingRef, keeping } = useContext(KeepOnLeaveContext);
  const busy = stepBusy || keeping;
  useLayoutEffect(() => {
    if (!stepBusy) return;
    savingRef.current = true;
    return () => {
      savingRef.current = false;
    };
  }, [savingRef, stepBusy]);
  // "Back to review" on a step opened from the review (P22); else "Back", read as "Back to the step before".
  const backWord = useContext(BackWordContext).word;
  // The foot's Back: on every step after the first; in creation also on a step with no counter (opened on its own from
  // the review or the sheet) and where asked, since the top row has no ‹ any more (cw-11).
  const footBack = !footQuiet && (backInFoot || (counter ? counter.at > 1 : !!leave) || (!!leave && backOnFirst));
  // A step opened from the review says so where the counter would be (final drafts D, P22).
  const fromReview = !counter && backWord === 'Back to review';
  // In character creation the number is for a screen reader alone (Francis, 2026-12-29, #2402); set-up's bar shows it.
  const count = counter ? (
    <StepCounter spoken={!!leave}>
      {counter.of === null ? `Step ${Math.max(counter.at, 1)}` : `Step ${Math.min(Math.max(counter.at, 1), counter.of)} of ${counter.of}`}
      {counter.note ? `, ${counter.note}` : ''}
    </StepCounter>
  ) : fromReview ? (
    <StepCounter>From the review</StepCounter>
  ) : null;
  // Opened from the review: its Back is a long word, so the foot's two pairs are two rows on an upright tablet too (#2492).
  const rows = fromReview ? ' dialog__actions--rows' : '';
  const nextWords = fromReview && unchanged ? 'Back to review' : nextLabel;
  const nextIcon = nextIconOf(nextWords);
  // Opened from the review and nothing changed (22-G4, a fix): one "Back to review", not two; it is Next's (the step
  // finishes as it always did, then the review), and the bar's arrow is still the way back without it. The foot says
  // "Nothing changed".
  const oneWayBack = fromReview && unchanged;
  const online = useOnline();
  const offline = waitsOnline && !online;
  // Offline, Next says why from the button (page 92 part 2, 92-8), not in a toast.
  const { tip, refuse } = useRefusal();
  // The foot is a pop-up's foot: equal parts, and smaller words, then a list, where they do not fit (prt-6; #2401).
  const foot = useRef<HTMLDivElement>(null);
  useStackedFeet(foot);
  // Each step opens at its top (the second test, 2026-11-02): a long step scrolled down must not leave the next one
  // opening half-way. Runs when the step appears and whenever the shell is reused for another step.
  const at = counter?.at;
  useEffect(() => {
    window.scrollTo?.({ top: 0 });
  }, [title, at]);
  // Help me choose, with something to say (its button is not there without).
  const blurbs = blurbsOf(helpChoices);
  const helps = !footExtra && (!!help || !!helpExtra || blurbs.length > 0);
  const [helpOpen, setHelpOpen] = useState(false);
  // The foot's line: what is left, or why Next waits.
  const footHint = (
    <p className={`creation-step__hint${(stop || offline) && !busy ? ' creation-step__hint--stop' : ''}`} role="status" aria-label="Step status">
      {busy ? 'Saving…' : offline ? <WarningLine>Offline. Next waits for the connection</WarningLine> : stop ? <WarningLine>{hint}</WarningLine> : oneWayBack ? 'Nothing changed' : hint}
    </p>
  );

  return (
    // data-creation marks character creation on screen (after-test A12): the app holds a new version until it's closed.
    <section className={`creation-step${panel ? ' creation-step--split' : wide ? ' creation-step--wide' : ''}${skipped ? ' creation-step--skipped' : ''}`} aria-labelledby={`${id}-title`} data-creation={leave ? 'open' : undefined}>
      {leave ? (
        <CreationBar title={title} titleId={`${id}-title`} onBack={footBack || footQuiet ? onBack : leave} onLeave={onLeave} actions={barActions} />
      ) : (
        <header className="creation-step__bar">
          <button type="button" className="button-quiet creation-step__back" aria-label="Back" onClick={onBack}>
            <span aria-hidden="true">‹</span>
          </button>
          <h1 id={`${id}-title`} className="creation-step__title">
            {title}
          </h1>
          {count}
        </header>
      )}
      {offline && (
        // Offline (final drafts F): the first thing on the screen, the sign and what it means; the screen stays usable.
        <div className="creation-offline" role="status">
          <WarningLine>You're offline</WarningLine>
          <span className="creation-offline__line">{OFFLINE_LINE}</span>
        </div>
      )}
      {leave && counter && count}
      {/* "From the review" over the scores line; on a tablet it stands at that line's right end (106-1). */}
      {(strip || (leave && fromReview)) && (
        <div className="creation-step__line">
          {leave && fromReview && count}
          {strip}
        </div>
      )}
      {leave && note}
      <div className="creation-step__why">
        {/* No empty line (a trait list without notes has only its Roll row; Design on #570). */}
        {intro ? <div className="creation-step__intro">{intro}</div> : why ? <GuidedInstruction>{why}</GuidedInstruction> : null}
        {roll}
        {/* New campaign's steps keep it here: their foot has a button of its own (`footExtra`). */}
        {footExtra && <HelpMeChoose help={help} choices={helpChoices} extra={helpExtra} />}
      </div>
      <div className="creation-step__main">
        <div className="creation-step__content">{children}</div>
        {panel && <div className="creation-step__side">{panel}</div>}
      </div>
      {/* The foot (ex-4, ex-9; G-208, Francis 2026-11-20): what is left on its own line, then Decide later, Help me
          choose, Back and Next on one line, on a phone two rows of halves (#2492); a skipped step's hint sits at the left
          of that line (23-H3, L5). The review's
          stacked foot keeps its own (cs-36). A foot with an extra
          button (the New campaign steps) keeps its own order: the extra, the hint, then Back and Next (ex-9 rules on
          creation steps only; #1093 review, 3; the look #2525). */}
      <div ref={foot} className={`creation-step__foot${footQuiet ? ' creation-step__foot--stacked' : ''}${footExtra ? ' creation-step__foot--extra' : ''}`}>
        {!footExtra && footHint}
        {/* Decide later and Help me choose, at the left (Francis, 2026-12-29, #2492): one height and one width. */}
        {(decideLater || helps) && (
          <div className={`dialog__actions dialog__actions--page dialog__actions--aside${rows}`}>
            {decideLater && (
              <button type="button" className="button-secondary creation-step__later" onClick={keeping ? undefined : decideLater.onPick}>
                {decideLater.label ?? 'Decide later'}
              </button>
            )}
            {helps && (
              <button type="button" className="button-secondary creation-step__help" aria-haspopup="dialog" onClick={() => setHelpOpen(true)}>
                <Icon name="info" size={20} />
                Help me choose
              </button>
            )}
          </div>
        )}
        {footExtra}
        {footExtra && footHint}
        {/* Back beside Next on every step after the first (ct3-5); one height and one width for the pair (#2401). */}
        <div className={`dialog__actions dialog__actions--page${skipped ? ' dialog__actions--beside' : ''}${rows} creation-step__actions`}>
          {footBack && !oneWayBack && (
            <button type="button" className="button-secondary creation-step__foot-back" aria-label={backWord ?? (backInFoot && !leave ? 'Back' : 'Back to the step before')} onClick={onBack}>
              {/* #1133 R3-11 (Francis, 2026-12-19): icon left of each word in the foot. */}
              <Icon name="back" size={20} />
              {backWord ?? 'Back'}
            </button>
          )}
          {/* The review's quiet pair before its accent (cs-36): Start over and Save and leave, then Send outermost. */}
          {footQuiet}
          {/* The first step's Back reads Leave and does what Leave does (final drafts A1, cw-13). */}
          {!footBack && !footQuiet && leave && (
            <button type="button" className="button-secondary creation-step__foot-back creation-step__foot-leave" onClick={leave}>
              <Icon name="exit-door" size={20} />
              {leaveWord}
            </button>
          )}
          <button type="button" className={`${nextAccent && !offline && !oneWayBack ? 'button-primary' : 'button-secondary'} creation-step__next`} onClick={offline ? (e) => refuse(OFFLINE_LINE, e.currentTarget) : keeping ? undefined : onNext}>
            {nextIcon && <Icon name={nextIcon} size={20} />}
            {waitWords ? (
              <span className="creation-step__wait" data-own-words={nextWords}>
                {waitWords}
              </span>
            ) : (
              nextWords
            )}
          </button>
        </div>
      </div>
      {helpOpen && helps && (
        // Its words in a pop-up: at the page's top they would be out of sight from the foot (#2492). A pop-up of its own also
        // where the step stands in a sheet (the Expertise pop-up).
        <SheetScope.Provider value={false}>
          <Dialog label="Help me choose" onClose={() => setHelpOpen(false)}>
            <HelpWords help={help} blurbs={blurbs} />
            {helpExtra}
          </Dialog>
        </SheetScope.Provider>
      )}
      {tip}
    </section>
  );
}

/**
 * The foot's forward button's icon, by its words (#1133 R3-11, Francis 2026-12-19): Next goes on (chevron), Done ends
 * (check-mark), Back to review goes back. Other words (Send to the GM, Create campaign) have none in the advice: none.
 */
export function nextIconOf(words: string): IconName | SetIconName | null {
  if (words === 'Done') return 'check-mark';
  if (words === 'Back to review') return 'back';
  if (words === 'Next' || words.startsWith('Next:')) return 'chevron';
  return null;
}

/** What being offline means on a step that saves (final drafts F, mockup creation/final/08). */
export const OFFLINE_LINE = "Nothing is saved until you're back: keep this screen open, then try again.";

/** Whether the device is online, following the browser's online and offline events (final drafts F). */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    // A connection that went or came between the first draw and this line sent its event to nobody: look once more. It
    // follows the browser's own state, and draws nothing again when nothing happened.
    (navigator.onLine === false ? off : on)();
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

/** How long a load may take before its skeleton shows (final drafts F): a quick load never flashes one. */
export const LOADING_DELAY_MS = 300;

/**
 * Loading a step (final drafts F, mockup creation/final/08): a line saying what's loading, then skeleton rows in the
 * list's shape (hidden from a screen reader, which hears the line). Both wait `delay` ms (300 by default; the creation
 * follow-up): until then the space stays empty and busy, so a quick load shows nothing at all.
 */
export function CreationLoading({ line, delay = LOADING_DELAY_MS }: { line: string; delay?: number }) {
  const [shown, setShown] = useState(delay <= 0);
  useEffect(() => {
    if (delay <= 0) return;
    const timer = window.setTimeout(() => setShown(true), delay);
    return () => window.clearTimeout(timer);
  }, [delay]);
  if (!shown) return <section className="creation-step creation-loading" aria-busy="true" />;
  // In the book's type, as the steps are (cs-48).
  return (
    <BookType>
      <section className="creation-step creation-loading" aria-busy="true">
        <p className="creation-loading__line" role="status">
          {line}
        </p>
        <div aria-hidden="true">
          <SkeletonRows rows={4} label={line} />
        </div>
      </section>
    </BookType>
  );
}

/**
 * An average stepper's state (final drafts A5): the text in the box, and whether the player has **touched** it. It
 * starts at the average (a value the dice can make) and untouched; any step or typing touches it for good, even back
 * to the average (a flag, never a comparison of values). `step` is the dice's multiplier (10 for "3d6 x 10").
 */
export function useAverageField({ average, step = 1, text: startText, touched: startTouched = false }: { average: number; step?: number; text?: string; touched?: boolean }) {
  const [text, setText] = useState(startText ?? String(average));
  const [touched, setTouched] = useState(startTouched);
  const value = /^\s*-?\d+\s*$/.test(text) ? Number.parseInt(text, 10) : null;
  return {
    text,
    touched,
    value,
    onChange: (next: string) => {
      setTouched(true);
      setText(next);
    },
    onStep: (by: 1 | -1) => {
      setTouched(true);
      setText(String((value ?? average) + by * step));
    },
  };
}

/**
 * The average stepper (final drafts A5; std-25): a typed stepper prefilled with the average. Untouched, nothing shows
 * that it is the average: the number has a typed one's look, and a screen reader hears that it starts there. The caller
 * keeps the state (`useAverageField`) and the record's touched flag, which the review and the GM's card read ("the
 * average, not rolled").
 */
export function AverageStepper({
  id,
  label,
  text,
  touched,
  caption,
  onChange,
  onStep,
  wide = false,
  untouchedLine = '',
}: {
  id: string;
  label: string;
  text: string;
  touched: boolean;
  /** The line while untouched: what the average gives, when the field has a sum (hit points, coin). */
  untouchedLine?: ReactNode;
  /** The field's caption once touched ("+1 to hit and damage up close"); '' for none. */
  caption: ReactNode;
  onChange: (text: string) => void;
  onStep: (by: 1 | -1) => void;
  wide?: boolean;
}) {
  const line = touched ? caption : untouchedLine;
  return (
    <span className="average-stepper">
      <TypedStepper id={id} label={label} value={text} onChange={onChange} onStep={onStep} describedBy={[!touched && `${id}-average`, line && `${id}-line`].filter(Boolean).join(' ') || undefined} wide={wide} />
      {!touched && (
        <span className="visually-hidden" id={`${id}-average`}>
          Starts at the average.
        </span>
      )}
      {line && (
        <span id={`${id}-line`} className="average-stepper__line">
          {line}
        </span>
      )}
    </span>
  );
}

/** The fit line's words, the unmet number set apart in bold (never colour alone). */
export function FitLine({ parts }: { parts: FitPart[] }) {
  if (parts.length === 0) return null;
  return (
    <span className="pick-row__fit">
      {parts.map((p, n) =>
        p.warn ? (
          <span key={n} className="pick-row__warn">
            <WarningLine>{p.text}</WarningLine>
          </span>
        ) : p.word ? (
          <span key={n} className="pick-row__word">
            {p.text}
          </span>
        ) : p.strong ? (
          <strong key={n}>{p.text}</strong>
        ) : (
          // A die the line names carries its glyph (ds-3; cs-5: "Might 15, d8, +5% experience").
          <DiceWords key={n}>{p.text}</DiceWords>
        ),
      )}
    </span>
  );
}

/**
 * The ✓ slot (cr-5): a 44 px checkbox that picks in one tap. Kept for campaign set-up's Pack row `lead` (lr-5);
 * creation's pick rows use PickButton since the second test (ct-1).
 */
export function PickTick({ name, picked, onPick }: { name: string; picked: boolean; onPick: () => void }) {
  return (
    <button type="button" className={`pick-row__tick${picked ? ' pick-row__tick--on' : ''}`} role="checkbox" aria-checked={picked} aria-label={`Pick ${name}`} onClick={onPick}>
      <span aria-hidden="true">{picked ? '✓' : ''}</span>
    </button>
  );
}

/**
 * The pick on a row (ct-1, ruled 2026-11-02): a 44 px button reading Pick, then Picked ✓ with the pressed look (ink
 * fill). With the row's tinted band and ink edge that makes three cues, never colour alone. A screen reader hears
 * "Pick <name>" and its state as a checkbox's; with `pickedSpoken` (the twice-picked mark, 2026-11-13) it hears
 * "Pick <name>, picked twice" once picked.
 */
export function PickButton({
  name,
  picked,
  pickedLabel,
  pickedSpoken,
  onPick,
  again = false,
  price,
}: {
  name: string;
  picked: boolean;
  /** What the pick costs (a kit; Francis, 2026-12-28): two coins and the price in place of "Pick", said after the name. */
  price?: string | undefined;
  pickedLabel?: string;
  /** Said after the name once picked, for a mark a screen reader can't read ("picked twice" for ✓✓). */
  pickedSpoken?: string;
  onPick: () => void;
  again?: boolean;
}) {
  return (
    // Never the accent (R3-9, 2026-11-08: plain Pick on every row, Next the screen's one accent). A row that can be
    // picked again (R3-8) says so to a screen reader once picked: "Pick another <name>".
    <button type="button" className="button-secondary pick-row__pick" role="checkbox" aria-checked={picked} aria-label={`Pick ${again && picked ? 'another ' : ''}${name}${price ? `, ${price}` : ''}${picked && pickedSpoken ? `, ${pickedSpoken}` : ''}`} onClick={onPick}>
      {picked ? (
        (pickedLabel ?? 'Picked ✓')
      ) : price ? (
        <PriceWords price={price} />
      ) : (
        'Pick'
      )}
    </button>
  );
}

/** A price as a button's words: two coins and the sum (std-18). */
function PriceWords({ price }: { price: string }) {
  return (
    <span className="pick-row__price">
      <Icon name="two-coins" size={24} />
      {price}
    </span>
  );
}

/** A name longer than this lets the Pick button wrap under it (after-test A6); a shorter one keeps it beside the name. */
export const LONG_PICK_NAME = 32;

/** Option row, pick variant (ct-1): the row's text opens the entry; the Pick button at the end picks. */
export function PickRow({
  name,
  blurb,
  fit,
  source,
  from,
  picked,
  pickedLabel,
  pickedSpoken,
  onPick,
  onOpen,
  entry,
  closed,
  given = false,
  times = 0,
  onPutBack,
  price,
  note,
  words,
  tableOf,
  tile = false,
}: {
  name: string;
  blurb?: string;
  /**
   * The **book's words** variant (#2492): what the book says of this choice, whole, under its name; the row's own lines
   * stand under them at the tile's foot, below a thin line. The tile holds all there is, so it has no ⓘ and opens nothing.
   */
  words?: RuleTextBlocks;
  /**
   * The **tile to pick** (std-40; #2500: an alignment): the name opens the book's whole text, with no ⓘ, and says to a screen
   * reader that it opens; Pick picks and opens nothing.
   */
  tile?: boolean;
  /** The tables those words name by id (`tablesOf`). */
  tableOf?: TableOf;
  /**
   * The **note** line (cl-5, cl-14; frame 63-B1): a taken kit's notes under its lines, "Note: <notes>" with "Note:" in
   * bold, in ink, not muted (something to act on). Left out: no line.
   */
  note?: string;
  /** A kit's price, in its Pick button until it is picked (106-4a; `PickButton`): "20 silver"; left out when it is free. */
  price?: string;
  /**
   * The **count** variant (R3-8, a pick-up-to-N table): how many times the row is picked. Past one the button reads
   * "Picked ×2" (×3…) and Pick adds one more; with `onPutBack`, a − square beside it puts one back.
   */
  times?: number;
  /** The count variant's − square: puts one back. */
  onPutBack?: () => void;
  fit?: FitPart[];
  /** "Fen rules · p. 12". */
  source?: string;
  /**
   * The pack's short name as the row's quiet last line, after the description ("From Fen rules"), only when another pack has an entry of the
   * same kind and name (sn-1, plan dec-1-creation 1d as the lead corrected it; `namesakeSource`). Left out: as ever.
   */
  from?: string | null;
  picked: boolean;
  /** The picked button's words when not "Picked ✓": the pick-twice variant's "Specialised ✓✓" (ct-8). */
  pickedLabel?: string;
  /** Said after the name once picked (`PickButton`): the twice-picked mark's "picked twice" (pf-16, 2026-11-13). */
  pickedSpoken?: string;
  /** The Pick button: picks, or unpicks when picked. */
  onPick: () => void;
  /** The row's text: opens the entry's full rules (the same button at its foot). Left out (an alignment, with no entry), the text picks too. */
  onOpen?: () => void;
  /**
   * What `onOpen` opens (cef-9): an entry with nothing beyond its short line (`entryHasMore`) leaves the row with no ⓘ,
   * its name and lines as text, not a button; Pick picks. A closed row keeps
   * its ⓘ: its entry says why and asks the GM. Left out: the ⓘ as ever.
   */
  entry?: EntryContent;
  /** Not allowed (cw-8): full contrast, no Pick button; the row's text taps through to `onOpen ?? onPick`, which explains. */
  closed?: boolean;
  /**
   * Given (final drafts D, mockup creation/final/04): what the kindred or class gives, marked by the Selected wash and
   * the word **Given** where the Pick would be; no button. The text still opens the entry (or says where it comes from).
   */
  given?: boolean;
}) {
  // A same-named entry's source names it to a screen reader's Pick (sn-1): "Pick Lantern Warden (from Fen rules)".
  const fullName = `${name}${nameFromWords(from)}`;
  // Inside creation (dec-10 A; cs-3, cs-5) the row's short lines run under it at its full width, outside the name's
  // button but said with it, and a tap on them opens the entry as the name does; elsewhere they stay in the button.
  const creation = useContext(BookTypeScope);
  const linesId = useId();
  const lines = (
    <>
      {blurb && <span className="pick-row__blurb"><StyledWords>{blurb}</StyledWords></span>}
      {fit && fit.length > 0 && <FitLine parts={fit} />}
      {note && (
        <span className="pick-row__note">
          <strong>Note:</strong> <StyledWords>{note}</StyledWords>
        </span>
      )}
      {source && <span className="pick-row__source">{source}</span>}
      {/* The row's last line, in the smallest size (Francis, from the picture, 2026-11-12). */}
      {from && <span className="pick-row__from">From {from}</span>}
    </>
  );
  const hasLines = !!(blurb || (fit && fit.length > 0) || note || source || from);
  // An entry with nothing more to read (cef-9): no ⓘ and nothing to open; the name and lines are text.
  const nothingMore = !!words || (!!onOpen && !!entry && !closed && !entryHasMore(entry));
  const open = onOpen ?? onPick;
  // The name's button and the Pick: Pick sits beside the name (after-test A6); a row with the takes mark (`pickedSpoken`,
  // ✓✓✓…) lets it drop under the name, at the right, only once its ticks no longer leave the name room (pick-row--takes;
  // pf-16, as #671 approved). Outside creation a long name also lets it wrap under.
  const head = (
    <>
      {nothingMore ? (
        <span className="pick-row__body pick-row__body--text">
          <span className="pick-row__name">
            {name}
          </span>
          {!creation && lines}
        </span>
      ) : (
        // Without an entry the text is a second target for the same pick: hidden from a screen reader (the button names it).
        <button
          type="button"
          className="pick-row__body"
          onClick={open}
          {...(onOpen ? (tile ? { 'aria-haspopup': 'dialog' as const } : {}) : { tabIndex: -1, 'aria-hidden': true })}
          {...(creation && hasLines && onOpen ? { 'aria-describedby': linesId } : {})}
        >
          <span className="pick-row__name">
            {/* ⓘ, right after the name, marks one that opens its entry (cw-11); a row with no entry has none. */}
            {name}
            {onOpen && !tile && <Icon name="info" size={20} />}
          </span>
          {!creation && lines}
        </button>
      )}
      {given ? (
        <span className="pick-row__given">Given</span>
      ) : (
        !closed && (
          <span className="pick-row__picks">
            {picked && onPutBack && (
              <button type="button" className="button-secondary pick-row__less" aria-label={`Put back one ${fullName}`} onClick={onPutBack}>
                <Icon name="minus" size={20} />
              </button>
            )}
            <PickButton name={fullName} picked={picked} pickedLabel={times > 1 ? `Picked ×${times}` : pickedLabel} pickedSpoken={pickedSpoken} onPick={onPick} again={!!onPutBack} price={price} />
          </span>
        )
      )}
    </>
  );
  return (
    <div className={`pick-row tile-surface${creation ? ' pick-row--lines' : ''}${picked || given ? ' pick-row--picked' : ''}${closed ? ' pick-row--closed' : ''}${given ? ' pick-row--given' : ''}${name.length > LONG_PICK_NAME ? ' pick-row--long' : ''}${picked && pickedSpoken ? ' pick-row--takes' : ''}`}>
      {creation ? (
        <>
          {/* Inside creation (dec-10 A; cs-3, cs-5): the name and Pick on a line of their own, the short lines under it. */}
          <div className="pick-row__top">{head}</div>
          {words && (
            <div className="pick-row__words">
              <StepWords text={words} tableOf={tableOf} />
            </div>
          )}
          {hasLines && (
            // The lines under the row (cs-5); a tap on them is the name's tap (cs-3). The name's button is the keyboard's way.
            <span className="pick-row__lines" id={linesId} {...(nothingMore ? {} : { onClick: open })}>
              {lines}
            </span>
          )}
        </>
      ) : (
        head
      )}
    </div>
  );
}

/** Words with each "3-in-6" in them kept on one line: a browser may break a line at its hyphens (PR 2201's review). */
export function WholeOdds({ text }: { text: string }) {
  return (
    <>
      {textRuns(text).map((run, n) => (
        <InStyle key={n} style={run.style}>
          {run.text.split(/(\d+-in-\d+)/).map((part, i) => (i % 2 === 1 ? <span key={i} className="book-line__odds">{part}</span> : part))}
        </InStyle>
      ))}
    </>
  );
}

/** One heading of an entry (ct-2): its words, bullet lines "name — effect", or chips that open another entry. */
export interface EntrySection {
  label: string;
  text?: string;
  /** The text is a warning (A4): drawn with the warning sign, bold in the warning colour. */
  warn?: boolean;
  /**
   * The list's items: a bold lead-in and its words; `after`, a part after the words (a trait's power's "Casts <spell>"
   * with the spell as the Link in text: finding 6 of creation-entry-format sitting A, #706).
   */
  bullets?: { name: string; effect: string; after?: ReactNode }[];
  /**
   * In the book format, the bullets are a ladder of labelled lines under this one (a patron's garb and marks, a tier a
   * line; C3) rather than a list under a sub-heading.
   */
  lines?: boolean;
  chips?: { id: string; name: string }[];
  /** A part as the line's value, after its words (an ability's Roll line: the figure and how to read the die, plf-9). */
  content?: ReactNode;
  /** Outside the book format, the value stands beside its label, not under it (an ability's uses, Francis, 2026-12-23). */
  beside?: boolean;
  /** A class of the line's own, for the book format's line (an ability's Roll line, `ABILITY_ROLL_LINE`). */
  lineClass?: string;
  /**
   * A block of its own straight after the line (the **act after a line** variant: "Take temporary hit points" after a
   * trait's Counts line, pp-33; page 66, 66-A1): one plain button, never the accent.
   */
  after?: ReactNode;
}

/** An entry's lead: its one line in words, or a trait's note in pf-18's blocks (tfb-5). */
export type EntryLead = string | RuleTextBlocks;

/** A list item's lead-in in the book's style (A2): bold, closed by a full stop unless it already ends in punctuation. */
function leadIn(name: string): string {
  return /[.!?…:;)"”’]$/.test(name.trim()) ? name.trim() : `${name.trim()}.`;
}

/**
 * The entry's body in the book format (dec-10 S3; cs-4, pictures creation/final 16-A2, 18-C3, 20-E2, 21-F6): the
 * small-capitals line, the paragraphs, the labelled lines (a label in the book's label colour, the value on its line;
 * gathered before the lists, ruled with A2), then each list under its sub-heading with bold lead-ins, chips under theirs.
 */
export function BookBody({ tagline, lead, description, headings, factsFirst = false, onChip, tableOf, links, level }: { /** The character's own, for its row in a level table (#2530). */ level?: number | undefined; /** The labelled lines stand over the paragraphs: a spell's facts on First spells (#2501). */ factsFirst?: boolean; tagline?: string; lead?: EntryLead; description?: readonly ReactNode[]; headings: readonly EntrySection[]; onChip?: (id: string) => void; tableOf?: TableOf; links?: BookLinks }) {
  const isList = (h: EntrySection) => !h.lines && ((h.bullets?.length ?? 0) > 0 || (h.chips?.length ?? 0) > 0);
  const warns = headings.filter((h) => h.warn && h.text);
  const lines = headings.filter((h) => !(h.warn && h.text) && !isList(h));
  const lists = headings.filter((h) => !(h.warn && h.text) && isList(h));
  const facts = lines.map((h) => (
    <Fragment key={h.label}>
      {(h.text || h.lines) && !h.content && (
        <p className="book-line">
          <span className="book-label">{h.label}</span> {h.text && <WholeOdds text={h.text} />}
        </p>
      )}
      {h.content && (
        <div className={h.lineClass ? `book-line book-line--part ${h.lineClass}` : 'book-line book-line--part'}>
          <span className="book-label">{h.label}</span>
          {h.text && <StyledWords>{h.text}</StyledWords>}
          {h.content}
        </div>
      )}
      {h.lines &&
        h.bullets?.map((b, n) => (
          <p key={n} className="book-line book-line--sub">
            <span className="book-label">{b.name}</span> <StyledWords>{b.effect}</StyledWords>
          </p>
        ))}
      {h.after && <div className="entry-panel__after">{h.after}</div>}
    </Fragment>
  ));
  return (
    <>
      {tagline && <p className="book-tagline">{tagline}</p>}
      {warns.map((h) => (
        <WarningLine key={h.label}>{h.text}</WarningLine>
      ))}
      {factsFirst && facts}
      {typeof lead === 'string' ? (
        lead && (
          <p className="book-paragraph">
            <BookWords text={lead} links={links} />
          </p>
        )
      ) : (
        lead && <BookBlocks text={lead} tableOf={tableOf} links={links} level={level} />
      )}
      {description?.map((paragraph, n) => (
        <p key={n} className="book-paragraph">
          {typeof paragraph === 'string' ? <StyledWords>{paragraph}</StyledWords> : paragraph}
        </p>
      ))}
      {!factsFirst && facts}
      {lists.map((h) => (
        <Fragment key={h.label}>
          <h3 className="book-subhead">{h.label}</h3>
          {h.text && <p className="book-paragraph"><StyledWords>{h.text}</StyledWords></p>}
          {h.bullets && h.bullets.length > 0 && (
            <ul className="book-list">
              {h.bullets.map((b, n) => (
                <li key={n}>
                  <b>{leadIn(b.name)}</b>
                  {b.effect && <> <StyledWords>{b.effect}</StyledWords></>}
                  {b.after}
                </li>
              ))}
            </ul>
          )}
          {h.chips && h.chips.length > 0 && (
            <span className="entry-panel__chips">
              {h.chips.map((c) => (
                <button key={c.id} type="button" className="chip" onClick={() => onChip?.(c.id)}>
                  {c.name}
                </button>
              ))}
            </span>
          )}
        </Fragment>
      ))}
    </>
  );
}

/** One row of a list inside an entry (ct-7, a spell book's spells): the name, the line under it, the facts small. */
export interface EntryListRow {
  key: string;
  name: string;
  line?: string;
  facts?: string;
  /** A quiet tag beside the name, in words ("given", sr-4). */
  tag?: string;
  onOpen: () => void;
}

/**
 * A list of entries, one row each, the row opening its entry (ct-7: a spell book's spells inside an entry; sr-4: a tab
 * of the full sheet's Magic section): the name with a quiet tag in words ("given"), the line under it, the facts small.
 */
export function EntryList({ label, rows }: { label: string; rows: readonly EntryListRow[] }) {
  return (
    <ul className="entry-panel__book" aria-label={label}>
      {rows.map((row) => (
        <li key={row.key}>
          <button type="button" className="entry-panel__book-row" onClick={row.onOpen}>
            <span className="entry-panel__book-name">
              {row.name}
              {row.tag && <span className="entry-panel__book-tag">{row.tag}</span>}
            </span>
            {row.line && <span className="entry-panel__book-line">{row.line}</span>}
            {row.facts && <span className="entry-panel__book-facts">{row.facts}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * The entry's full rules (ct-2): small-caps headings, advantages and disadvantages as bullet lines, open classes as
 * chips; a spell book's spells one row each (ct-7). The foot's button reads like the row's: "Pick <name>", then
 * "Picked ✓" pressed. Without `onPick` the entry is only to read (a class opened from a chip). The step decides where
 * it shows: a sheet on a phone (the pick is its accent), a panel beside the list on a wide screen (Next keeps it).
 */
export function EntryPanel({
  name,
  meta,
  lead,
  description,
  headings,
  list,
  picked = false,
  pickedLabel,
  pickedSpoken,
  price,
  onPick,
  onChip,
  onClose,
  asSheet,
  closed,
  extra,
  tagline,
  source,
  preview = false,
  backTo,
  headAction,
  tableOf,
  spread,
  links,
  factsFirst = false,
}: {
  /** In the book format: the labelled lines stand over the words (`BookBody`; a spell on First spells, #2501). */
  factsFirst?: boolean;
  /**
   * The entry as the book's spread (FX2-11b, #758; frame 72-B7; #2118): the caller draws the words (`SpreadReader`)
   * with the foot's one button it is handed (Pick, or Ask the GM to allow it), in place of the headings.
   * The closed sign and the way back to another entry stay above them. Without it, today's entry (fx2-28, B2).
   */
  spread?: (foot: ReactNode) => ReactNode;
  /**
   * A button beside ✕ in the sheet's head (the Player tab's Pin star on an ability's or trait's entry, row P4 of plan
   * test-feedback-2026-11-19; euf-2, page 26's fix 1). Only as a sheet.
   */
  headAction?: ReactNode;
  name: string;
  /** The source line: "Fen rules · p. 12". */
  meta?: string;
  /** In the book format (inside creation's book type): the small-capitals line under the name (a patron's title, C3). */
  tagline?: string;
  /**
   * In the book format: the book and page for the last line, "From your setting's rules: <source>." Without it the
   * `meta` is the source; an empty string draws no source line.
   */
  source?: string;
  /** The sheet drawn in place, open (the component gallery; Dialog's preview variant). */
  preview?: boolean;
  /**
   * An entry opened from another to read (a class from a kindred's chip, a spell of a book): the other entry's name. Its
   * way back reads "Back to <name>": in the book format at the top, fl-1's quiet link (C3); elsewhere at the foot.
   */
  backTo?: string;
  /**
   * The entry's one line under the name (its blurb). A trait's note written in blocks (tfb-5) is set out block by
   * block, each on its own line: in the book format in the book's own faces (`BookBlocks`; 72-B2), elsewhere by
   * `RuleText`; plain words stay one paragraph.
   */
  lead?: EntryLead;
  /**
   * The book's descriptive paragraphs after the blurb (a class's or kindred's `description`), as plain text; an item's
   * notes may carry their links (pp-10, ItemEntry).
   */
  description?: readonly ReactNode[];
  headings: EntrySection[];
  /** Rows after the headings (a spell book's spells), each opening its own entry. */
  list?: EntryListRow[];
  picked?: boolean;
  /** The picked button's words when not "Picked ✓" (the pick-twice variant: "Specialised ✓✓", ct-8). */
  pickedLabel?: string;
  /** Said with the name once picked, as on its row (`PickButton`): the takes mark's "picked twice" (2026-11-13). */
  pickedSpoken?: string;
  /** What the pick costs, on its button in place of "Pick" (std-18), as on its row; the sum stands nowhere else here. */
  price?: string | undefined;
  onPick?: () => void;
  /** A chip tapped (an open class): the step opens that entry. */
  onChip?: (id: string) => void;
  onClose: () => void;
  /** A sheet (phone) rather than a panel beside the list (wide screen). */
  asSheet: boolean;
  /**
   * A closed entry (final drafts C, ⚑3; mockup creation/final/02): the sign and why under the name, the rule in words,
   * and at the foot **Ask the GM to allow it**, which takes the pick, flagged for the GM's approval. No Pick. Without
   * `onAsk` (a closed patron, cp-1: approval can't open it) no foot button; the entry closes by its ✕.
   */
  closed?: { why: string; note: string; onAsk?: () => void };
  /** A part after the headings (a kit's rolled picks, each with its own Change: `RolledPicks`). */
  extra?: ReactNode;
  /**
   * The tables the viewer's setting holds (`tablesOf`), so a table the lead's blocks name by id (`tableRef`) draws where
   * it stands, as in the other entry readers (ruling C on ⚑ #623, #706; pp-9); without it, or for a table the setting
   * lacks (a GM-only one on a player's device), nothing.
   */
  tableOf?: TableOf;
  /** In the book format: the links in the lead that this reader can open (72-B2); without it a link is its label. */
  links?: BookLinks;
}) {
  // Inside creation's book type the entry reads as the book prints it (dec-10 S3; cs-4); elsewhere, as before.
  const book = useContext(BookTypeScope);
  const sourceWords = (source ?? meta ?? '').trim();
  // In a pop-up, the pop-up's one foot (std-6): the button fills the row. Beside the list it keeps its own width.
  const foot = asSheet ? 'dialog__actions' : `entry-panel__foot${book ? ' book-foot' : ''}`;
  const pickButton = onPick && (
    <button
      type="button"
      className={picked || !asSheet ? 'button-secondary' : 'button-primary'}
      aria-pressed={picked}
      aria-label={picked ? (pickedSpoken ? `Pick ${name}, ${pickedSpoken}` : `Picked ${name}`) : price ? `Pick ${name}, ${price}` : book ? `Pick ${name}` : undefined}
      onClick={onPick}
    >
      {picked ? (pickedLabel ?? 'Picked ✓') : price ? <PriceWords price={price} /> : book ? 'Pick' : `Pick ${name}`}
    </button>
  );
  // A way back to another entry sits at the top in the book format (C3).
  const backTop = !onPick && asSheet && backTo ? backTo : null;
  const footWord = backTo ? `Back to ${backTo}` : undefined;
  const bookBody = (
    <>
      {backTop && (
        // An entry to read (a chip's class, a spell of a book): its way back, a quiet link (fl-1 allows "Back to").
        <button type="button" className="button-quiet book-back" onClick={onClose}>
          Back to {backTop}
        </button>
      )}
      {closed && (
        <div className="entry-panel__closed">
          <WarningLine>{closed.why}</WarningLine>
          <p className="book-paragraph">{closed.note}</p>
        </div>
      )}
      <BookBody tagline={tagline} lead={lead} description={description} headings={headings} factsFirst={factsFirst} onChip={onChip} tableOf={tableOf} links={links} />
      {!entryHasMore({ lead, description, headings, list, part: extra }) && <p className="entry-panel__empty">Your setting says nothing more about {name}.</p>}
      {extra}
      {list && list.length > 0 && <EntryList label={`In ${name}`} rows={list} />}
      {sourceWords && <p className="book-source">{`From your setting\u2019s rules: ${sourceWords}${/[.!?]$/.test(sourceWords) ? '' : '.'}`}</p>}
      {closed?.onAsk && !onPick && (
        <div className={foot}>
          <button type="button" className="button-secondary" onClick={closed.onAsk}>
            Ask the GM to allow it
          </button>
        </div>
      )}
      {/* One button (cs-4): in a sheet the whole row and the sheet's one accent; beside the list at the right, Next keeps the accent (R3-9). */}
      {pickButton && <div className={foot}>{pickButton}</div>}
    </>
  );
  // The book's spread (FX2-11b): the foot's one button, as the entry's own foot would hold it.
  const askButton = closed?.onAsk && !onPick && (
    <button type="button" className="button-secondary" onClick={closed.onAsk}>
      Ask the GM to allow it
    </button>
  );
  const spreadBody = spread && (
    <>
      {backTop && (
        <button type="button" className="button-quiet book-back" onClick={onClose}>
          Back to {backTop}
        </button>
      )}
      {closed && (
        <div className="entry-panel__closed">
          <WarningLine>{closed.why}</WarningLine>
          <p className={book ? 'book-paragraph' : 'entry-panel__lead'}>{closed.note}</p>
        </div>
      )}
      {spread(pickButton || askButton || null)}
    </>
  );
  const body = spreadBody ? (
    spreadBody
  ) : book ? (
    bookBody
  ) : (
    <>
      {closed && (
        <div className="entry-panel__closed">
          <WarningLine>{closed.why}</WarningLine>
          <p className="entry-panel__lead">{closed.note}</p>
        </div>
      )}
      {typeof lead === 'string' ? lead && <p className="entry-panel__lead"><StyledWords>{lead}</StyledWords></p> : lead && <RuleText text={lead} tableOf={tableOf} />}
      {description?.map((paragraph, n) => (
        <p key={n} className="entry-panel__lead entry-panel__description">
          {typeof paragraph === 'string' ? <StyledWords>{paragraph}</StyledWords> : paragraph}
        </p>
      ))}
      {!entryHasMore({ lead, description, headings, list, part: extra }) && <p className="entry-panel__empty">Your setting says nothing more about {name}.</p>}
      {headings.length > 0 && (
        <dl className="entry-panel__list">
          {headings.map((h) => (
            <div key={h.label} className={h.beside ? 'entry-panel__row entry-panel__row--beside' : 'entry-panel__row'}>
              <dt>{h.label}</dt>
              <dd>
                {h.warn && h.text ? <WarningLine>{plainLinks(h.text)}</WarningLine> : h.text && <StyledWords>{h.text}</StyledWords>}
                {h.content}
                {h.after && <div className="entry-panel__after">{h.after}</div>}
                {h.bullets && h.bullets.length > 0 && (
                  <ul className="entry-panel__bullets">
                    {h.bullets.map((b, n) => (
                      <li key={n}>
                        <b>{b.name}</b>
                        {b.effect && <> — <StyledWords>{b.effect}</StyledWords></>}
                        {b.after}
                      </li>
                    ))}
                  </ul>
                )}
                {h.chips && h.chips.length > 0 && (
                  <span className="entry-panel__chips">
                    {h.chips.map((c) => (
                      <button key={c.id} type="button" className="chip" onClick={() => onChip?.(c.id)}>
                        {c.name}
                      </button>
                    ))}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {extra}
      {list && list.length > 0 && <EntryList label={`In ${name}`} rows={list} />}
      {!onPick && asSheet && footWord && (
        // An entry to read (a chip's class, a spell of a book) in a sheet: its way back (the sheet's ✕ closes it).
        <div className={foot}>
          <button type="button" className="button-secondary" onClick={onClose}>
            {footWord}
          </button>
        </div>
      )}
      {closed?.onAsk && !onPick && (
        <div className={foot}>
          <button type="button" className="button-secondary" onClick={closed.onAsk}>
            Ask the GM to allow it
          </button>
        </div>
      )}
      {/* In a sheet the pick is the one accent; beside the list, Next is the screen's one accent (R3-9). Picked: pressed. */}
      {pickButton && <div className={foot}>{pickButton}</div>}
    </>
  );
  if (asSheet) {
    // Centred and fitted to its words on a tablet on every screen, as on the Player tab (wbp-1 to wbp-3, piece N of
    // town-rest; mockup creation/wide-book-popup.html): the phone keeps its sheet from the foot.
    return (
      <Dialog label={name} meta={book ? undefined : meta} preview={preview} onClose={onClose} {...(headAction ? { headAction } : {})}>
        {body}
      </Dialog>
    );
  }
  return (
    <aside className="entry-panel tile-surface" aria-label={name}>
      <div className="entry-panel__head">
        <h2 className={`entry-panel__name${book ? ' book-heading' : ''}`}>{name}</h2>
        {meta && !book && <p className="entry-panel__meta">{meta}</p>}
        <CloseButton className="entry-panel__close" onClose={onClose} />
      </div>
      {body}
    </aside>
  );
}

/**
 * A score (cr-9; reworked cw-11, mockup creation/12): the ability's full name, marked ⓘ, opens what the score does
 * (`onExplain`); the typed stepper (− / + around a number typed on tap) beside it on a phone, under it and centred in a
 * tile on a wider screen; what the number changes under them.
 */
export function ScoreTile({
  id,
  label,
  long,
  value,
  onChange,
  onStep,
  words,
  onExplain,
  average = false,
}: {
  id: string;
  /** Untouched (std-25): nothing shows it, the number has a typed one's look; a screen reader hears that it starts at the average. */
  average?: boolean;
  /** The name shown: the full name where the setting has one (cw-11). */
  label: string;
  /** The name a screen reader hears for the field and its − / +. */
  long: string;
  value: string;
  onChange: (text: string) => void;
  onStep: (by: 1 | -1) => void;
  /** "+1 melee, open doors", or '' where the number changes nothing or none is in (P4). */
  words: string;
  /** The name tapped: what the score does, then what this number does. */
  onExplain?: () => void;
}) {
  return (
    <div className="score-tile tile-surface" role="group" aria-label={`${long} score`}>
      <ScoreName label={label} onExplain={onExplain} />
      <div className="score-tile__value">
        <TypedStepper id={id} label={long} value={value} onChange={onChange} onStep={onStep} placeholder="type" describedBy={average ? `${id}-average ${id}-words` : `${id}-words`} />
      </div>
      {average && (
        <span className="visually-hidden" id={`${id}-average`}>
          Starts at the average.
        </span>
      )}
      <p className="score-tile__words" id={`${id}-words`}>
        {words}
      </p>
    </div>
  );
}

/** A score's name on its tile, with the ⓘ right after it when a tap opens what the score does; a prime has the small name "Prime". */
function ScoreName({ label, prime = false, onExplain }: { label: string; prime?: boolean; onExplain?: () => void }) {
  const tag = prime && <SmallName>Prime</SmallName>;
  if (!onExplain)
    return (
      <p className="score-tile__key">
        {label}
        {tag}
      </p>
    );
  return (
    <button type="button" className="score-tile__key score-tile__name" aria-label={`${label}${prime ? ', prime' : ''}: what it does`} onClick={onExplain}>
      <span className="score-tile__label">
        {label}
        <Icon name="info" size={20} />
      </span>
      {tag}
    </button>
  );
}

/** A tap the rule's button makes. When the rule can't take it now (the floor, nothing banked) it answers why; never disabled. */
export interface TileTap {
  label: string;
  aria: string;
  onTap: () => void;
}

/**
 * The Adjust variant (ct-3, option C; final draft 1): only a tradeable score has a tile, with only the control the
 * rule allows: − left of the number on a lowerable score above the floor, + right of it on a prime, none at or under
 * the floor. Under it the modifier now and the nearest thresholds, or the reason there's no control (the sign with it
 * when the score is already under the floor); the prime tagged "Prime".
 */
export function AdjustTile({
  label,
  long,
  value,
  words,
  prime,
  lower,
  raise,
  onExplain,
  was,
}: {
  label: string;
  long: string;
  value: number;
  /** A traded score's number before the trade (Design on #555): "was 12", the quiet line under the value. */
  was?: number;
  /** "+1 now, +2 at 16, +5% experience", or why it can't be lowered (a WarningLine under the floor). */
  words: ReactNode;
  prime: boolean;
  lower?: TileTap;
  raise?: TileTap;
  /** The full name tapped (Design, 2026-11-06): what the score does, as on Scores. */
  onExplain?: () => void;
}) {
  const tap = (t: TileTap) => (
    <button type="button" className="stepper__step" aria-label={t.aria} onClick={t.onTap}>
      {t.label}
    </button>
  );
  return (
    <div className="score-tile tile-surface" role="group" aria-label={`${long} score`}>
      <ScoreName label={label} prime={prime} onExplain={onExplain} />
      <div className="score-tile__value">
        {/* −2 and +1 in the one pill of − and + (105-4); a score with no trade stands bare. */}
        <span className={lower || raise ? 'stepper' : undefined}>
          {lower && tap(lower)}
          <span className={`stepper__value score-tile__now${lower || raise ? '' : ' stepper__value--bare'}`}>{value}</span>
          {raise && tap(raise)}
        </span>
      </div>
      {was !== undefined && was !== value && <p className="score-tile__was">was {was}</p>}
      <div className="score-tile__words">{words}</div>
    </div>
  );
}

/**
 * The prime experience table (R3-7, mockup creation/final/11), inside Help me choose on Adjust scores and on Class: two
 * columns, the prime score's range and its experience, the pack's rows; the character's band washed and marked "you"
 * in words (never colour alone). Nothing drawn without rows.
 */
export function PrimeXpTable({ bands, caption = 'Prime score and experience', prime }: { bands: readonly { range: string; xp: string; you: boolean }[] | null; caption?: string; prime?: string }) {
  const book = useContext(BookTypeScope);
  if (!bands || bands.length === 0) return null;
  // Inside creation, the book's table (dec-10 B, ds-8; picture 17-B4): the prime's name over its column, the
  // character's band in bold, "you" said, not shown.
  if (book)
    return (
      <BookTable
        title="Experience by prime score"
        head={[prime ?? 'Prime score', 'Experience']}
        rows={bands.map((b) => [b.range, b.xp])}
        marked={bands.findIndex((b) => b.you)}
        markedSpoken=", you"
      />
    );
  return (
    <table className="prime-xp" aria-label={caption}>
      <caption className="prime-xp__caption">{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Prime score</th>
          <th scope="col">Experience</th>
        </tr>
      </thead>
      <tbody>
        {bands.map((b) => (
          <tr key={b.range} className={b.you ? 'prime-xp__you' : undefined}>
            <td>
              {b.range}
              {b.you && <span className="prime-xp__mark">, you</span>}
            </td>
            <td>{b.xp}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The trades as chips under the Adjust tiles (ct-3): "WIS −2 → STR +1 ✕"; the ✕ undoes that trade only. */
export function TradeChips({ chips, onUndo }: { chips: { key: string; text: string }[]; onUndo: (index: number) => void }) {
  const id = useId();
  if (chips.length === 0) return null;
  return (
    <div className="trade-chips" role="group" aria-labelledby={id}>
      <h2 id={id} className="trade-chips__head">
        <SmallName>Your trades</SmallName>
      </h2>
      <div className="trade-chips__list">
        {chips.map((c, n) => (
          <button key={c.key} type="button" className="chip trade-chips__chip" aria-label={`Undo the trade ${c.text}`} onClick={() => onUndo(n)}>
            {c.text} <span aria-hidden="true">✕</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The tiles' grid: three to a row on a tablet, one on a phone (106-2a, 106-2b). */
export function ScoreTiles({ children }: { children: ReactNode }) {
  return <div className="score-tiles">{children}</div>;
}

/** The scores strip under the title (cr-10): the race's name first, then each score, with a racial change live. */
export function ScoresStrip({ lead, scores }: { lead?: string; scores: { label: string; value: string; was?: string; why?: string; capped?: { name: string; onTap: () => void } }[] }) {
  const words = (s: (typeof scores)[number]) => (
    <>
      {s.label}{' '}
      <b>{s.was !== undefined && s.was !== s.value ? `${s.was} → ${s.value}` : s.value}</b>
      {s.why && <span className="scores-strip__why"> {s.capped ? `${s.why},` : s.why}</span>}
    </>
  );
  // A capped score's entry is the tap to its pop-up (cl-11), bordered as a control and saying "capped" in words (cl-15);
  // with one, the wrapped lines stand 8 px apart (cl-16).
  const taps = scores.some((s) => s.capped);
  return (
    <ul className={taps ? 'scores-strip scores-strip--taps' : 'scores-strip'} aria-label="Your scores">
      {lead && <li className="scores-strip__lead">{lead}</li>}
      {scores.map((s) => (
        <li key={s.label}>
          {s.capped ? (
            <button type="button" className="scores-strip__capped" aria-label={`${s.capped.name} ${s.value}, capped: read why`} onClick={s.capped.onTap}>
              {words(s)} <b className="scores-strip__capped-word">capped</b>
            </button>
          ) : (
            // One span, so the words keep their spaces when the line is a flex row (scores-strip--taps).
            <span>{words(s)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * The setting's start-over rule, offered in a callout when it triggers (cr-9): Start over / Keep them. The re-roll
 * variant on Who they are (cf-1) names its own buttons: Roll again / Keep it.
 */
export function StartOverCallout({
  text,
  source,
  onStartOver,
  onKeep,
  startOverLabel = 'Start over',
  keepLabel = 'Keep them',
}: {
  text: string;
  source?: string;
  onStartOver: () => void;
  onKeep: () => void;
  startOverLabel?: string;
  keepLabel?: string;
}) {
  return (
    <div className="creation-callout tile-surface" role="group" aria-label="Weak roll">
      <p className="creation-callout__text">
        <b>Weak roll.</b> {text}
        {source && <span className="creation-callout__meta"> {source}</span>}
      </p>
      <div className="creation-callout__actions">
        {/* #1133 R3-12 (Francis, 2026-12-19): icon left of each word. */}
        <button type="button" className="button-secondary" onClick={onStartOver}>
          <Icon name="anticlockwise-rotation" size={20} />
          {startOverLabel}
        </button>
        <button type="button" className="button-secondary" onClick={onKeep}>
          <Icon name="check-mark" size={20} />
          {keepLabel}
        </button>
      </div>
    </div>
  );
}

/**
 * A folded group ("Not open to bog folk · 5"), never hidden (cr-7); `open` starts it unfolded. The whole row unfolds
 * it; a square at its end shows + while folded and − while open (cw-11: no "›"), the shape carrying the state.
 */
export function FoldedGroup({
  label,
  note,
  detail,
  children,
  open,
  onToggle,
  square = false,
  tile = false,
}: {
  label: string;
  note?: string;
  /** A second quiet line under the note (the Pack's "Not counted for speed"; Design on #552), never run into it. */
  detail?: string;
  children: ReactNode;
  open?: boolean;
  onToggle?: (open: boolean) => void;
  /**
   * The + / − square inside the book's type too (the **Square in the book's type** variant: Prepare's fold, as frame 06
   * draws it; pl-1 as amended 2026-11-18). Creation's own folds keep the chevron until the app-wide change.
   */
  square?: boolean;
  /** A raised tile of its own (Derived values, 106-3). */
  tile?: boolean;
}) {
  const [shown, setShown] = useState(!!open);
  // One fold mark in creation (cs-9): the chevron, down folded and up open; "+" means add. Elsewhere the +/− square.
  const creation = useContext(BookTypeScope) && !square;
  return (
    <details
      className={tile ? 'creation-fold creation-fold--tile tile-surface' : 'creation-fold'}
      open={open}
      onToggle={(event) => {
        setShown(event.currentTarget.open);
        onToggle?.(event.currentTarget.open);
      }}
    >
      <summary className="creation-fold__summary">
        <span className="creation-fold__text">
          <span className="creation-fold__label">{label}</span>
          {note && <span className="creation-fold__note">{note}</span>}
          {detail && <span className="creation-fold__note creation-fold__detail">{detail}</span>}
        </span>
        {creation ? (
          <span className={`creation-fold__mark${shown ? ' creation-fold__mark--open' : ''}`} aria-hidden="true">
            <Icon name="chevron" size={20} />
          </span>
        ) : (
          <span className="creation-fold__square" aria-hidden="true">
            <Icon name={shown ? 'minus' : 'plus'} size={20} />
          </span>
        )}
      </summary>
      <div className="creation-fold__rows pick-rows">{children}</div>
    </details>
  );
}

/**
 * A describing table's rows folded on a step (FoldedGroup's variant; R3-4, 2026-11-08: every describing table starts
 * collapsed, its row opens it): "8 to choose from", the pick or "Nothing picked yet" under it. FoldedGroup itself with
 * these words passed in; no markup or style of its own. Read once as the step opens:
 * it starts open with a pick inside, so a pick is never hidden, and a tap inside never folds it shut. `alone`: the
 * step holds only this one list (a trait-list step: backgrounds, a sign), so it starts open, never collapsed
 * (m5b-one-table-open, Francis via Design, 2026-11-09); a table beside other content (Who they are, Gear) stays folded.
 */
export function TableFold({ count, picked, note, alone, children }: { count: number; picked: string | null; note?: string; alone?: boolean; children: ReactNode }) {
  const [startOpen] = useState(!!alone || !!picked);
  return (
    <FoldedGroup label={`${count} to choose from`} note={note ?? (picked ? `Picked: ${picked}` : 'Nothing picked yet')} open={startOpen}>
      {children}
    </FoldedGroup>
  );
}

/** The approval fold's words: "3 more need the GM's approval"; with no open rows before it, "2 need the GM's approval". */
export function approvalFoldLabel(count: number, more: boolean): string {
  return `${count} ${more ? 'more ' : ''}${count === 1 ? 'needs' : 'need'} the GM's approval`;
}

/**
 * Languages' fold (Design on #555): the never-learnable rows fold with the approval ones, under one row that names
 * both: "3 more: not open to your kind, or need the GM's approval"; only one kind, its own words.
 */
export function languageFoldLabel(count: number, more: boolean, closed: number, leave: number): string {
  if (closed === 0) return approvalFoldLabel(count, more);
  const lead = `${count}${more ? ' more' : ''}`;
  return leave === 0 ? `${lead}: not open to your kind` : `${lead}: not open to your kind, or need the GM's approval`;
}

/**
 * The approval fold (FoldedGroup's variant; Francis, retest 2, 2026-11-07): on every pick step the rows needing the
 * GM's special approval follow the open rows, folded under one row, "N more need the GM's approval", with + at its
 * right edge. Folded on every visit; it starts open only when the player's own pick is inside, so a pick is never
 * hidden. Nothing to fold: nothing drawn. `label` for a step whose fold holds more than approvals (Languages: "N more:
 * not open to your kind, or need the GM's approval", `languageFoldLabel`).
 */
export function ApprovalFold({ count, more = true, holdsPick = false, label, children }: { count: number; more?: boolean; holdsPick?: boolean; label?: string; children: ReactNode }) {
  // Read once, as the step opens: a tap inside the fold never folds it shut under the player's finger.
  const [startOpen] = useState(holdsPick);
  if (count === 0) return null;
  return (
    <FoldedGroup label={label ?? approvalFoldLabel(count, more)} open={startOpen}>
      {children}
    </FoldedGroup>
  );
}

/** A pick group's heading: the shared section heading with the title, an ⓘ after it, and the count beside it. */
export function PickGroupHead({ id, title, meta, info }: { id?: string; title: string; meta?: ReactNode; info?: ReactNode }) {
  return (
    <SectionHeading level={2} id={id}>
      <span className="pick-group__head">
        <span className="pick-group__title">{title}</span>
        {/* The ⓘ right after the title, so it stays beside it when the meta wraps at 375 (review of PR 1439, round 2). */}
        {info}
        {/* The meta beside the title, set apart by space and type (no middle dot, final drafts A9); a reader hears a comma. */}
        {meta && <span className="visually-hidden">,</span>}
        {meta && ' '}
        {meta && <span className="pick-group__meta">{meta}</span>}
      </span>
    </SectionHeading>
  );
}

/** A group of pick rows: its heading and count (never colour alone: the ✓ plus the words), then its rows. */
export function PickGroup({ title, meta, info, three = false, book = false, children }: { /** The heading is the book's own (#2500): red, as a pop-up's title. */ book?: boolean; title: string; meta?: string; /** An ⓘ after the title (#1133 R4-57). */ info?: ReactNode; /** Three rows in all: three columns on a tablet (106-3). */ three?: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <div className={`pick-group pick-rows${three ? ' pick-rows--three' : ''}${book ? ' pick-group--book' : ''}`} role="group" aria-labelledby={id}>
      <PickGroupHead id={id} title={title} meta={meta} info={info} />
      {children}
    </div>
  );
}

/**
 * A tapped table's head in the book's style (cs-7, dec-10 D and E; pictures creation/final 19-D2, 20-E1, 20-E3): the
 * table's name as the filled title bar (left out when the pack names none; nothing invented), then a head row naming the
 * die, with its glyph, and the column over a strong rule. Read aloud by the rows' group, so hidden from a screen reader.
 */
export function BookTapHead({ title, die, column, aside, effect, rangeWidth }: { title?: string; die: string; column: string; aside?: ReactNode; effect?: string; rangeWidth?: number }) {
  const glyph = dieOf(die);
  return (
    <div className="book-tap-head" aria-hidden="true">
      {title && <p className="book-tap-head__bar">{title}</p>}
      <p className="book-tap-head__row">
        {effect ? (
          // As wide as the rows' ranges, so the columns stand under their names; the die's glyph is on the roll's line.
          <span className="book-tap-head__die" style={rangeWidth ? { minInlineSize: `${rangeWidth}ch` } : undefined}>
            <span className="book-tap-head__die-name">{die}</span>
          </span>
        ) : (
          <span className="book-tap-head__die">
            {glyph && <DieGlyph die={glyph} />}
            {die}
          </span>
        )}
        <span>{column}</span>
        {effect && <span>{effect}</span>}
        {/* A last column's head at the row's end (the rumour table's crossed eye and "Truth", dec-12 E). */}
        {aside && <span className="book-tap-head__aside">{aside}</span>}
      </p>
    </div>
  );
}

/** A row of a tapped table (`BookTapTable`). */
export interface BookTapRow {
  key: string;
  /** The die's numbers for it ("1", "2–3"). */
  range: string;
  /** Its words, the book's marks with them (#2368): drawn in the book's style, said plain. */
  name: string;
  /** Its line under the name (a blurb, "Already yours: roll again"). */
  line?: string;
  /** A ▲ line: why it is closed ("Not open to Stone kin"), or what picking it needs ("Needs the GM's special approval"). */
  warn?: string;
  picked: boolean;
  /** A tap: picks, or, for a closed row, says why it can't be taken (the caller's toast). Every row stays a tap. */
  onPick: () => void;
  /** Opens the row's entry (a rolled spell's rules; the build's ⓘ, kept under cs-30): a 44 px ⓘ right after the name. */
  onOpen?: () => void;
  /**
   * How many times it is taken or marked (a kit's roll made twice, a pick-up-to-N table; R3-8): one ✓ each (✓✓), the
   * count said aloud only; with `onPutBack`, the 44 px − square beside the row puts one back (dec-10 F-a, picture 21-F3;
   * the caller gives it from the count it wants the square at).
   */
  times?: number;
  onPutBack?: () => void;
  /**
   * Found by "Go to number" (page 44, EN7 F; N2): a rule at its leading edge and its range in bold, never the picked
   * row's wash or tick, so it is not taken for an answer. A picked row is drawn as picked.
   */
  found?: boolean;
  /** Its encounter was played and ended (#2368): grey, its words struck through, and still a tap. */
  resolved?: boolean;
}

/**
 * The range column's width for a whole table, in `ch` (dec-10 F-a, the lead on #786), so every row's words start at one
 * place: its widest range ("100–149"), and 1.3 `ch` a character, because the book's figures of one width are wider than
 * the `0` that `ch` measures ("11–12" is 50 px where 6ch is 48). Up to four characters the column's own 6ch is enough.
 */
export function rangeWidthOf(ranges: readonly string[]): number | undefined {
  const widest = Math.max(0, ...ranges.map((range) => range.length));
  return widest > 4 ? Math.ceil(widest * 1.3) : undefined;
}

/**
 * A table the player rolls on at the table and taps, in the book's style (dec-10 E; pictures creation/final 20-E1,
 * 20-E2, 20-E3): `BookTapHead`, then one row per number of the die, the range in its own column, the name and its line,
 * ✓ when picked; a closed row stays in its place with its ▲ reason and its tap explains. The rows are radios (one pick)
 * or checkboxes with `multiple` (a list where more than one is taken), in a named group (a plain group, since a row's ⓘ
 * sits beside it and a radio group holds only radios); every row is a 44 px tap and says its state. The banding, the rules and the picked row's wash come from creation's book rows (`.table-sheet__rows`).
 * A range is written with a dash, "57–58", never "57 to 58" (F61). `head` false: the caller draws the head (a place's table, 97-G34: it is the pop-up's first row).
 * Variant **Effect column** (`effect`, the column's name; #1677, page 97, frame 97-G10, the weather table): each row's
 * `line` stands in a column of its own beside the name, not under it, and the head names it.
 */
export function BookTapTable({ title, die, column, label, rows, multiple = false, head = true, effect }: { title?: string; die: string; column: string; label: string; rows: readonly BookTapRow[]; multiple?: boolean; head?: boolean; effect?: string }) {
  const rangeWidth = rangeWidthOf(rows.map((row) => row.range));
  return (
    <div className={effect ? 'book-tap-table book-tap-table--effect' : 'book-tap-table'}>
      {head && <BookTapHead title={title} die={die} column={column} effect={effect} rangeWidth={rangeWidth} />}
      <div className="table-sheet__rows" role="group" aria-label={label}>
        {rows.map((row) => (
          <BookTapCell key={row.key} row={row} rangeWidth={rangeWidth} multiple={multiple} />
        ))}
      </div>
    </div>
  );
}

/**
 * One row of a tapped table (`BookTapTable`, and the Table sheet's Pick table variant, `PickTableSheet`): the book's
 * compact row, ✓ a time it is taken or marked (the count said aloud only), its ⓘ right after its name (std-21, #2404) and
 * its − square beside it when it has them. Built once, drawn by both.
 */
export function BookTapCell({ row, rangeWidth, multiple }: { row: BookTapRow; rangeWidth: number | undefined; multiple: boolean }) {
  const { range } = row;
  const name = plainLinks(row.name);
  const times = row.times ?? 0;
  // Taken more than once: one ✓ a time, the count read aloud only ("1–2 Eel knife, picked twice").
  const spoken = times > 1 ? [`${range} ${name}, picked ${timesInWords(times)}`, row.line].filter(Boolean).join(', ') : undefined;
  const option = <OptionRow compact range={range} rangeWidth={rangeWidth} name={row.name} summary={row.line ?? ''} notAllowed={row.warn} notAllowedLabel="" selected={row.picked} checks={Math.max(times, 1)} label={spoken} multiple={multiple} resolved={row.resolved} info={row.onOpen && { label: `${name}: read it`, onOpen: row.onOpen }} onPick={row.onPick} />;
  const less = times >= 1 && row.onPutBack;
  const found = row.found && !row.picked;
  if (!less && !found) return option;
  return (
    <div className={found ? 'book-tap-table__cell book-tap-table__cell--found' : 'book-tap-table__cell'}>
      {option}
      {less && (
        <button type="button" className="button-secondary pick-row__less" aria-label={`Put back one ${range ? `${range}: ` : ''}${name}`} onClick={row.onPutBack}>
          <Icon name="minus" size={20} />
        </button>
      )}
    </div>
  );
}

/**
 * Gear's pick-up-to-N table in its sheet, the Table sheet's **Pick table** variant (cts-1, cts-5 a, cts-7; mockup
 * creation/final 24, frames TS2, TS3 and TS4, approved 2026-11-19), whatever its length: titled with the table's name
 * and its count ("Travelling odds: pick up to 4"), the Roll row "Roll d20, then mark your row.", the typed-roll strip,
 * the rows as the **Tapped table** under its head (a tap marks, a tap again marks twice, the − square puts one back;
 * the caller's rows say what a tap past N answers), and a foot that stays in view while the rows scroll: what is
 * marked (`foot`, two lines at most, then "…") and **Take these** at the right (**Take it** on a pick-up-to-1 table,
 * `multiple` false; ⚑ 5), the accent once a row is marked (`marked`), always a tap. The ✕ calls `onClose`: nothing is
 * taken. `long` is the rows' blocks (the typed roll, the range bar from 50 rows, two columns on a tablet from 24), each
 * row's key its index in `rows`.
 */
export function PickTableSheet({
  label,
  die,
  title,
  rows,
  long,
  multiple,
  foot,
  marked,
  onTake,
  onClose,
  preview = false,
}: {
  label: string;
  die: string;
  /** The table's name, on its bar. */
  title: string;
  rows: readonly BookTapRow[];
  long: LongTable;
  multiple: boolean;
  foot: string;
  marked: boolean;
  onTake: () => void;
  onClose: () => void;
  preview?: boolean;
}) {
  const rangeWidth = rangeWidthOf(rows.map((row) => row.range));
  const byKey = new Map(rows.map((row) => [row.key, row]));
  return (
    <TableSheet
      label={label}
      groups={[]}
      long={long}
      roll={die ? { die, words: `Roll ${die}, then mark your row.` } : undefined}
      head={<BookTapHead title={title} die={die} column="Result" />}
      rowOf={(cell) => {
        const row = byKey.get(cell.key);
        return row ? <BookTapCell row={row} rangeWidth={rangeWidth} multiple={multiple} /> : null;
      }}
      pick={{ foot, marked, onTake, one: !multiple }}
      onDone={onClose}
      preview={preview}
    />
  );
}

/**
 * Other… (cr-15, cr-17): a row that opens a typed entry the list doesn't have ("A trade the list doesn't have"), with an
 * optional note when `withNote`. Add hands the words up; an empty name explains instead (never disabled).
 */
export function OtherRow({ label, blurb, withNote, max = 40, onAdd, onEmpty }: { label: string; blurb?: string; withNote?: boolean; max?: number; onAdd: (name: string, note: string) => void | false; onEmpty: () => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  // In a pop-up, whose foot stands over the end of the list: the opened form comes into view whole, its Add with it.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open && row.current?.closest('.dialog')) row.current.scrollIntoView?.({ block: 'nearest' });
  }, [open]);
  const add = () => {
    if (!name.trim()) return onEmpty();
    // Refused (`false`): the form stays open with what was typed, and the words stand at its Add.
    if (onAdd(name.trim().slice(0, max), note.trim().slice(0, 80)) === false) return;
    setName('');
    setNote('');
    setOpen(false);
  };
  return (
    <div ref={row} className="other-row tile-surface">
      <button type="button" className="other-row__open" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>
          <span className="other-row__name">Other</span>
          {blurb && <span className="other-row__blurb">{blurb}</span>}
        </span>
        <span className="other-row__mark" aria-hidden="true">
          <Icon name={open ? 'minus' : 'plus'} size={20} />
        </span>
      </button>
      {open && (
        <div className="other-row__form">
          <div className="field">
            <label htmlFor={`${id}-name`}>
              <SmallName>{label}</SmallName>
            </label>
            <input
              id={`${id}-name`}
              className="field__input"
              type="text"
              autoComplete="off"
              maxLength={max}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  add();
                }
              }}
            />
          </div>
          {withNote && (
            <div className="field">
              <label htmlFor={`${id}-note`}>
                <SmallName>A note (optional)</SmallName>
              </label>
              <input id={`${id}-note`} className="field__input" type="text" autoComplete="off" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          )}
          <div className="other-row__actions">
            <button type="button" className="button-secondary" onClick={add}>
              Add
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Derived fields (cr-12, cr-23, ct-5; mockups creation/04 and 10): the layout's `fill` fields that have a value,
 * read-only, live with the picks, in a folded group "Derived fields · N ›" (never a "—" tile; when some have none yet,
 * the note says more appear as gear is picked). A value's parts show beside it (AC: "unarmoured, DEX +0"); a tap on
 * the label says where it comes from. Never asked, never edited here.
 */
export function DerivedFields({
  rows,
  open,
  onToggle,
  onExplain,
}: {
  rows: { key: string; label: string; value: string; note?: string }[];
  open?: boolean;
  /** Opened or closed by a tap: the caller remembers it on the device (cw-7). */
  onToggle?: (open: boolean) => void;
  /** A row tapped: its breakdown opens (bq-2, the full sheet's words). */
  onExplain: (row: { key: string; label: string }) => void;
}) {
  const shown = rows.filter((r) => r.value.trim() !== '');
  if (shown.length === 0) return null;
  // "Derived values" (cw-11, P16; final drafts C, mockup creation/final/03): "6 figures the rules work out", and that
  // more come with gear when some have no value yet. Each figure's source is in words beside it (its note).
  const note = `${shown.length} ${shown.length === 1 ? 'figure' : 'figures'} the rules work out${shown.length < rows.length ? ', more as you pick gear' : ''}`;
  return (
    <FoldedGroup label="Derived values" note={note} open={open} onToggle={onToggle} tile>
      <dl className="derived-fields" aria-label="Derived values">
        {shown.map((r) => (
          <div key={r.key} className="derived-fields__row">
            <dt>
              <button type="button" className="derived-fields__label" onClick={() => onExplain(r)}>
                <SmallName>{r.label}</SmallName>
              </button>
            </dt>
            <dd>
              {r.value}
              {r.note && <span className="derived-fields__note">, {r.note}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </FoldedGroup>
  );
}

/** One card of the creation review (cr-18, cw-11): what a step decided, read-only; Change reopens the step. */
export interface ReviewPart {
  id: string;
  title: string;
  /**
   * `strong`: said in bold (a special approval, money over); never colour alone. `why`: a muted note after it.
   * `values`: pack-list values after the text, each opening its entry (ct3-11: the kindred, the calling, the
   * alignment, a trait, each language); `after`: plain words after them (" · level 1"). `sub`: a muted line under the
   * text (cw-11: a row's what-it-is, "Warden's kit" over what it gave, a spell over "From your class"). `fold`: a
   * folded row ("Given · 6 items", a + square), its items one per line once opened. `lead`: bold words before the text
   * ("Changed:"; "Broken rule:" in the warning colour, with the sign), on the review that the GM sent back (#2501); `quiet`: muted words, not bold ("Picked:"; #2644).
   */
  lines: { text: string; strong?: boolean; why?: string; values?: ReviewValue[]; joiner?: string; after?: string; sub?: string; fold?: { note?: string; items: string[] }; onChange?: () => void; changeLabel?: string; warn?: string[]; tiles?: ReviewTiles; lead?: { text: string; warn?: boolean; sign?: boolean; quiet?: boolean } }[];
  /** After the title, muted ("given"). */
  note?: string;
  /** Left out where nothing is changed here (Derived values). */
  onChange?: () => void;
  /** The whole card folded under its title, `note` beside it (cw-7, cw-11: Derived values). */
  folded?: boolean;
  /** The title is a warning (final drafts D: the exceptions card): the sign before it, in the warning colour. */
  warn?: boolean;
  /** The GM marked this tile (#2501): these words under its title with the sign, and an edge in the warning colour. */
  flagged?: string;
}

/**
 * Worked-out figures as tiles on the review (R3-6, mockup creation/final/12): the Score tile (`StatTile` small) for
 * each, the name over the figure, its parts under; three across, four past 1000 px; `saves` the Saves group under its
 * `label`, three across on a phone, five on a tablet. A tile opens its breakdown.
 */
export interface ReviewTiles {
  label?: string;
  saves?: boolean;
  items: { key: string; label: string; value: string; caption?: string; breakdown?: { title: string; lines: string[] } }[];
}

/**
 * A value on the review (ct3-11): its words and the entry it opens; without one (a typed language), words only. A
 * worked-out figure (Derived values) carries its `breakdown` instead, the full sheet's words (bq-2).
 */
export interface ReviewValue {
  text: string;
  entry?: { name: string; meta?: string; lead?: EntryLead; description?: readonly string[]; headings: EntrySection[] };
  breakdown?: { title: string; lines: string[] };
}

/**
 * The review's cards (cr-18, cw-11; 106-5): raised tiles, one per step walked, in the order walked; each a title with
 * **Change** at its top right (a small secondary button, 44 px, no "›"), the only way to change anything here, then its
 * lines. A pack-list value is a Tap value (ct3-11) that hands its entry to `onEntry`, which opens it to read. A folded
 * card (Derived values) or row (Given) unfolds in place with its + square (cw-11).
 */
export function ReviewSections({
  parts,
  onEntry,
  onBreakdown,
}: {
  parts: ReviewPart[];
  onEntry?: (entry: NonNullable<ReviewValue['entry']>) => void;
  onBreakdown?: (breakdown: NonNullable<ReviewValue['breakdown']>) => void;
}) {
  const id = useId();
  const taps = (v: ReviewValue | undefined) => !!v && ((!!onEntry && !!v.entry) || (!!onBreakdown && !!v.breakdown));
  // Beside a button its shape sets the value apart, so the comma is only said (106-5); between plain words it is seen.
  const joinerOf = (line: ReviewPart['lines'][number], i: number) => {
    const joiner = line.joiner ?? ' ';
    if (!joiner.trim() || !(taps(line.values?.[i]) || taps(line.values?.[i - 1]))) return joiner;
    return <span className="creation-review__said"><span className="visually-hidden">{joiner.trimEnd()}</span> </span>;
  };
  const lineOf = (line: ReviewPart['lines'][number], n: number) => {
    if (line.tiles) {
      const t = line.tiles;
      return (
        <div key={n} className="creation-review__tiles-block" role="group" aria-label={t.label ?? 'Figures'}>
          {t.label && <SmallName>{t.label}</SmallName>}
          <div className={`creation-review__tiles${t.saves ? ' creation-review__tiles--saves' : ''}`}>
            {t.items.map((tile) => (
              <StatTile
                key={tile.key}
                small
                label={tile.label}
                value={tile.value}
                caption={tile.caption}
                onTap={tile.breakdown && onBreakdown ? () => onBreakdown(tile.breakdown!) : undefined}
                tapLabel={`${tile.label} ${tile.value}${tile.caption ? `, ${tile.caption}` : ''}: how it's worked out`}
              />
            ))}
          </div>
        </div>
      );
    }
    if (line.fold) {
      return (
        <FoldedGroup key={n} label={line.text} note={line.fold.note}>
          {line.fold.items.map((item, i) => (
            <p key={i} className="creation-review__line">
              {item}
            </p>
          ))}
        </FoldedGroup>
      );
    }
    const words = (
      <>
        {line.lead && (
          <>
            <strong className={line.lead.quiet ? 'creation-review__lead--quiet' : line.lead.warn ? 'creation-review__lead--warn' : undefined}>
              {line.lead.sign && <WarningSign />}
              {line.lead.text}
            </strong>{' '}
          </>
        )}
        {line.strong ? <strong>{line.text}</strong> : line.text}
        {line.values?.map((v, i) => (
          <span key={i} className="creation-review__value">
            {i > 0 ? joinerOf(line, i) : line.text ? ' ' : ''}
            {onEntry && v.entry ? (
              <TapValue pill label={`${v.text}: open its entry`} onTap={() => onEntry(v.entry!)}>
                {v.text}
              </TapValue>
            ) : onBreakdown && v.breakdown ? (
              <TapValue pill label={`${v.text}: how it's worked out`} onTap={() => onBreakdown(v.breakdown!)}>
                {v.text}
              </TapValue>
            ) : (
              v.text
            )}
          </span>
        ))}
        {line.after}
        {line.why && <span className="creation-review__why">, {line.why}</span>}
      </>
    );
    // A line with its own Change (the Kindred · Class card's two lines, cw-11): the words, then the small button.
    if (line.onChange) {
      return (
        <div key={n} className="creation-review__row creation-review__row--change">
          <div className="creation-review__row-text">
            <p className="creation-review__line">{words}</p>
            {line.sub !== undefined && <p className="creation-review__sub">{line.sub}</p>}
          </div>
          <button type="button" className="button-secondary button-secondary--small creation-review__change" aria-label={line.changeLabel ?? 'Change'} onClick={line.onChange}>
            Change
          </button>
        </div>
      );
    }
    if (line.sub === undefined) {
      return (
        <p key={n} className="creation-review__line">
          {words}
        </p>
      );
    }
    return (
      <div key={n} className="creation-review__row">
        <p className="creation-review__line">{words}</p>
        <p className="creation-review__sub">{line.sub}</p>
        {line.warn?.map((w, i) => (
          <p key={i} className="creation-review__warn">
            <WarningLine>{w}</WarningLine>
          </p>
        ))}
      </div>
    );
  };
  const tileOf = (part: ReviewPart) =>
    part.folded ? (
      <section key={part.id} aria-label={part.title}>
        <FoldedGroup label={part.title} note={part.note} tile>
          {part.lines.map(lineOf)}
        </FoldedGroup>
      </section>
    ) : (
      <section key={part.id} className={`creation-review__part tile-surface${part.flagged ? ' creation-review__part--flagged' : ''}`} aria-labelledby={`${id}-${part.id}`}>
        <div className="creation-review__head">
          <SectionHeading level={2} id={`${id}-${part.id}`}>
            {part.warn ? <WarningLine>{part.title}</WarningLine> : part.title}
            {part.note && <span className="creation-review__note">, {part.note}</span>}
          </SectionHeading>
          {part.onChange && (
            <button type="button" className="button-secondary button-secondary--small creation-review__change" aria-label={`Change ${part.title}`} onClick={part.onChange}>
              Change
            </button>
          )}
        </div>
        {part.flagged && (
          <p className="creation-review__warn creation-review__flag">
            <WarningLine>{part.flagged}</WarningLine>
          </p>
        )}
        {part.lines.map(lineOf)}
      </section>
    );
  // Two columns on a tablet, in the order of the steps, the left one first (106-5); what the GM must approve is above both.
  const steps = parts.filter((part) => !part.warn);
  const half = Math.ceil(steps.length / 2);
  return (
    <div className="creation-review">
      {parts.filter((part) => part.warn).map(tileOf)}
      <div className="creation-review__columns">
        {[steps.slice(0, half), steps.slice(half)]
          .filter((column) => column.length > 0)
          .map((column) => (
            <div key={column[0]!.id} className="creation-review__column">
              {column.map(tileOf)}
            </div>
          ))}
      </div>
    </div>
  );
}

/** A labelled field on a creation step: the label, the input (children), and the line under it. */
export function StepField({ id, label, hint, children }: { id: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="field creation-field">
      <label htmlFor={id}>
        <SmallName>{label}</SmallName>
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="auth__meta">
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * "What you rolled" (cs-1, bq3-18): a short number box under a roll's rows; the number typed picks the row it lands on,
 * and the line under it says which ("37 · A thimble…", "No row has 140."). A trait entry's spell roll uses it (table
 * sheets have no typed number since 2026-11-07: the row is the tap). The app never rolls.
 */
export function RolledNumber({ value, onChange, line }: { value: string; onChange: (text: string) => void; line: string }) {
  const id = useId();
  return (
    <StepField id={`${id}-go`} label="What you rolled" hint={line}>
      <input
        id={`${id}-go`}
        className="field__input field__input--short"
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={`${id}-go-hint`}
      />
    </StepField>
  );
}

/** One row of a table opened at creation: its range, its words, whether it's the one tapped. */
export interface TableSheetRow {
  key: string;
  range?: string;
  text: string;
  picked: boolean;
  onPick: () => void;
}

/** A table sheet's rows with the typed roll and, when long, the range bar (TableSheet's long variant). */
export interface LongTable {
  /** The rows in blocks: one per band when there is a bar ("1–25" … "76–100"), else one block (its heading unused). */
  ranges: { heading: string; rows: TableSheetRow[] }[];
  /** The range bar over the rows (50 rows or more, #571's final round). */
  bar: boolean;
  /** Two columns on a tablet (24 rows or more). */
  columns: boolean;
  /** What a typed roll shows: the key of the one row it lands on (null: every row) and a line only for a problem. Left out (a table with no die): no box. */
  typed?: (text: string) => { key: string | null; line: string };
  /** The number already shown (the gallery's filtered and no-match states); empty when left out. */
  startRolled?: string;
}

/**
 * The scroll moved so `target`'s top sits just under the sticky strip: the sheet's own scroll (a Dialog), else the
 * page's (the name table beside the step). Measured against where the strip will stick (the scroll's top edge), not
 * where it stands now: before a scroll it may still be lower down.
 */
function scrollUnder(target: Element | null | undefined, strip: HTMLElement | null) {
  if (!target || !strip) return;
  const sheet = target.closest('.dialog');
  const scroller = sheet ?? document.scrollingElement;
  if (!scroller) return;
  // In a pop-up the strip sticks under its head, which stays in view too (FX2-7).
  const head = sheet?.querySelector<HTMLElement>(':scope > .dialog__head')?.offsetHeight ?? 0;
  const stuckBottom = (sheet ? sheet.getBoundingClientRect().top + sheet.clientTop + head : 0) + strip.offsetHeight;
  scroller.scrollTop += target.getBoundingClientRect().top - stuckBottom;
}

/**
 * The long variant's body, shared by every table sheet (m5b-long-tables; mockup creation/final/13, B with C's field;
 * Design's rounds 2 and 3 on #571, 2026-11-09). A sticky strip at the top of the scroll, one row where its parts fit, else a row each: the typed roll
 * ("What you rolled", a box two taps wide and **Show**; any table with a die) and the range bar (`ButtonRow`, one
 * line that scrolls sideways; 50 rows or more; a tap scrolls to the band, hiding nothing). Under the strip, only when
 * needed, the problem line ("Whole numbers only.", "No row has 140."). Then the rows: the one the shown number lands
 * on with **Show every row** under it, or every row, one block per band, two columns on a tablet from 24 rows. No
 * folds. Show only filters on the device and writes nothing, so it needs no busy check. `rowOf` draws a row (the name
 * sheet's compact Option rows; a `PickRow` when left out); `role` is each block's role (the name sheet's radiogroups);
 * `head` goes between the strip and the rows (the name table's title bar and head row, 19-D2).
 */
export function LongRows({ label, long, rowOf, role = 'group', head }: { label: string; long: LongTable; rowOf?: (row: TableSheetRow) => ReactNode; role?: 'group' | 'radiogroup'; head?: ReactNode }) {
  const boxId = useId();
  // What's in the box, and the number Show last showed (typing alone changes nothing).
  const [text, setText] = useState(long.startRolled ?? '');
  const [shown, setShown] = useState(long.startRolled ?? '');
  const [at, setAt] = useState<string | null>(null);
  // A band tapped: scrolled to after the render that brought every row back, so its rows are there.
  const [jump, setJump] = useState<{ heading: string } | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const reading = long.typed ? long.typed(shown) : { key: null, line: '' };
  const only = reading.key === null ? null : (long.ranges.flatMap((r) => r.rows).find((row) => row.key === reading.key) ?? null);
  const draw = rowOf ?? ((row: TableSheetRow) => <PickRow name={row.range ? `${row.range}: ${row.text}` : row.text} picked={row.picked} onPick={row.onPick} />);
  const everyRow = () => {
    setText('');
    setShown('');
  };
  useEffect(() => {
    if (!jump) return;
    scrollUnder(body.current?.querySelector(`[data-range="${jump.heading}"]`), strip.current);
  }, [jump]);
  // Opened with a pick: the sheet starts at the picked row (the folds used to open its group).
  useEffect(() => {
    scrollUnder(body.current?.querySelector('[data-picked]'), strip.current);
  }, []);
  const blockClass = `table-sheet__long${long.columns ? ' table-sheet__long--columns' : ''}`;
  return (
    <>
      {(long.typed || long.bar) && (
        <div ref={strip} className="table-sheet__bar">
          {long.typed && (
            <form
              className="table-typed"
              onSubmit={(event) => {
                event.preventDefault();
                setShown(text);
              }}
            >
              <label className="label" htmlFor={boxId}>
                What you rolled
              </label>
              {/* The box and Show stay together on one line; only the label may go above them (Large text). */}
              <span className="table-typed__entry">
                <input id={boxId} className="field__input table-typed__box" inputMode="numeric" autoComplete="off" maxLength={4} value={text} onChange={(event) => setText(event.target.value)} />
                <button type="submit" className="button-secondary button-secondary--small">
                  Show
                </button>
              </span>
            </form>
          )}
          {long.bar && (
            <ButtonRow
              label="Go to rows"
              slide
              options={long.ranges.map((r) => ({ value: r.heading, label: r.heading }))}
              value={at}
              onChange={(heading) => {
                setAt(heading);
                // Every row again, so the band is there to scroll to; the box empties.
                everyRow();
                setJump({ heading });
              }}
            />
          )}
        </div>
      )}
      {reading.line && (
        <p className="table-typed__line" role="status">
          {reading.line}
        </p>
      )}
      {head}
      <div ref={body}>
        {only ? (
          <>
            <div className="table-sheet__rows" role={role} aria-label={`${label}, the row for ${shown.trim()}`}>
              <Fragment key={only.key}>{draw(only)}</Fragment>
            </div>
            <button type="button" className="button-secondary table-typed__all" onClick={everyRow}>
              Show every row
            </button>
          </>
        ) : (
          long.ranges.map((range) => (
            <div
              key={range.heading}
              className={blockClass}
              data-range={long.bar ? range.heading : undefined}
              role={role}
              aria-label={long.bar ? `${label}, ${range.heading}` : label}
            >
              {range.rows.map((row) => (
                <div key={row.key} className="table-sheet__cell" data-picked={row.picked ? '' : undefined}>
                  {draw(row)}
                </div>
              ))}
            </div>
          ))
        )}
      </div>
    </>
  );
}

/**
 * A table opened at creation (cs-1; mockup creation/11 "A, the table opened"; the shared table pattern): "Looks · roll
 * d4", the source, the table's own line, then its rows, range first, tapped (the Selected wash and Picked ✓). A name
 * table has one group per column (first name · surname), a cell tapped in each. The row is the tap. A table with a
 * die, or of 24 rows or more, is the **long variant** (`long`, m5b-long-tables, replacing R3-4b's folds of 25): the
 * typed roll, the range bar from 50 rows, both sticky, and two columns on a tablet from 24 (`LongRows`, which the
 * name sheet shares). Clear leaves it blank; Done (the sheet's one accent) closes.
 * The app never rolls.
 */
export function TableSheet({
  label,
  meta,
  lead,
  groups,
  long,
  roll,
  own,
  onClear,
  onDone,
  take,
  pick,
  head,
  rowOf,
  preview = false,
}: {
  label: string;
  meta?: string;
  lead?: string;
  /** A heading's `meta` beside it ("tap one" when left out; '' for none). */
  groups: { heading?: string; meta?: string; rows: TableSheetRow[] }[];
  /** The long variant: drawn in place of `groups`. */
  long?: LongTable;
  /** The Roll row over the rows (final drafts D): the die and the words. */
  roll?: { die: string; words: string };
  /**
   * The typed variant (final drafts D, a describing table): "Or type your own" at the foot, the player's words. With
   * `take`, the words are an answer like a row (cts-4, frame TS6): `marked` draws the box as the marked row (the
   * selected edge, bold and a tick), and `onMark` hears a tap in the box (cts-9: latest wins).
   */
  own?: { value: string; onChange: (text: string) => void; marked?: boolean; onMark?: () => void };
  /** Clear; left out, no Clear (a long table with nothing taken yet: the X takes nothing). */
  onClear?: () => void;
  onDone: () => void;
  /**
   * Mark and confirm (cs-15, picture creation/final 21-F4): a tap only marks a row and **Take it** at the foot takes
   * it, the accent once a row is marked; the X closes with nothing taken. Left out, Done and Clear as before.
   */
  take?: { marked: boolean; onTake: () => void };
  /**
   * The Pick table variant's foot (cts-1; frames TS2 to TS4), in place of Take it, Done and Clear: what is marked
   * (`foot`, two lines at most) and **Take these** at the right (**Take it** with `one`), staying in view while the rows scroll; the accent once
   * a row is marked, always a tap (`PickTableSheet`).
   */
  pick?: { foot: string; marked: boolean; onTake: () => void; /** A pick-up-to-1 table: the button reads Take it. */ one?: boolean };
  /** Over the rows, after the typed-roll strip (the book's table head, `BookTapHead`). */
  head?: ReactNode;
  /** Draws a row (the book's compact rows); a `PickRow` when left out. */
  rowOf?: (row: TableSheetRow) => ReactNode;
  /** Drawn in place (the component gallery). */
  preview?: boolean;
}) {
  const ownId = useId();
  const draw = rowOf ?? ((row: TableSheetRow) => <PickRow key={row.key} name={row.range ? `${row.range}: ${row.text}` : row.text} picked={row.picked} onPick={row.onPick} />);
  const rowsOf = (rows: TableSheetRow[]) => rows.map((row) => <Fragment key={row.key}>{draw(row)}</Fragment>);
  return (
    <Dialog label={label} meta={meta} onClose={onDone} table preview={preview}>
      {lead && <p className="entry-panel__lead">{lead}</p>}
      {roll && <RollRow die={dieOf(roll.die)}>{roll.words}</RollRow>}
      {long && <LongRows label={label} long={long} rowOf={rowOf} head={head} />}
      {!long && head}
      {(long ? [] : groups).map((group, n) =>
        group.heading ? (
          <PickGroup key={n} title={group.heading} meta={group.meta ?? 'tap one'}>
            {rowsOf(group.rows)}
          </PickGroup>
        ) : (
          <div key={n} className="table-sheet__rows" role="group" aria-label={label}>
            {rowsOf(group.rows)}
          </div>
        ),
      )}
      {own && (
        <div className={`field table-sheet__own${own.marked ? ' table-sheet__own--marked' : ''}`}>
          <label className="label" htmlFor={ownId}>
            Or type your own
          </label>
          <span className="table-sheet__own-box">
            {/* A tap or typing moves the mark to the words; focus alone doesn't (Tab passing through keeps a marked row). */}
            <input
              id={ownId}
              className="field__input"
              type="text"
              autoComplete="off"
              maxLength={200}
              value={own.value}
              onChange={(event) => own.onChange(event.target.value)}
              onClick={own.onMark}
              aria-describedby={own.marked ? `${ownId}-marked` : undefined}
            />
            {/* The marked row's tick, on the box when the words are the answer Take it takes (TS6). */}
            {own.marked && (
              <span className="row-check" aria-hidden="true">
                ✓
              </span>
            )}
            {own.marked && (
              <span id={`${ownId}-marked`} className="visually-hidden">
                Marked
              </span>
            )}
          </span>
        </div>
      )}
      {pick ? (
        <div className="dialog__actions">
          <p className="table-sheet__pick-line" role="status">
            {pick.foot}
          </p>
          {/* Plain until a row is marked, and always a tap: with none marked it says so (cts-5 b). Take it on a
              pick-up-to-1 table (⚑ 5, Francis 20 Nov: "Take it"). */}
          <button type="button" className={pick.marked ? 'button-primary' : 'button-secondary'} onClick={pick.onTake}>
            <Icon name="check-mark" size={20} />
            {pick.one ? 'Take it' : 'Take these'}
          </button>
        </div>
      ) : (
      <div className="dialog__actions">
        {onClear && (
          <button type="button" className="button-secondary" onClick={onClear}>
            <Icon name="cancel" size={20} />
            Clear
          </button>
        )}
        {take ? (
          // Plain until a row is marked, and always a tap: with none marked it says so (cs-15).
          // #1133 R3-13 (Francis, 2026-12-19): icon left of each word; the tick, as the marked row has (his pick, #2377).
          <button type="button" className={take.marked ? 'button-primary' : 'button-secondary'} onClick={take.onTake}>
            <Icon name="check-mark" size={20} />
            Take it
          </button>
        ) : (
          <button type="button" className="button-primary" onClick={onDone}>
            <Icon name="check-mark" size={20} />
            Done
          </button>
        )}
      </div>
      )}
    </Dialog>
  );
}

const COUNT_WORDS = ['', 'once', 'twice', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** How many times, in words: "once", "twice", "three times" … "ten times", then "11 times". */
export function timesInWords(n: number): string {
  if (n === 1 || n === 2) return COUNT_WORDS[n]!;
  return `${n > 2 && n < COUNT_WORDS.length ? COUNT_WORDS[n] : n} times`;
}

/** One row of a Roll sequence step: what it says, whether it's the one tapped, and a plain note under it ("Already rolled"). */
export interface RollSequenceRow {
  key: string;
  text: string;
  /** A roll step's row: the die's numbers for it, in its own column of the book's table ("1–2"). */
  range?: string;
  picked: boolean;
  /**
   * Plain words under the row, beside its ✓ ("Already rolled" on a taken row of a distinct roll): information, so no
   * warning sign (06 rule 12; Design, gallery review of #555). The row stays a tap (it takes the roll off).
   */
  taken?: string;
  /**
   * How many times this row was rolled (R3-8 on the kit's rolls, retest 4 T3): past one the row shows one ✓ per time
   * (✓✓ for twice, no count in words; Francis's phone test, 2026-11-09), a screen reader hearing "… picked twice"
   * (Design on #574), and a − square beside it (`onPutBack`) puts one back.
   */
  times?: number;
  onPutBack?: () => void;
  onPick: () => void;
}

/**
 * The Roll sequence (Dialog variant; cw-11, Design's answer 3, 2026-11-06; mockup creation/12 §3): a kit's rolls one
 * step at a time. The head is the kit's name and ✕; under it "Step 2 of 4 · Armour · roll d6 at the table, tap what
 * you rolled"; the step's rows (a tap picks one); the foot a status line, Back and the accent Next ("Done" on the last
 * step). The caller keeps the steps and the taps; ✕, Escape and a tap outside call `onClose`. Wide: the whole screen on
 * a phone, a card on a tablet. `preview` draws it in place for the gallery.
 */
export function RollSequence({
  label,
  line,
  roll,
  table,
  rows,
  status,
  last,
  onBack,
  onNext,
  onClose,
  preview = false,
  choice = false,
}: {
  label: string;
  line: string;
  /** A roll step's Roll row (creation follow-up, 2026-11-07, final draft 5): the die and the words, under the line. */
  roll?: { die: string; words: string };
  /**
   * A roll step's table in the book's style (dec-10 F-a, picture creation/final 21-F3): its bar names what is rolled
   * ("Tools"), the head row the die over the column's word.
   */
  table?: { title: string; column: string };
  rows: readonly RollSequenceRow[];
  /**
   * A "Choose one" step: pick rows with Pick. Otherwise a roll step (Design, 2026-11-06): compact rows, the whole row
   * the target ("1–2 · Eel knife"), tapped once, then the Selected wash and ✓; no Pick button.
   */
  choice?: boolean;
  /** What's tapped, or what Next needs ("Tap what you rolled"). */
  status: string;
  last: boolean;
  onBack: () => void;
  onNext: () => void;
  onClose: () => void;
  preview?: boolean;
}) {
  return (
    <Dialog label={label} onClose={onClose} wide table preview={preview}>
      <p className="roll-sequence__line">{line}</p>
      {roll && <RollRow die={dieOf(roll.die)}>{roll.words}</RollRow>}
      {choice ? (
        <div className="table-sheet__rows" role="group" aria-label={line}>
          {rows.map((row) => (
            <PickRow
              key={row.key}
              name={row.text}
              picked={row.picked}
              onPick={row.onPick}
              {...(row.taken ? { fit: [{ text: row.taken }] } : {})}
            />
          ))}
        </div>
      ) : table && roll ? (
        // The book's tapped table (21-F3): a row per number, the range in words, ✓ once a time (✓✓) and − to put one back.
        <BookTapTable
          title={table.title}
          die={roll.die}
          column={table.column}
          label={table.title}
          rows={rows.map((row) => ({ key: row.key, range: row.range ?? '', name: row.text, ...(row.taken ? { line: row.taken } : {}), picked: row.picked, ...(row.times ? { times: row.times } : {}), ...(row.onPutBack ? { onPutBack: row.onPutBack } : {}), onPick: row.onPick }))}
        />
      ) : (
        <div className="table-sheet__rows" role="radiogroup" aria-label={line}>
          {rows.map((row) =>
            (row.times ?? 0) > 1 ? (
              // Rolled more than once (R3-8, T3; phone test, 2026-11-09): one ✓ per time (✓✓), no count in words,
              // and − to put one back.
              <div key={row.key} className="roll-sequence__counted">
                <OptionRow
                  compact
                  name={row.text}
                  summary={row.taken ?? ''}
                  selected={row.picked}
                  checks={row.times}
                  // The count read aloud only (Design on #574): "3: Bog sling picked twice"; nothing drawn.
                  label={[`${row.text} picked ${timesInWords(row.times ?? 0)}`, row.taken].filter(Boolean).join(', ')}
                  onPick={row.onPick}
                />
                {row.onPutBack && (
                  <button type="button" className="button-secondary pick-row__less" aria-label={`Put back one ${row.text}`} onClick={row.onPutBack}>
                    <Icon name="minus" size={20} />
                  </button>
                )}
              </div>
            ) : (
              <OptionRow key={row.key} compact name={row.text} summary={row.taken ?? ''} selected={row.picked} onPick={row.onPick} />
            ),
          )}
        </div>
      )}
      <div className="roll-sequence__foot">
        <p className="roll-sequence__status" role="status" aria-label="Roll status">
          {status}
        </p>
        <div className="dialog__actions dialog__actions--near">
          {/* #1133 R3-11 (Francis, 2026-12-19): icon left of each word. */}
          <button type="button" className="button-secondary creation-step__foot-back" onClick={onBack}>
            <Icon name="back" size={20} />
            Back
          </button>
          <button type="button" className="button-primary creation-step__next" onClick={onNext}>
            <Icon name={last ? 'check-mark' : 'chevron'} size={20} />
            {last ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/** One of a kit's picks in its entry: the roll (its die, or none for a choice), what it gave, and its own Change. */
export interface RolledPick {
  key: string;
  /** The roll's die ("d6"); left out for a choice ("Reed whistle or Eel hooks"), which has no Roll row. */
  die?: string;
  /** The roll's name, for its Change ("Change Tools"). */
  name: string;
  title: string;
  /** What was rolled or chosen ("Eel knife, Bog sling"); left out before the kit is taken. */
  result?: string;
  /** Reopens the Roll sequence at this roll alone (Francis, retest 2); left out when it can't be changed here. */
  onChange?: () => void;
}

/**
 * A kit's rolled picks in its entry (Entry's part; Francis, retest 2, 2026-11-07): under "Rolled at the table", each
 * roll with its Roll row (the die's glyph), what it gave, and its own **Change**, which reopens the sequence at that
 * roll only. Nothing to list: nothing drawn.
 */
export function RolledPicks({ label, picks }: { label: string; picks: readonly RolledPick[] }) {
  const id = useId();
  if (picks.length === 0) return null;
  return (
    <div className="rolled-picks" role="group" aria-labelledby={id}>
      <h3 id={id} className="rolled-picks__head">
        {label}
      </h3>
      {picks.map((pick) => (
        <div key={pick.key} className="rolled-picks__row">
          <div className="rolled-picks__text">
            {pick.die !== undefined ? <RollRow die={dieOf(pick.die)}>{pick.title}</RollRow> : <p className="rolled-picks__title">{pick.title}</p>}
            {pick.result !== undefined && <p className="rolled-picks__result">{pick.result}</p>}
          </div>
          {pick.onChange && (
            <button type="button" className="button-secondary button-secondary--small" aria-label={`Change ${pick.name}`} onClick={pick.onChange}>
              Change
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

/** A Detail row's "Roll d12" with the die's glyph before it (S1); the words alone for a die the app doesn't draw. */
function rollAction(roll: string | undefined): ReactNode {
  if (!roll) return null;
  const die = dieOf(roll);
  return (
    <>
      {die && <DieGlyph die={die} size={20} />}
      {roll}
    </>
  );
}

/**
 * Detail rows, and other tiles as short, three in a row on a tablet, one on a phone (106-4a, 106-4c). `four`: the Body
 * group's four in one row on a tablet, two and two on one held upright (page 122, 122-1).
 */
export function DetailTiles({ label, four = false, children }: { label?: string; four?: boolean; children: ReactNode }) {
  return (
    <div className={`detail-tiles${four ? ' detail-tiles--four' : ''}`} {...(label ? { role: 'group', 'aria-label': label } : {})}>
      {children}
    </div>
  );
}

/**
 * A row on the Details step, a raised tile (cs-1; mockup creation/11; 106-4c): the table's short name, then what was tapped with Change, or
 * "Roll d12" while it's blank. The whole row opens the table (44 px and more); the words say which state it's in.
 * Its **open** variant (`action`, cw-11: a name table on Who they are) has no value: the table's name, its line, and
 * the action's word ("Open").
 */
export function DetailRow({
  label,
  note,
  value,
  roll,
  action,
  onOpen,
  picked = false,
  twoLines = false,
}: {
  label: string;
  note?: string;
  value?: string;
  roll?: string;
  action?: string;
  onOpen: () => void;
  /**
   * The one-row variant (Francis via Design, 2026-11-06; mockup creation/13): once picked, the row is only the picked
   * entry (its words as the row's name, the table's name and note under it) with Change; before, the table's row.
   */
  picked?: boolean;
  /**
   * The **pick table** variant (cts-3; frame TS1): with `action` ("Open", then "Change"), the note is what was taken by
   * name, kept to two lines on screen, then "…" (said whole aloud); plain words, no dice glyphs (a thing's name is not a
   * roll). No chevron: the row opens a sheet.
   */
  twoLines?: boolean;
}) {
  const named = note ? `${label} (${note})` : label;
  if (action) {
    return (
      <button type="button" className="detail-row detail-row--open tile-surface" onClick={onOpen} aria-label={`${action} ${named}`}>
        <span className="detail-row__label">
          {label}
          {note &&
            (twoLines ? (
              <span className="detail-row__note detail-row__note--two-lines">{note}</span>
            ) : (
              <span className="detail-row__note">
                <DiceWords>{note}</DiceWords>
              </span>
            ))}
        </span>
        <span className="button-secondary button-secondary--small detail-row__action">{action}</span>
      </button>
    );
  }
  if (picked && value) {
    return (
      <button type="button" className="detail-row tile-surface" onClick={onOpen} aria-label={`${named}: ${value}. Change`}>
        <span className="detail-row__label detail-row__label--picked">
          {value}
          <span className="detail-row__note">{note ? `${label}, ${note}` : label}</span>
        </span>
        <span className="button-secondary button-secondary--small detail-row__action">Change</span>
      </button>
    );
  }
  return (
    // Every row alike, the first ("Face") too (after-test A8): the label, the value or a dash under it, the button at the right.
    <button type="button" className="detail-row tile-surface" onClick={onOpen} aria-label={value ? `${named}: ${value}. Change` : `${named}: ${roll ?? ''}`}>
      <span className="detail-row__text">
        <span className="detail-row__label">
          {label}
          {note && (
            <span className="detail-row__note">
              <DiceWords>{note}</DiceWords>
            </span>
          )}
        </span>
        <span className={value ? 'detail-row__value' : 'detail-row__value detail-row__value--blank'}>{value || '—'}</span>
      </span>
      {/* The roll's die beside its words (retest 4 S1: every roll with its glyph; a kindred's or class's table row). */}
      <span className="button-secondary button-secondary--small detail-row__action">{value ? 'Change' : rollAction(roll)}</span>
    </button>
  );
}
